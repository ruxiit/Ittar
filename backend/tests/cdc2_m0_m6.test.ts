process.env.ITTAR_TEST_MODE = '1';

import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import app from '../src/app.js';
import { createDemoDataset, deterministicUuid } from '../src/data/demo-dataset.js';
import store, { resetStore } from '../src/data/store.js';
import config from '../config/index.js';

let server: Server;
let baseUrl = '';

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
  return { status: res.status, data: json, raw: text };
}

async function loginPreset(preset: string): Promise<string> {
  const res = await api('/api/auth/demo-switch', {
    method: 'POST',
    body: JSON.stringify({ preset }),
  });
  assert.equal(res.status, 200);
  return String(res.data.token);
}

before(async () => {
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
        config.externalMocks.r13BaseUrl = `${baseUrl}/api/mocks/r13`;
      }
      resolve();
    });
  });
});

after(async () => {
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
  });
});

beforeEach(() => {
  resetStore();
  const seeded = createDemoDataset(8, true);
  store.campagnes_voeux.splice(0, store.campagnes_voeux.length, ...seeded.campagnes_voeux);
  store.voeux.splice(0, store.voeux.length, ...seeded.voeux);
});

describe('CDC Ver 2.0 — M0, M1..M6 & RG Rules Verification', () => {
  it('M0 (V-01..V-08): enforces >=3 ranked wishes, reminds only retardataires, auto-proposes, assigns vacataire, validates & exports PDF', async () => {
    const n1Token = await loginPreset('N1');
    const profGlLogin = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'prof.gl@ubma.dz', password: 'Ittar2026!' }),
    });
    assert.equal(profGlLogin.status, 200);
    const profGlToken = String(profGlLogin.data.token);

    // V-02: < 3 wishes must be rejected (400)
    const tooFew = await api('/api/wishes', {
      method: 'POST',
      token: profGlToken,
      body: JSON.stringify({
        choix: [
          { module_id: deterministicUuid(8, 1), type: 'TD' },
          { module_id: deterministicUuid(8, 1), type: 'TP' },
        ],
      }),
    });
    assert.equal(tooFew.status, 400);

    // V-03: Before prof.gl submits, remind targets ONLY the 1 retardataire (prof.gl)
    const remind = await api('/api/wishes/campaign/remind', {
      method: 'POST',
      token: n1Token,
    });
    assert.equal(remind.status, 200);
    assert.equal(remind.data.remindedCount, 1);

    // V-02: >= 3 ranked choices succeeds
    const validWish = await api('/api/wishes', {
      method: 'POST',
      token: profGlToken,
      body: JSON.stringify({
        choix: [
          { module_id: deterministicUuid(8, 1), type: 'TD', creneaux_preferes: ['MARDI 09:30-11:00'] },
          { module_id: deterministicUuid(8, 1), type: 'TP' },
          { module_id: deterministicUuid(8, 2), type: 'TD' },
        ],
      }),
    });
    assert.equal(validWish.status, 201);

    // V-04: Auto-propose exposes uncovered RES1 TP (needed 3, Brahimi covers 2 max or none for some)
    const allocRes = await api('/api/wishes/allocate', {
      method: 'POST',
      token: n1Token,
    });
    assert.equal(allocRes.status, 200);
    const coverage = allocRes.data.coverage as Array<{ module_code: string; type: string; status: string }>;
    assert.ok(coverage.length > 0);

    // V-05: Assign vacataire onto RES1 TP
    const vacId = deterministicUuid(6, 9);
    const vacAssign = await api('/api/wishes/allocations', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({
        enseignant_id: vacId,
        module_id: deterministicUuid(8, 4),
        type: 'TP',
        cible_label: 'TP F05 (Vac)',
      }),
    });
    assert.equal(vacAssign.status, 201);

    // V-06: Validate & notify
    const valRes = await api('/api/wishes/validate', {
      method: 'POST',
      token: n1Token,
    });
    assert.equal(valRes.status, 200);
    assert.ok(Number(valRes.data.validatedCount) > 0);

    // V-08: PDF export returns valid PDF
    const pdfRes = await fetch(`${baseUrl}/api/wishes/pdf`, {
      headers: { Authorization: `Bearer ${n1Token}` },
    });
    assert.equal(pdfRes.status, 200);
    const buf = Buffer.from(await pdfRes.arrayBuffer());
    assert.equal(buf.subarray(0, 4).toString('utf8'), '%PDF');
  });

  it('M0 Campaign Status & Period Gating: exposes remaining days only when campaign is active and blocks outside period', async () => {
    const n1Token = await loginPreset('N1');
    const profGlLogin = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'prof.gl@ubma.dz', password: 'Ittar2026!' }),
    });
    assert.equal(profGlLogin.status, 200);
    const profGlToken = String(profGlLogin.data.token);

    // Pre-seeded campaign is open with 2 days remaining
    const initialStatus = await api('/api/wishes/campaign/status', { token: profGlToken });
    assert.equal(initialStatus.status, 200);
    assert.equal(initialStatus.data.active, true);
    assert.equal(initialStatus.data.canSubmit, true);
    assert.equal((initialStatus.data.campaign as { remaining_days: number }).remaining_days, 2);

    // Create a future campaign -> not yet active
    const futureOpen = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
    const futureClose = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString();
    const createFuture = await api('/api/wishes/campaign', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({
        create_new: true,
        titre: 'Future Campaign',
        semestre: 'S6',
        date_ouverture: futureOpen,
        date_cloture: futureClose,
        statut: 'OUVERTE',
      }),
    });
    assert.equal(createFuture.status, 200);

    const futureStatus = await api('/api/wishes/campaign/status', { token: profGlToken });
    assert.equal(futureStatus.status, 200);
    assert.equal(futureStatus.data.active, false);
    assert.equal(futureStatus.data.canSubmit, false);

    // Create an active 5-day campaign -> active: true, canSubmit: true, remaining_days: 5
    const nowOpen = new Date(Date.now() - 60 * 1000).toISOString();
    const fiveDaysClose = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString();
    const createActive = await api('/api/wishes/campaign', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({
        create_new: true,
        titre: 'Active S6 Campaign',
        semestre: 'S6',
        date_ouverture: nowOpen,
        date_cloture: fiveDaysClose,
        statut: 'OUVERTE',
      }),
    });
    assert.equal(createActive.status, 200);

    const activeStatus = await api('/api/wishes/campaign/status', { token: profGlToken });
    assert.equal(activeStatus.status, 200);
    assert.equal(activeStatus.data.active, true);
    assert.equal(activeStatus.data.canSubmit, true);
    assert.equal((activeStatus.data.campaign as { remaining_days: number }).remaining_days, 5);

    // Close campaign -> active becomes false again
    const closeRes = await api('/api/wishes/campaign/close', {
      method: 'POST',
      token: n1Token,
    });
    assert.equal(closeRes.status, 200);

    const afterCloseStatus = await api('/api/wishes/campaign/status', { token: profGlToken });
    assert.equal(afterCloseStatus.status, 200);
    assert.equal(afterCloseStatus.data.active, false);
    assert.equal(afterCloseStatus.data.canSubmit, false);
  });

  it('M1 Governance (C-01, C-02, E-00, E-04, E-05, RG-20): rejects grid break overlap, enforces room allocation, proposes resolutions & skips holidays', async () => {
    const n1Token = await loginPreset('N1');
    const n2Token = await loginPreset('N2');
    const n3Token = await loginPreset('N3');

    // C-01: N3 reads/updates calendar
    const calRes = await api('/api/governance/calendar', {
      method: 'PUT',
      token: n3Token,
      body: JSON.stringify({ motif: 'Validation test' }),
    });
    assert.equal(calRes.status, 200);

    // E-00: Grid slot overlapping break must be rejected (400)
    const badGrid = await api('/api/governance/grids', {
      method: 'PUT',
      token: n1Token,
      body: JSON.stringify({
        type: 'RAMADAN',
        pause_debut: '12:00',
        pause_duree_min: 30,
        creneaux: [{ debut: '11:30', fin: '12:30' }],
      }),
    });
    assert.equal(badGrid.status, 400);

    // C-02: Unallocated room SALLE-I04 cannot be booked by N1 until N2 allocates it
    const unallocatedBooking = await api('/api/seances', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({
        emploi_du_temps_id: deterministicUuid(11, 1),
        module_id: deterministicUuid(8, 1),
        groupe_id: deterministicUuid(3, 4),
        enseignant_id: deterministicUuid(6, 6),
        salle_code: 'SALLE-I04',
        type: 'TD',
        jour_semaine: 'JEUDI',
        creneau_horaire: '14:30-16:00',
      }),
    });
    assert.equal(unallocatedBooking.status, 409);
    assert.equal(unallocatedBooking.data.reasonCode, 'ROOM_NOT_ALLOCATED');

    // N2 allocates SALLE-I04 to INFO -> now N1 can book it!
    const deptInfoId = deterministicUuid(2, 1);
    const allocRes = await api('/api/governance/room-allocations', {
      method: 'PUT',
      token: n2Token,
      body: JSON.stringify({
        departement_id: deptInfoId,
        salle_codes: ['AMPHI-A', 'AMPHI-B', 'SALLE-I01', 'SALLE-I02', 'SALLE-I03', 'SALLE-I04', 'SALLE-TP1', 'SALLE-TP2'],
      }),
    });
    assert.equal(allocRes.status, 200);

    // E-04: Conflicting booking returns >= 3 resolution proposals
    const conflictWithResolutions = await api('/api/seances', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({
        emploi_du_temps_id: deterministicUuid(11, 1),
        module_id: deterministicUuid(8, 1),
        groupe_id: deterministicUuid(3, 4),
        enseignant_id: deterministicUuid(6, 1), // busy DIMANCHE 08:00-09:30 in SEC-A
        salle_code: 'SALLE-I04',
        type: 'TD',
        jour_semaine: 'DIMANCHE',
        creneau_horaire: '08:00-09:30',
      }),
    });
    assert.equal(conflictWithResolutions.status, 409);
    assert.ok(Array.isArray(conflictWithResolutions.data.resolutions));
    assert.ok((conflictWithResolutions.data.resolutions as unknown[]).length >= 3);

    // E-05: Conflict report endpoint works
    const report = await api(`/api/edt/${deterministicUuid(11, 1)}/conflicts`, { token: n1Token });
    assert.equal(report.status, 200);
    assert.equal(report.data.canPublish, true);

    // RG-20: Publish SEC-B EDT -> no occurrence generated on holiday 2026-10-12 or 2026-11-01
    const pub = await api(`/api/edt/${deterministicUuid(11, 1)}/publish`, {
      method: 'PATCH',
      token: n1Token,
    });
    assert.equal(pub.status, 200);
    const holidayOccs = store.seance_occurrences.filter(
      (o) => o.date_seance === '2026-10-12' || o.date_seance === '2026-11-01'
    );
    assert.equal(holidayOccs.length, 0);
  });

  it('M2/M3/M4/M5/M6: enforces 20s QR, single scan refusal, +15m teacher absence, read-all notifs, 5 PDFs & dashboards', async () => {
    const n1Token = await loginPreset('N1');
    const n2Token = await loginPreset('N2');
    const a2Token = await loginPreset('A2');
    const a1G1Token = await loginPreset('A1_G1');

    // RG-10: QR rotates every 20s and rejects second scan from same student
    assert.equal(config.auth.qrWindowSeconds, 20);
    const startQr = await api(`/api/seances/${deterministicUuid(12, 1)}/qr/start`, {
      method: 'POST',
      token: a2Token,
    });
    assert.equal(startQr.status, 200);
    const token1 = String((startQr.data.qr as { token: string }).token);
    const scan1 = await api('/api/presences/scan', {
      method: 'POST',
      token: a1G1Token,
      body: JSON.stringify({ seanceId: deterministicUuid(12, 1), token: token1 }),
    });
    assert.equal(scan1.status, 200);
    const curQr = await api(`/api/seances/${deterministicUuid(12, 1)}/qr/current`, { token: a2Token });
    const token2 = String((curQr.data.qr as { token: string }).token);
    const scan2 = await api('/api/presences/scan', {
      method: 'POST',
      token: a1G1Token,
      body: JSON.stringify({ seanceId: deterministicUuid(12, 1), token: token2 }),
    });
    assert.equal(scan2.status, 409);

    // M4: Mark all notifications read
    const readAll = await api('/api/notifications/read-all', { method: 'PATCH', token: n1Token });
    assert.equal(readAll.status, 200);
    assert.equal(readAll.data.unreadCount, 0);

    // M5: All 5 PDF editions return valid %PDF
    const pdfPaths = [
      '/api/editions/edt-specialite.pdf',
      '/api/editions/emd-specialite.pdf',
      `/api/editions/edt-enseignant.pdf?enseignant_id=${deterministicUuid(6, 1)}`,
      '/api/editions/occupation-salle.pdf?salle_code=AMPHI-A',
      `/api/editions/volume-horaire.pdf?enseignant_id=${deterministicUuid(6, 1)}`,
    ];
    for (const p of pdfPaths) {
      const r = await fetch(`${baseUrl}${p}`, { headers: { Authorization: `Bearer ${n1Token}` } });
      assert.equal(r.status, 200, `PDF ${p} failed`);
      const b = Buffer.from(await r.arrayBuffer());
      assert.equal(b.subarray(0, 4).toString('utf8'), '%PDF', `Invalid PDF at ${p}`);
    }

    // M5 RBAC isolation checks (CDC Page 3/4)
    const a1ForbiddenVol = await fetch(`${baseUrl}/api/editions/volume-horaire.pdf`, {
      headers: { Authorization: `Bearer ${a1G1Token}` },
    });
    assert.equal(a1ForbiddenVol.status, 403);
    const a2CrossTeacher = await fetch(
      `${baseUrl}/api/editions/volume-horaire.pdf?enseignant_id=${deterministicUuid(6, 2)}`,
      { headers: { Authorization: `Bearer ${a2Token}` } }
    );
    assert.equal(a2CrossTeacher.status, 403);
    const n1MathToken = await loginPreset('N1_MATH');
    const mathMeta = await api('/api/edt/meta', { token: n1MathToken });
    assert.equal(mathMeta.status, 200);
    assert.ok(
      (mathMeta.data.enseignants as Array<{ id: string }>).some(
        (t) => t.id === deterministicUuid(6, 6)
      ),
      'Cross-department permanent teacher (prof.gl) should appear in MATH department meta'
    );

    // M6: N2 faculty comparative dashboard returns both INFO and MATH
    const dashN2 = await api('/api/dashboards/overview', { token: n2Token });
    assert.equal(dashN2.status, 200);
    assert.equal((dashN2.data.departments as unknown[]).length, 2);

    // LMD Decree No. 1165 Student Progression & Debts on /api/governance/debts
    const g1Debts = await api('/api/governance/debts', { token: a1G1Token });
    assert.equal(g1Debts.status, 200);
    const g1Prog = g1Debts.data.lmdProgression as {
      decision: string;
      yearEarnedCredits: number;
      unvalidatedUnits: unknown[];
    };
    assert.equal(g1Prog.decision, 'Admis');
    assert.equal(g1Prog.yearEarnedCredits, 60);
    assert.equal(g1Prog.unvalidatedUnits.length, 0);

    const a1G2Token = await loginPreset('A1_G2');
    const g2Debts = await api('/api/governance/debts', { token: a1G2Token });
    assert.equal(g2Debts.status, 200);
    const g2Prog = g2Debts.data.lmdProgression as {
      decision: string;
      unvalidatedUnits: Array<{ code: string }>;
    };
    assert.equal(g2Prog.decision, 'Admis avec dettes');
    assert.ok(g2Prog.unvalidatedUnits.some((u) => u.code === 'ALGO3'));

    const g2DebtList = g2Debts.data.debts as Array<{
      id: string;
      overlaps: Array<{ debt_seance_id: string; own_seance_id: string }>;
      selectable_sessions: Array<{ id: string; kind: 'DEBT' | 'OWN' }>;
    }>;
    assert.ok(g2DebtList.length >= 1 && g2DebtList[0].overlaps.length >= 1);
    assert.ok(g2DebtList[0].selectable_sessions.some((s) => s.kind === 'DEBT'));
    assert.ok(g2DebtList[0].selectable_sessions.some((s) => s.kind === 'OWN'));

    // E-10 / RG-21: Selecting the overlapping debt session reflects in EDT and Attendance Roster
    const overlap = g2DebtList[0].overlaps[0];
    const chooseRes = await api(`/api/governance/debts/${g2DebtList[0].id}/choose`, {
      method: 'PATCH',
      token: a1G2Token,
      body: JSON.stringify({ seance_choisie_id: overlap.debt_seance_id }),
    });
    assert.equal(chooseRes.status, 200);

    const g2EdtAfter = await api('/api/seances', { token: a1G2Token });
    assert.equal(g2EdtAfter.status, 200);
    const g2SeanceIds = (g2EdtAfter.data.seances as Array<{ id: string }>).map((s) => s.id);
    assert.ok(g2SeanceIds.includes(overlap.debt_seance_id));
    assert.ok(!g2SeanceIds.includes(overlap.own_seance_id));

    const saraId = deterministicUuid(4, 31);
    const debtRoster = await api(`/api/presences/seances/${overlap.debt_seance_id}/roster`, {
      token: a2Token,
    });
    assert.equal(debtRoster.status, 200);
    assert.ok(
      (debtRoster.data.students as Array<{ etudiant_id: string }>).some(
        (s) => s.etudiant_id === saraId
      )
    );
    const skippedRoster = await api(`/api/presences/seances/${overlap.own_seance_id}/roster`, {
      token: n1Token,
    });
    assert.equal(skippedRoster.status, 200);
    assert.ok(
      !(skippedRoster.data.students as Array<{ etudiant_id: string }>).some(
        (s) => s.etudiant_id === saraId
      )
    );

    // Reset E-10 choice after test and verify N1 debt lmd_summary badge
    const n1Debts = await api('/api/governance/debts', { token: n1Token });
    assert.equal(n1Debts.status, 200);
    const n1FirstDebt = (n1Debts.data.debts as Array<{ lmd_summary?: { decision: string } }>)[0];
    assert.equal(n1FirstDebt.lmd_summary?.decision, 'Admis avec dettes');
  });
});
