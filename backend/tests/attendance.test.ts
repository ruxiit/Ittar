process.env.ITTAR_TEST_MODE = '1';

import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { inflateSync } from 'node:zlib';
import config from '../config/index.js';
import app from '../src/app.js';
import { deterministicUuid } from '../src/data/demo-dataset.js';
import store, { resetStore } from '../src/data/store.js';
import {
  encodeDecisionCommentWithMeta,
  hydrateDecisionRow,
} from '../src/services/exclusion-persistence.service.js';
import { generateRotatingToken, verifyRotatingToken } from '../src/services/qr.service.js';
import type { DecisionExclusion } from '../src/types/domain.js';

let server: Server;
let baseUrl = '';
const originalProgresUrl = config.externalMocks.progresBaseUrl;

const SEANCE_1_CM_ID = deterministicUuid(12, 1); // ALGO3 CM Section A (PROF_ALGO)
const SEANCE_2_TD_ID = deterministicUuid(12, 2); // ALGO3 TD G1 (PROF_ALGO)
const GRP_G1_ID = deterministicUuid(3, 1);
const MOD_ALGO3_ID = deterministicUuid(8, 1);
const G1_STUDENT_1_ID = deterministicUuid(4, 1);
const G1_STUDENT_3_ID = deterministicUuid(4, 3);

async function api(path: string, options: RequestInit & { token?: string } = {}) {
  const { token, headers, ...rest } = options;
  const h: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(headers as Record<string, string> | undefined),
  };
  if (token) h.Authorization = `Bearer ${token}`;

  const res = await fetch(`${baseUrl}${path}`, { ...rest, headers: h });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    json = { raw: text };
  }
  return { status: res.status, data: json, raw: text, headers: res.headers };
}

async function loginPreset(preset: string): Promise<string> {
  const res = await api('/api/auth/demo-switch', {
    method: 'POST',
    body: JSON.stringify({ preset }),
  });
  assert.equal(res.status, 200, `demo-switch ${preset} failed`);
  return String(res.data.token);
}

before(async () => {
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
        config.externalMocks.progresBaseUrl = `${baseUrl}/api/mocks/progres`;
      }
      resolve();
    });
  });
});

after(async () => {
  config.externalMocks.progresBaseUrl = originalProgresUrl;
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
  });
});

beforeEach(() => {
  resetStore();
});

describe('M2 QR Attendance, Roster, Finalization, Justifications, Thresholds & Exports', () => {
  it('P-01 & P-02: pre-fills full group roster, rotates QR per scan with 5s grace, rejects out-of-group, supports withdrawal & auto-absent finalization', async () => {
    const a2Token = await loginPreset('A2');
    const a1G1Token = await loginPreset('A1_G1');
    const a1G2Token = await loginPreset('A1_G2');
    const s3Login = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'etudiant.g1.03@ubma.dz', password: 'Ittar2026!' }),
    });
    assert.equal(s3Login.status, 200);
    const s3Token = String(s3Login.data.token);

    // 1. Pre-filled roster returns all 30 G1 students (no 30-student department truncation)
    const rosterBefore = await api(`/api/presences/seances/${SEANCE_2_TD_ID}/roster`, {
      token: a2Token,
    });
    assert.equal(rosterBefore.status, 200);
    const studentsBefore = rosterBefore.data.students as Array<{
      etudiant_id: string;
      statut: string;
    }>;
    assert.equal(studentsBefore.length, 30);

    // 2. Teacher starts QR on SEANCE_2_TD_ID
    const startRes = await api(`/api/seances/${SEANCE_2_TD_ID}/qr/start`, {
      method: 'POST',
      token: a2Token,
    });
    assert.equal(startRes.status, 200);
    const initialQrToken = String((startRes.data.qr as { token: string }).token);
    assert.ok(initialQrToken.length > 10);

    // 3. Out-of-group student (G2) scanning G1 TD is rejected (403)
    const outOfGroup = await api('/api/presences/scan', {
      method: 'POST',
      token: a1G2Token,
      body: JSON.stringify({ seanceId: SEANCE_2_TD_ID, token: initialQrToken }),
    });
    assert.equal(outOfGroup.status, 403);

    // 4. Invalid token rejected (403)
    const badToken = await api('/api/presences/scan', {
      method: 'POST',
      token: a1G1Token,
      body: JSON.stringify({ seanceId: SEANCE_2_TD_ID, token: 'invalid-token-123' }),
    });
    assert.equal(badToken.status, 403);

    // 5. G1 Student 1 scans -> 200 PRESENT and rotates QR immediately
    const scan1 = await api('/api/presences/scan', {
      method: 'POST',
      token: a1G1Token,
      body: JSON.stringify({ seanceId: SEANCE_2_TD_ID, token: initialQrToken }),
    });
    assert.equal(scan1.status, 200);
    assert.equal(scan1.data.status, 'PRESENT');
    assert.equal(scan1.data.qrRotated, true);

    // Current QR token on teacher screen has rotated!
    const currentAfterScan = await api(`/api/seances/${SEANCE_2_TD_ID}/qr/current`, {
      token: a2Token,
    });
    assert.equal(currentAfterScan.status, 200);
    const rotatedQrToken = String((currentAfterScan.data.qr as { token: string }).token);
    assert.notEqual(rotatedQrToken, initialQrToken);
    const liveLog = currentAfterScan.data.checkedInStudents as Array<{ etudiant_id: string }>;
    assert.ok(liveLog.some((x) => x.etudiant_id === G1_STUDENT_1_ID));

    // 6. Concurrent scan by G1 Student 3 using initialQrToken within 5s grace succeeds (zero collision)
    const scan3 = await api('/api/presences/scan', {
      method: 'POST',
      token: s3Token,
      body: JSON.stringify({ seanceId: SEANCE_2_TD_ID, token: initialQrToken }),
    });
    assert.equal(scan3.status, 200);
    assert.equal(scan3.data.status, 'PRESENT');

    // 7. Teacher withdraws G1_STUDENT_3 attendance -> becomes PENDING
    const withdrawRes = await api(
      `/api/presences/seances/${SEANCE_2_TD_ID}/student/${G1_STUDENT_3_ID}`,
      { method: 'DELETE', token: a2Token }
    );
    assert.equal(withdrawRes.status, 200);
    assert.equal(withdrawRes.data.statut, 'PENDING');

    // 8. Finalize session -> closes QR, marks unmarked (including withdrawn G1_STUDENT_3) as ABSENT
    const finalizeRes = await api(`/api/presences/seances/${SEANCE_2_TD_ID}/finalize`, {
      method: 'POST',
      token: a2Token,
    });
    assert.equal(finalizeRes.status, 200);
    assert.equal(finalizeRes.data.presentCount, 1);
    assert.equal(finalizeRes.data.markedAbsentCount, 29);

    const rosterAfter = await api(`/api/presences/seances/${SEANCE_2_TD_ID}/roster`, {
      token: a2Token,
    });
    const st3Row = (
      rosterAfter.data.students as Array<{ etudiant_id: string; statut: string }>
    ).find((s) => s.etudiant_id === G1_STUDENT_3_ID);
    assert.equal(st3Row?.statut, 'ABSENT');
  });

  it('P-03 & W2: enforces justification validation, mandatory refusal motif, and threshold recalculation', async () => {
    const a1G1Token = await loginPreset('A1_G1');
    const n1Token = await loginPreset('N1');

    // Cannot justify a PRESENT session (presences[0] is G1_STUDENT_1 PRESENT on SEANCE_1_CM_ID)
    const presentJustif = await api('/api/justificatifs', {
      method: 'POST',
      token: a1G1Token,
      body: JSON.stringify({
        presence_id: deterministicUuid(13, 1),
        motif: 'Test sur séance présente',
      }),
    });
    assert.equal(presentJustif.status, 400);

    // G1_STUDENT_1 submits justification for ABSENT presences[2] (SEANCE_2_TD_ID) -> 201 + receipt
    const submitRes = await api('/api/justificatifs', {
      method: 'POST',
      token: a1G1Token,
      body: JSON.stringify({
        presence_id: deterministicUuid(13, 3),
        motif: 'Certificat médical CHU',
      }),
    });
    assert.equal(submitRes.status, 201);
    const submittedJustif = submitRes.data.justificatif as {
      id: string;
      fichier_nom: string | null;
      download_endpoint: string | null;
    };
    const justifId = String(submittedJustif.id);
    assert.equal(submittedJustif.fichier_nom, null);
    assert.equal(submittedJustif.download_endpoint, null);
    assert.ok((submitRes.data.receipt as { submittedAt: string }).submittedAt);

    // Downloading a justification without an attached file returns 404
    const noFileDownloadRes = await api(`/api/justificatifs/${justifId}/download`, {
      token: n1Token,
    });
    assert.equal(noFileDownloadRes.status, 404);

    // Duplicate non-refused justification rejected (409)
    const dupRes = await api('/api/justificatifs', {
      method: 'POST',
      token: a1G1Token,
      body: JSON.stringify({
        presence_id: deterministicUuid(13, 3),
        motif: 'Doublon',
      }),
    });
    assert.equal(dupRes.status, 409);

    // N1 refusal without motif rejected (400)
    const refuseNoMotif = await api(`/api/justificatifs/${justifId}`, {
      method: 'PATCH',
      token: n1Token,
      body: JSON.stringify({ statut: 'REFUSE', motif_decision: '' }),
    });
    assert.equal(refuseNoMotif.status, 400);

    // N1 accepts justification -> linked presence becomes JUSTIFIE and unjustified count drops to 0
    const acceptRes = await api(`/api/justificatifs/${justifId}`, {
      method: 'PATCH',
      token: n1Token,
      body: JSON.stringify({ statut: 'ACCEPTE', motif_decision: 'Document conforme' }),
    });
    assert.equal(acceptRes.status, 200);
    const statsAfter = acceptRes.data.absenceStats as {
      absentCount: number;
      justifiedCount: number;
      totalAbsencesCount: number;
      thresholdExceeded: boolean;
    };
    assert.equal(statsAfter.absentCount, 0);
    assert.equal(statsAfter.justifiedCount, 1);
    assert.equal(statsAfter.totalAbsencesCount, 1);
    assert.equal(statsAfter.thresholdExceeded, false);
  });

  it('University rule (3 unjustified / 5 total): auto-refers to Chef Dept (N1), clears or escalates to Dean (N2) for confirmation/refusal', async () => {
    const a2Token = await loginPreset('A2');
    const n1Token = await loginPreset('N1');
    const n2Token = await loginPreset('N2');
    const seancesRes = await api(`/api/presences/seances/${SEANCE_2_TD_ID}/roster`, {
      token: a2Token,
    });
    assert.equal(seancesRes.status, 200);
    const occs = seancesRes.data.occurrences as Array<{ id: string }>;
    assert.ok(occs.length >= 5, 'Expected at least 5 occurrences in demo dataset');

    // G1_STUDENT_3 starts with 0 absences in ALGO3.
    // Mark 3 occurrences ABSENT on SEANCE_2_TD_ID -> reaches 3/3 unjustified -> auto-refers to Chef Dept (EN_ATTENTE_CHEF)
    for (let i = 0; i < 3; i += 1) {
      const res = await api('/api/presences/manual', {
        method: 'POST',
        token: a2Token,
        body: JSON.stringify({
          seance_id: SEANCE_2_TD_ID,
          occurrence_id: occs[i].id,
          etudiant_id: G1_STUDENT_3_ID,
          statut: 'ABSENT',
        }),
      });
      assert.equal(res.status, 200);
      if (i < 2) {
        assert.equal((res.data.absenceStats as { thresholdExceeded: boolean }).thresholdExceeded, false);
      } else {
        const st = res.data.absenceStats as {
          absentCount: number;
          totalAbsencesCount: number;
          limitReason: string;
          thresholdExceeded: boolean;
        };
        assert.equal(st.absentCount, 3);
        assert.equal(st.totalAbsencesCount, 3);
        assert.equal(st.limitReason, 'UNJUSTIFIED_LIMIT');
        assert.equal(st.thresholdExceeded, true);
      }
    }

    // Check referral exists in EN_ATTENTE_CHEF
    const list1 = await api('/api/exclusions', { token: n1Token });
    assert.equal(list1.status, 200);
    const decisions1 = list1.data.decisions as Array<{
      id: string;
      etudiant_id: string;
      module_id: string;
      statut: string;
      nb_absences_non_justifiees: number;
    }>;
    const referral1 = decisions1.find(
      (d) => d.etudiant_id === G1_STUDENT_3_ID && d.module_id === MOD_ALGO3_ID
    );
    assert.ok(referral1);
    assert.equal(referral1.statut, 'EN_ATTENTE_CHEF');
    assert.equal(referral1.nb_absences_non_justifiees, 3);

    // Doyen (N2) cannot confirm EN_ATTENTE_CHEF before Chef Dept (N1) reviews (400)
    const prematureDean = await api(`/api/exclusions/${referral1.id}/confirm`, {
      method: 'PATCH',
      token: n2Token,
      body: JSON.stringify({ statut: 'CONFIRMEE' }),
    });
    assert.equal(prematureDean.status, 400);

    // Chef Dept (N1) accepts justifications -> EXONERE (resolved without Dean)
    const chefAccept = await api(`/api/exclusions/${referral1.id}/chef-review`, {
      method: 'PATCH',
      token: n1Token,
      body: JSON.stringify({
        decision: 'ACCEPT_JUSTIFICATIONS',
        commentaire_decision: 'Certificats médicaux validés par le département',
      }),
    });
    assert.equal(chefAccept.status, 200);
    assert.equal((chefAccept.data.decision as { statut: string }).statut, 'EXONERE');

    // Now mark 2 more absences as JUSTIFIE (total = 3 NJ + 2 JUSTIFIE = 5/5 total absences)
    for (let i = 3; i < 5; i += 1) {
      const res = await api('/api/presences/manual', {
        method: 'POST',
        token: a2Token,
        body: JSON.stringify({
          seance_id: SEANCE_2_TD_ID,
          occurrence_id: occs[i].id,
          etudiant_id: G1_STUDENT_3_ID,
          statut: 'JUSTIFIE',
        }),
      });
      assert.equal(res.status, 200);
    }

    // Re-referred automatically at 5/5 total absences -> Chef rejects excuses -> escalates to Dean (PROPOSEE)
    const list2 = await api('/api/exclusions', { token: n1Token });
    const referral2 = (
      list2.data.decisions as Array<{
        id: string;
        etudiant_id: string;
        statut: string;
        nb_absences_totales: number;
      }>
    ).find((d) => d.etudiant_id === G1_STUDENT_3_ID && d.statut === 'EN_ATTENTE_CHEF');
    assert.ok(referral2, 'Expected a new EN_ATTENTE_CHEF referral after reaching 5 total absences');
    assert.equal(referral2.nb_absences_totales, 5);

    const chefEscalate = await api(`/api/exclusions/${referral2.id}/chef-review`, {
      method: 'PATCH',
      token: n1Token,
      body: JSON.stringify({
        decision: 'ESCALATE_TO_DEAN',
        avis_motive: 'Plafond des 5 absences dépassé malgré justifications',
      }),
    });
    assert.equal(chefEscalate.status, 200);
    assert.equal((chefEscalate.data.decision as { statut: string }).statut, 'PROPOSEE');

    // Doyen (N2) confirms exclusion -> CONFIRMEE + QR verification code + PROGRES sync
    const deanConfirm = await api(`/api/exclusions/${referral2.id}/confirm`, {
      method: 'PATCH',
      token: n2Token,
      body: JSON.stringify({
        statut: 'CONFIRMEE',
        commentaire_decision: 'Exclusion pédagogique validée par le Doyen',
      }),
    });
    assert.equal(deanConfirm.status, 200);
    assert.equal(
      (deanConfirm.data.decision as { statut: string }).statut,
      'CONFIRMEE'
    );
    const verifyCode = String(
      (deanConfirm.data.decision as { pdf_verification_code: string }).pdf_verification_code
    );
    assert.ok(verifyCode.startsWith('UBMA-EX-'));

    const verifyRes = await api(`/api/verify/${verifyCode}`);
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.data.verified, true);
  });

  it('P-06, P-08 & RBAC: configures integer absence caps, blocks A3_ATS, exports PDF/CSV without %, and syncs PROGRES idempotently', async () => {
    const n1Token = await loginPreset('N1');
    const n2Token = await loginPreset('N2');
    const a3Token = await loginPreset('A3');
    const a1G1Token = await loginPreset('A1_G1');

    // RBAC: A3_ATS blocked on presences and justificatifs (403)
    const a3Pres = await api('/api/presences', { token: a3Token });
    assert.equal(a3Pres.status, 403);
    const a3Just = await api('/api/justificatifs', { token: a3Token });
    assert.equal(a3Just.status, 403);

    // N1 can configure integer absence limits; A1 cannot (403)
    const a1Thresh = await api(`/api/presences/modules/${MOD_ALGO3_ID}/threshold`, {
      method: 'PATCH',
      token: a1G1Token,
      body: JSON.stringify({ max_absences_non_justifiees: 3, max_absences_totales: 5 }),
    });
    assert.equal(a1Thresh.status, 403);

    const n1Thresh = await api(`/api/presences/modules/${MOD_ALGO3_ID}/threshold`, {
      method: 'PATCH',
      token: n1Token,
      body: JSON.stringify({ max_absences_non_justifiees: 3, max_absences_totales: 5 }),
    });
    assert.equal(n1Thresh.status, 200);

    // P-06: N2_DOYEN exports CSV and PDF jury reports (no % column)
    const csvRes = await api(
      `/api/presences/export?groupe_id=${GRP_G1_ID}&module_id=${MOD_ALGO3_ID}&format=csv`,
      { token: n2Token }
    );
    assert.equal(csvRes.status, 200);
    assert.ok(csvRes.raw.includes('Absences Non Justifiees (/3),Total Absences (/5)'));
    assert.ok(!csvRes.raw.includes('Taux Absence (%)'));

    const pdfRes = await fetch(
      `${baseUrl}/api/presences/export?groupe_id=${GRP_G1_ID}&module_id=${MOD_ALGO3_ID}&format=pdf`,
      { headers: { Authorization: `Bearer ${n2Token}` } }
    );
    assert.equal(pdfRes.status, 200);
    const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
    assert.equal(pdfBuf.subarray(0, 4).toString('utf8'), '%PDF');

    // P-08: Idempotent PROGRES sync (first run syncs, second run ignores duplicates)
    const sync1 = await api('/api/presences/sync-progres', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({ module_id: MOD_ALGO3_ID }),
    });
    assert.equal(sync1.status, 200);
    assert.ok(Number(sync1.data.syncedCount) >= 1);

    const sync2 = await api('/api/presences/sync-progres', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({ module_id: MOD_ALGO3_ID }),
    });
    assert.equal(sync2.status, 200);
    assert.equal(sync2.data.syncedCount, 0);
    assert.ok(Number(sync2.data.duplicateIgnoredCount) >= 1);
  });

  it('QR End-to-End: generates scanUrl, enforces expiry & group/section scope, stops cleanly, and embeds frontend /verify/:code in exclusion PDF', async () => {
    const a2Token = await loginPreset('A2');
    const a1G2Token = await loginPreset('A1_G2');
    const n1Token = await loginPreset('N1');
    const n2Token = await loginPreset('N2');

    const g3Login = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'etudiant.g3@ubma.dz', password: 'Ittar2026!' }),
    });
    assert.equal(g3Login.status, 200);
    const secBStudentToken = String(g3Login.data.token);

    // 1. Start QR on Section A CM -> returns scanUrl and dataURL PNG
    const startCm = await api(`/api/seances/${SEANCE_1_CM_ID}/qr/start`, {
      method: 'POST',
      headers: { Origin: 'http://192.168.1.50:3000' },
      token: a2Token,
    });
    assert.equal(startCm.status, 200);
    const qrObj = startCm.data.qr as { token: string; scanUrl: string; qrDataUrl: string };
    assert.ok(qrObj.qrDataUrl.startsWith('data:image/png;base64,'));
    assert.ok(qrObj.scanUrl.startsWith('http://192.168.1.50:3000/portal?tab=attendance&'));
    assert.ok(qrObj.scanUrl.includes(`qr_seance=${SEANCE_1_CM_ID}`));
    assert.ok(qrObj.scanUrl.includes(`qr_token=${qrObj.token}`));

    // 2. Section B student scanning Section A CM is rejected (403)
    const secBScan = await api('/api/presences/scan', {
      method: 'POST',
      token: secBStudentToken,
      body: JSON.stringify({ seanceId: SEANCE_1_CM_ID, token: qrObj.token }),
    });
    assert.equal(secBScan.status, 403);

    // 3. Section A student (A1_G2, F06) scanning Section A CM succeeds (200)
    const g2CmScan = await api('/api/presences/scan', {
      method: 'POST',
      token: a1G2Token,
      body: JSON.stringify({ seanceId: SEANCE_1_CM_ID, token: qrObj.token }),
    });
    assert.equal(g2CmScan.status, 200);
    assert.equal(g2CmScan.data.status, 'PRESENT');

    // 4. Token expiry check past windowSeconds + graceSeconds fails
    const baseMs = 1_800_000_000_000;
    const generated = generateRotatingToken(SEANCE_1_CM_ID, 'test-secret', baseMs);
    const expiredAtMs = baseMs + (config.auth.qrWindowSeconds + config.auth.qrGraceSeconds + 2) * 1000;
    const expiredCheck = verifyRotatingToken(generated.token, SEANCE_1_CM_ID, 'test-secret', expiredAtMs);
    assert.equal(expiredCheck.valid, false);

    // 5. Stopping QR rejects subsequent scans (403)
    const stopRes = await api(`/api/seances/${SEANCE_1_CM_ID}/qr/stop`, {
      method: 'POST',
      token: a2Token,
      body: JSON.stringify({ finalizeAbsences: false }),
    });
    assert.equal(stopRes.status, 200);

    const postStopScan = await api('/api/presences/scan', {
      method: 'POST',
      token: a1G2Token,
      body: JSON.stringify({ seanceId: SEANCE_1_CM_ID, token: qrObj.token }),
    });
    assert.equal(postStopScan.status, 403);

    // 6. Exclusion PDF embeds frontend /verify/UBMA-EX-... URL & public /api/verify/:code responds 200/404
    const propRes = await api('/api/exclusions', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({
        etudiant_id: G1_STUDENT_3_ID,
        module_id: MOD_ALGO3_ID,
        avis_motive: 'Test vérification PDF QR',
      }),
    });
    assert.equal(propRes.status, 201);
    const decId = String((propRes.data.decision as { id: string }).id);

    const confRes = await api(`/api/exclusions/${decId}/confirm`, {
      method: 'PATCH',
      token: n2Token,
      body: JSON.stringify({ statut: 'CONFIRMEE', commentaire_decision: 'Validé' }),
    });
    assert.equal(confRes.status, 200);
    const verifyCode = String(
      (confRes.data.decision as { pdf_verification_code: string }).pdf_verification_code
    );

    const pdfRes = await fetch(`${baseUrl}/api/exclusions/${decId}/pdf`, {
      headers: {
        Authorization: `Bearer ${n2Token}`,
        Origin: 'http://localhost:3000',
      },
    });
    assert.equal(pdfRes.status, 200);
    const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
    assert.equal(pdfBuf.subarray(0, 4).toString('utf8'), '%PDF');

    let extractedText = '';
    const rawPdf = pdfBuf.toString('latin1');
    const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
    for (const match of rawPdf.matchAll(streamRegex)) {
      try {
        const inflated = inflateSync(Buffer.from(match[1], 'latin1')).toString('latin1');
        extractedText += `\n${inflated}`;
        for (const tj of inflated.matchAll(/\[([^\]]+)\]\s*TJ/g)) {
          for (const hexMatch of tj[1].matchAll(/<([0-9a-fA-F]+)>/g)) {
            extractedText += Buffer.from(hexMatch[1], 'hex').toString('latin1');
          }
          extractedText += '\n';
        }
      } catch {
        // non-deflate stream (e.g. image)
      }
    }
    assert.ok(extractedText.includes(`http://localhost:3000/verify/${verifyCode}`));
    assert.ok(!extractedText.includes(':5000/api/verify/'));

    const validVerify = await api(`/api/verify/${verifyCode}`);
    assert.equal(validVerify.status, 200);
    assert.equal(validVerify.data.verified, true);

    const unknownVerify = await api('/api/verify/UBMA-EX-DOESNOTEXIST');
    assert.equal(unknownVerify.status, 404);
    assert.equal(unknownVerify.data.verified, false);

    // 7. V1 Supabase fallback comment metadata round-trip preserves v4 statuses & verification code
    for (const st of ['EN_ATTENTE_CHEF', 'EXONERE', 'CONFIRMEE'] as const) {
      const encoded = encodeDecisionCommentWithMeta('Décision motivée', {
        statut: st,
        pdf_verification_code: 'UBMA-EX-ROUNDTRIP',
        progres_synced: st === 'CONFIRMEE',
        nb_absences_justifiees: 1,
        nb_absences_totales: 4,
        motif_depassement: 'UNJUSTIFIED_LIMIT',
      });
      const hydrated = hydrateDecisionRow({
        id: 'dec-1',
        etudiant_id: G1_STUDENT_3_ID,
        module_id: MOD_ALGO3_ID,
        nb_absences_non_justifiees: 3,
        nb_total_seances: 10,
        statut: st === 'CONFIRMEE' ? 'CONFIRMEE' : 'PROPOSEE',
        proposee_par: null,
        validee_par: null,
        motif: 'Test',
        commentaire_decision: encoded,
        date_proposition: new Date().toISOString(),
        date_decision: null,
      } as DecisionExclusion);
      assert.equal(hydrated.statut, st);
      assert.equal(hydrated.commentaire_decision, 'Décision motivée');
      assert.equal(hydrated.pdf_verification_code, 'UBMA-EX-ROUNDTRIP');
      assert.equal(hydrated.progres_synced, st === 'CONFIRMEE');
    }
  });

  it('Auto teacher absence detection: flags elapsed PLANIFIEE sessions without QR/attendance/rattrapage, skips completed ones, and lets N1 resolve', async () => {
    const a2Token = await loginPreset('A2');
    const n1Token = await loginPreset('N1');

    // Pick two upcoming PLANIFIEE occurrences for SEANCE_2_TD_ID
    const planned = store.seance_occurrences
      .filter((o) => o.seance_id === SEANCE_2_TD_ID && o.statut === 'PLANIFIEE')
      .sort((a, b) => a.date_seance.localeCompare(b.date_seance));
    assert.ok(planned.length >= 2, 'Expected at least 2 PLANIFIEE occurrences for SEANCE_2_TD_ID');

    const occConducted = planned[0];
    const occMissed = planned[1];

    // Teacher starts QR on occConducted -> transitions it to EFFECTUEE (not flagged as missed)
    const startQr = await api(`/api/seances/${SEANCE_2_TD_ID}/qr/start`, {
      method: 'POST',
      token: a2Token,
      body: JSON.stringify({ occurrence_id: occConducted.id }),
    });
    assert.equal(startQr.status, 200);
    assert.equal(
      store.seance_occurrences.find((o) => o.id === occConducted.id)?.statut,
      'EFFECTUEE'
    );

    // Scan after occMissed ends -> occMissed is flagged SIGNALE, occConducted is skipped
    const scanAfterEnd = `${occMissed.date_seance}T23:59:00.000Z`;
    const scan1 = await api('/api/rattrapages/teacher-absences/scan', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({ referenceNow: scanAfterEnd }),
    });
    assert.equal(scan1.status, 200);
    assert.ok(Number(scan1.data.newlyDetectedCount) >= 1);

    const list = scan1.data.absences as Array<{
      occurrence_id: string;
      statut: string;
      seance_id: string;
    }>;
    assert.ok(!list.some((a) => a.occurrence_id === occConducted.id));
    const missedEntry = list.find((a) => a.occurrence_id === occMissed.id);
    assert.ok(missedEntry);
    assert.equal(missedEntry.statut, 'SIGNALE');

    // Re-running scan is idempotent (no duplicate alerts)
    const scan2 = await api('/api/rattrapages/teacher-absences/scan', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({ referenceNow: scanAfterEnd }),
    });
    assert.equal(scan2.status, 200);
    assert.equal(scan2.data.newlyDetectedCount, 0);

    // A2 cannot resolve teacher absence alert (403); N1 resolves -> JUSTIFIE
    const a2Resolve = await api(`/api/rattrapages/teacher-absences/${occMissed.id}/resolve`, {
      method: 'PATCH',
      token: a2Token,
      body: JSON.stringify({ statut: 'JUSTIFIE' }),
    });
    assert.equal(a2Resolve.status, 403);

    const n1Resolve = await api(`/api/rattrapages/teacher-absences/${occMissed.id}/resolve`, {
      method: 'PATCH',
      token: n1Token,
      body: JSON.stringify({
        statut: 'JUSTIFIE',
        motif_resolution: 'Mission officielle validée',
      }),
    });
    assert.equal(n1Resolve.status, 200);
    assert.equal((n1Resolve.data.absence as { statut: string }).statut, 'JUSTIFIE');
  });

  it('Cancelled CM/TD/TP seances and fully-cancelled occurrence sets are excluded from A2 /api/seances list and blocked on /qr/start', async () => {
    const a2Token = await loginPreset('A2');
    const n1Token = await loginPreset('N1');
    const a3Token = await loginPreset('A3');

    // Before cancellation: SEANCE_1_CM_ID (CM) and SEANCE_2_TD_ID (TD) are in A2's list
    const beforeList = await api('/api/seances?include_occurrences=true', { token: a2Token });
    assert.equal(beforeList.status, 200);
    const beforeIds = new Set(
      (beforeList.data.seances as Array<{ id: string }>).map((s) => s.id)
    );
    assert.ok(beforeIds.has(SEANCE_1_CM_ID));
    assert.ok(beforeIds.has(SEANCE_2_TD_ID));

    // 1) Cancel a single occurrence of SEANCE_1_CM_ID -> starting QR on that occurrence is rejected (403)
    const cmOccs = store.seance_occurrences.filter(
      (o) => o.seance_id === SEANCE_1_CM_ID && o.statut !== 'ANNULEE'
    );
    assert.ok(cmOccs.length >= 2);
    const cancelledOcc = cmOccs[0];
    const occCancelRes = await api(
      `/api/edt/${deterministicUuid(11, 2)}/week-seance`,
      {
        method: 'PATCH',
        token: n1Token,
        body: JSON.stringify({
          occurrence_id: cancelledOcc.id,
          seance_id: SEANCE_1_CM_ID,
          statut: 'ANNULEE',
          motif_modification: 'Annulation ponctuelle test',
        }),
      }
    );
    assert.equal(occCancelRes.status, 200);

    const qrOnCancelledOcc = await api(`/api/seances/${SEANCE_1_CM_ID}/qr/start`, {
      method: 'POST',
      token: a2Token,
      body: JSON.stringify({ occurrence_id: cancelledOcc.id }),
    });
    assert.equal(qrOnCancelledOcc.status, 403);

    // 2) Cancel ALL remaining occurrences of SEANCE_1_CM_ID -> excluded from A2 list and /qr/start blocked
    for (const occ of cmOccs.slice(1)) {
      occ.statut = 'ANNULEE';
    }
    const afterAllOccsCancelled = await api('/api/seances?include_occurrences=true', {
      token: a2Token,
    });
    assert.equal(afterAllOccsCancelled.status, 200);
    const afterAllOccIds = new Set(
      (afterAllOccsCancelled.data.seances as Array<{ id: string }>).map((s) => s.id)
    );
    assert.ok(!afterAllOccIds.has(SEANCE_1_CM_ID));

    const qrWhenAllOccsCancelled = await api(`/api/seances/${SEANCE_1_CM_ID}/qr/start`, {
      method: 'POST',
      token: a2Token,
    });
    assert.equal(qrWhenAllOccsCancelled.status, 403);

    // 3) Put SEANCE_2_TD_ID's room (SALLE-I01) in MAINTENANCE -> cancels TD seance & excludes it from A2 list
    const maintRes = await api('/api/edt/rooms/SALLE-I01/status', {
      method: 'PATCH',
      token: a3Token,
      body: JSON.stringify({ statut: 'MAINTENANCE' }),
    });
    assert.equal(maintRes.status, 200);

    const afterMaintList = await api('/api/seances?include_occurrences=true', { token: a2Token });
    assert.equal(afterMaintList.status, 200);
    const afterMaintIds = new Set(
      (afterMaintList.data.seances as Array<{ id: string }>).map((s) => s.id)
    );
    assert.ok(!afterMaintIds.has(SEANCE_2_TD_ID));

    const qrOnMaintCancelled = await api(`/api/seances/${SEANCE_2_TD_ID}/qr/start`, {
      method: 'POST',
      token: a2Token,
    });
    assert.equal(qrOnMaintCancelled.status, 403);
  });
});
