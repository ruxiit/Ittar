process.env.ITTAR_TEST_MODE = '1';

import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import config from '../config/index.js';
import app from '../src/app.js';
import { deterministicUuid } from '../src/data/demo-dataset.js';
import store, { ROLES, resetStore } from '../src/data/store.js';

let server: Server;
let baseUrl = '';
const originalProgresUrl = config.externalMocks.progresBaseUrl;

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

describe('Full 11-Step Demo Scenario Compatibility & Traceability', () => {
  it('verifies Steps 1-11 end-to-end including thresholds (4 préavis / 5 alert), conflicts, Ramadan/holidays, published move, QR, justificatif clear, +15m replacement, EMDs/PDFs, dashboards & logs', async () => {
    const n1Token = await loginPreset('N1');
    const n2Token = await loginPreset('N2');
    const a2Token = await loginPreset('A2');
    const a1G1Token = await loginPreset('A1_G1');
    const a1G2Token = await loginPreset('A1_G2');

    const chefMathLogin = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'chef.math@ubma.dz', password: 'Ittar2026!' }),
    });
    assert.equal(chefMathLogin.status, 200);
    const chefMathToken = String(chefMathLogin.data.token);

    const DEPT_INFO_ID = store.departements.find((d) => d.code === 'INFO')?.id ?? store.departements[0].id;
    const DEPT_MATH_ID = store.departements.find((d) => d.code === 'MATH')?.id ?? store.departements[1].id;
    const MOD_ALGO3_ID = deterministicUuid(8, 1);
    const MOD_BDD2_ID = deterministicUuid(8, 2);
    const MOD_SYS2_ID = deterministicUuid(8, 3);
    const EDT_SEC_A_ID = deterministicUuid(11, 2);
    const SEANCE_1_CM_ID = deterministicUuid(12, 1);
    const SEANCE_2_TD_ID = deterministicUuid(12, 2);
    const GRP_G1_ID = deterministicUuid(3, 1);

    // STEP 1: Calendar already loaded & Dean allocates rooms to both departments
    const calRes = await api('/api/governance/calendar', { token: n2Token });
    assert.equal(calRes.status, 200);
    const calendar = calRes.data.calendar as {
      jours_feries: Array<{ date: string }>;
      ramadan_debut: string;
      ramadan_fin: string;
    };
    assert.ok(calendar.jours_feries.length >= 2);
    assert.ok(calendar.ramadan_debut && calendar.ramadan_fin);

    const infoAllocs = store.attributions_salles
      .filter((a) => a.departement_id === DEPT_INFO_ID)
      .map((a) => a.salle_code);
    const mathAllocs = store.attributions_salles
      .filter((a) => a.departement_id === DEPT_MATH_ID)
      .map((a) => a.salle_code);

    const allocInfoRes = await api('/api/governance/room-allocations', {
      method: 'PUT',
      token: n2Token,
      body: JSON.stringify({ departement_id: DEPT_INFO_ID, salle_codes: infoAllocs }),
    });
    assert.equal(allocInfoRes.status, 200);
    const allocMathRes = await api('/api/governance/room-allocations', {
      method: 'PUT',
      token: n2Token,
      body: JSON.stringify({ departement_id: DEPT_MATH_ID, salle_codes: mathAllocs }),
    });
    assert.equal(allocMathRes.status, 200);

    // STEP 2: Department Chef configures Normal grid (shifted break), Ramadan grid, TD/TP weights, ref load, unchecked module, CM unchecked, threshold=5
    const normalGridRes = await api('/api/governance/grids', {
      method: 'PUT',
      token: n1Token,
      body: JSON.stringify({
        type: 'NORMALE',
        pause_debut: '12:30',
        pause_duree_min: 30,
        creneaux: [
          { debut: '08:00', fin: '09:30' },
          { debut: '09:30', fin: '11:00' },
          { debut: '11:00', fin: '12:30' },
          { debut: '13:00', fin: '14:30' },
          { debut: '14:30', fin: '16:00' },
          { debut: '16:00', fin: '17:30' },
        ],
      }),
    });
    assert.equal(normalGridRes.status, 200);

    const ramadanGridRes = await api('/api/governance/grids', {
      method: 'PUT',
      token: n1Token,
      body: JSON.stringify({
        type: 'RAMADAN',
        pause_debut: '11:50',
        pause_duree_min: 40,
        creneaux: [
          { debut: '08:30', fin: '09:30' },
          { debut: '09:40', fin: '10:40' },
          { debut: '10:50', fin: '11:50' },
          { debut: '12:30', fin: '13:30' },
          { debut: '13:40', fin: '14:40' },
          { debut: '14:50', fin: '15:50' },
        ],
      }),
    });
    assert.equal(ramadanGridRes.status, 200);

    const settingsRes = await api('/api/governance/settings', {
      method: 'PATCH',
      token: n1Token,
      body: JSON.stringify({
        seuil_absences: 5,
        compter_absences_cm: false,
        ponderation_td: 1.0,
        ponderation_tp: 0.75,
        charges_reference: { PR: 6, MCA: 9, MCB: 9, MAA: 9, MAB: 9, VACATAIRE: 6 },
        module_toggles: [{ module_id: MOD_BDD2_ID, absences_comptees: false }],
      }),
    });
    assert.equal(settingsRes.status, 200);

    // STEP 3: Remind late teacher, close campaign, auto-propose, assign vacataire on uncovered need, resolve surcharge, validate
    const remindRes = await api('/api/wishes/campaign/remind', { method: 'POST', token: n1Token });
    assert.equal(remindRes.status, 200);
    assert.ok(Number(remindRes.data.remindedCount) >= 1);

    const closeRes = await api('/api/wishes/campaign/close', { method: 'POST', token: n1Token });
    assert.equal(closeRes.status, 200);

    const proposeRes = await api('/api/wishes/allocate', { method: 'POST', token: n1Token });
    assert.equal(proposeRes.status, 200);

    const vacataire = store.utilisateurs.find(
      (u) => u.departement_id === DEPT_INFO_ID && u.statut_enseignant === 'VACATAIRE'
    )!;
    assert.ok(vacataire);
    const vacAllocRes = await api('/api/wishes/allocations', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({
        enseignant_id: vacataire.id,
        module_id: MOD_ALGO3_ID,
        type: 'TP',
        groupe_id: GRP_G1_ID,
        cible_label: 'TP F05',
      }),
    });
    assert.equal(vacAllocRes.status, 201);

    // Treat a surcharge by adding then removing an extra allocation cleanly
    const extraTeacher = store.utilisateurs.find(
      (u) => u.departement_id === DEPT_INFO_ID && u.role === ROLES.A2_ENSEIGNANT && u.statut_enseignant === 'PERMANENT'
    )!;
    const extraRes = await api('/api/wishes/allocations', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({
        enseignant_id: extraTeacher.id,
        module_id: MOD_ALGO3_ID,
        type: 'TD',
        groupe_id: GRP_G1_ID,
        cible_label: 'TD Surcharge Temp',
      }),
    });
    assert.equal(extraRes.status, 201);
    const extraId = String((extraRes.data.allocation as { id: string }).id);
    const removeExtraRes = await api(`/api/wishes/allocations/${extraId}`, {
      method: 'DELETE',
      token: n1Token,
      body: JSON.stringify({ motif: 'Traitement surcharge' }),
    });
    assert.equal(removeExtraRes.status, 200);

    const valRes = await api('/api/wishes/validate', { method: 'POST', token: n1Token });
    assert.equal(valRes.status, 200);

    // STEP 4: Starter draft EDT has 5 conflicts -> resolve all 5 with system proposals -> indebted student warning -> publish -> Math chef isolated
    const demoConfRes = await api('/api/edt/demo-conflicts-draft', { method: 'POST', token: n1Token });
    assert.equal(demoConfRes.status, 201);
    const confEdtId = String((demoConfRes.data.edt as { id: string }).id);

    const reportBefore = await api(`/api/edt/${confEdtId}/conflicts`, { token: n1Token });
    assert.equal(reportBefore.status, 200);
    assert.equal(reportBefore.data.blockingConflictsCount, 5);

    for (let step = 0; step < 5; step += 1) {
      const rep = await api(`/api/edt/${confEdtId}/conflicts`, { token: n1Token });
      assert.equal(rep.status, 200);
      const conflictItems = rep.data.conflicts as Array<{
        seance_id: string;
        resolutions: Array<{
          jour_semaine: string;
          creneau_horaire: string;
          salle_code: string;
          enseignant_id: string;
        }>;
      }>;
      if (conflictItems.length === 0) break;
      const item = conflictItems[0];
      assert.ok(item.resolutions.length >= 1, 'Expected system resolution proposal');
      let resolved = false;
      for (const prop of item.resolutions) {
        const patchRes = await api(`/api/seances/${item.seance_id}`, {
          method: 'PATCH',
          token: n1Token,
          body: JSON.stringify({
            jour_semaine: prop.jour_semaine,
            creneau_horaire: prop.creneau_horaire,
            salle_code: prop.salle_code,
            enseignant_id: prop.enseignant_id,
          }),
        });
        if (patchRes.status === 200) {
          resolved = true;
          break;
        }
      }
      assert.equal(resolved, true, `Failed to resolve conflict for seance ${item.seance_id}`);
    }

    const reportAfter = await api(`/api/edt/${confEdtId}/conflicts`, { token: n1Token });
    assert.equal(reportAfter.status, 200);
    assert.equal(reportAfter.data.blockingConflictsCount, 0);
    assert.equal(reportAfter.data.canPublish, true);

    const debtsRes = await api('/api/governance/debts', { token: n1Token });
    assert.equal(debtsRes.status, 200);
    assert.ok((debtsRes.data.debts as unknown[]).length >= 1);

    const pubRes = await api(`/api/edt/${confEdtId}/publish`, { method: 'PATCH', token: n1Token });
    assert.equal(pubRes.status, 200);

    // Math Chef must NOT see INFO draft/published EDT
    const mathEdtList = await api('/api/edt', { token: chefMathToken });
    assert.equal(mathEdtList.status, 200);
    assert.ok(
      !(mathEdtList.data.emplois_du_temps as Array<{ id: string }>).some((e) => e.id === confEdtId)
    );
    const mathForbiddenConf = await api(`/api/edt/${confEdtId}/conflicts`, { token: chefMathToken });
    assert.equal(mathForbiddenConf.status, 403);

    // STEP 5: No occurrences on public holidays; Ramadan occurrences follow RAMADAN grid; indebted student chooses session
    const holidaySet = new Set(calendar.jours_feries.map((h) => h.date));
    const secAOccs = store.seance_occurrences.filter((o) =>
      store.seances.some((s) => s.id === o.seance_id && s.emploi_du_temps_id === EDT_SEC_A_ID)
    );
    assert.ok(secAOccs.length > 0);
    for (const occ of secAOccs) {
      assert.ok(!holidaySet.has(occ.date_seance.slice(0, 10)), `Holiday occurrence leaked: ${occ.date_seance}`);
      if (
        occ.date_seance.slice(0, 10) >= calendar.ramadan_debut.slice(0, 10) &&
        occ.date_seance.slice(0, 10) <= calendar.ramadan_fin.slice(0, 10) &&
        occ.creneau_horaire !== '17:30-19:00'
      ) {
        assert.equal(occ.type_grille, 'RAMADAN');
        assert.ok(
          ['08:30-09:30', '09:40-10:40', '10:50-11:50', '12:30-13:30', '13:40-14:40', '14:50-15:50'].includes(
            occ.creneau_horaire
          )
        );
      }
    }

    const g2Debts = await api('/api/governance/debts', { token: a1G2Token });
    assert.equal(g2Debts.status, 200);
    const firstDebt = (g2Debts.data.debts as Array<{ id: string; overlaps: Array<{ debt_seance_id: string }> }>)[0];
    const chooseDebtRes = await api(`/api/governance/debts/${firstDebt.id}/choose`, {
      method: 'PATCH',
      token: a1G2Token,
      body: JSON.stringify({ seance_choisie_id: firstDebt.overlaps[0].debt_seance_id }),
    });
    assert.equal(chooseDebtRes.status, 200);

    // STEP 6: Move a published seance -> notifies ONLY concerned teacher & students
    const notifCountBeforeMove = store.notifications.length;
    const seance2Obj = store.seances.find((s) => s.id === SEANCE_2_TD_ID)!;
    let moveTarget: { day: string; slot: string; room: string } | null = null;
    for (const day of ['JEUDI', 'MERCREDI', 'SAMEDI', 'DIMANCHE']) {
      for (const slot of ['14:30-16:00', '16:00-17:30', '13:00-14:30']) {
        const availMoveRes = await api(
          `/api/seances/availability?edt_id=${EDT_SEC_A_ID}&jour_semaine=${day}&creneau_horaire=${encodeURIComponent(slot)}&module_id=${seance2Obj.module_id}&type=TD&groupe_id=${GRP_G1_ID}&exclude_seance_id=${SEANCE_2_TD_ID}`,
          { token: n1Token }
        );
        if (availMoveRes.status !== 200 || availMoveRes.data.tdTpBlockedReason) continue;
        const tFree = (availMoveRes.data.teachers as Array<{ id: string; busy: boolean }>).some(
          (t) => t.id === seance2Obj.enseignant_id && !t.busy
        );
        const gFree = (availMoveRes.data.groups as Array<{ id: string; busy: boolean }>).some(
          (g) => g.id === GRP_G1_ID && !g.busy
        );
        const rFree = (
          availMoveRes.data.rooms as Array<{
            code: string;
            busy: boolean;
            disabled: boolean;
            capacityOk: boolean;
          }>
        ).find((r) => !r.disabled && !r.busy && r.capacityOk);
        if (tFree && gFree && rFree) {
          moveTarget = { day, slot, room: rFree.code };
          break;
        }
      }
      if (moveTarget) break;
    }
    assert.ok(moveTarget, 'Expected free slot & room for Step 6 move');

    const movePubRes = await api(`/api/seances/${SEANCE_2_TD_ID}`, {
      method: 'PATCH',
      token: n1Token,
      body: JSON.stringify({
        jour_semaine: moveTarget.day,
        creneau_horaire: moveTarget.slot,
        salle_code: moveTarget.room,
        allowPublishedEdit: true,
        motif: 'Déplacement ponctuel E-08',
      }),
    });
    assert.equal(movePubRes.status, 200, JSON.stringify(movePubRes.data));
    const moveNotifs = store.notifications
      .slice(notifCountBeforeMove)
      .filter((n) => n.type === 'SEANCE_MODIFIEE');
    const g1Ids = new Set(store.etudiant_groupes.filter((eg) => eg.groupe_id === GRP_G1_ID).map((eg) => eg.etudiant_id));
    const seance2TeacherId = seance2Obj.enseignant_id;
    const debtChooserIds = store.inscriptions_dettes
      .filter((d) => d.seance_choisie_id === SEANCE_2_TD_ID)
      .map((d) => d.etudiant_id);
    const expectedRecipients = new Set<string>([seance2TeacherId, ...g1Ids, ...debtChooserIds]);
    assert.equal(moveNotifs.length, expectedRecipients.size);
    for (const n of moveNotifs) {
      assert.ok(expectedRecipients.has(n.destinataire_id));
    }

    // STEP 7: QR scan, double scan refusal, out-of-group refusal, close -> 4 = préavis, 5 = chef alert, unchecked module & CM = nothing
    const qrStart = await api(`/api/seances/${SEANCE_2_TD_ID}/qr/start`, { method: 'POST', token: a2Token });
    assert.equal(qrStart.status, 200);
    const qrToken = String((qrStart.data.qr as { token: string }).token);

    // Unenrolled student (Section B / G3) scan refused (403)
    const g3Login = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'etudiant.g3@ubma.dz', password: 'Ittar2026!' }),
    });
    assert.equal(g3Login.status, 200);
    const badScan = await api('/api/presences/scan', {
      method: 'POST',
      token: String(g3Login.data.token),
      body: JSON.stringify({ seanceId: SEANCE_2_TD_ID, token: qrToken }),
    });
    assert.equal(badScan.status, 403);

    // Enrolled G1 student scans once (200), second scan refused (409)
    const goodScan = await api('/api/presences/scan', {
      method: 'POST',
      token: a1G1Token,
      body: JSON.stringify({ seanceId: SEANCE_2_TD_ID, token: qrToken }),
    });
    assert.equal(goodScan.status, 200);
    const dupScan = await api('/api/presences/scan', {
      method: 'POST',
      token: a1G1Token,
      body: JSON.stringify({ seanceId: SEANCE_2_TD_ID, token: qrToken }),
    });
    assert.equal(dupScan.status, 409);

    // Test exact threshold math at closure with seuil=5 on MOD_SYS2_ID (TD vs CM & unchecked MOD_BDD2_ID):
    // Student A (g1_02): 4 absences in MOD_SYS2_ID -> Préavis ONLY (no chef seuil alert)
    // Student B (g1_03): 5 absences in MOD_SYS2_ID -> Chef seuil alert + TB-01 studentsOverThreshold
    // Student C (g1_04): 5 absences in unchecked MOD_BDD2_ID -> NOTHING
    // Student D (g1_05): 5 absences in CM (SEANCE_1_CM_ID) with compter_absences_cm=false -> NOTHING
    const sA = deterministicUuid(4, 2);
    const sB = deterministicUuid(4, 3);
    const sC = deterministicUuid(4, 32); // G2 student for seanceBdd2TpG2 (G2)
    const sD = deterministicUuid(4, 5);
    const seanceSys2TdG1 = store.seances.find(
      (s) => s.module_id === MOD_SYS2_ID && s.groupe_id === GRP_G1_ID && s.statut === 'PUBLIEE'
    )!;
    const seanceBdd2TpG2 = store.seances.find(
      (s) => s.module_id === MOD_BDD2_ID && s.groupe_id && s.statut === 'PUBLIEE'
    )!;
    assert.ok(seanceSys2TdG1);
    assert.ok(seanceBdd2TpG2);

    const teacherSys2 = store.utilisateurs.find((u) => u.id === seanceSys2TdG1.enseignant_id)!;
    const tSys2Login = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: teacherSys2.email, password: 'Ittar2026!' }),
    });
    const tSys2Token = String(tSys2Login.data.token);

    const sys2Occs = store.seance_occurrences.filter((o) => o.seance_id === seanceSys2TdG1.id);
    assert.ok(sys2Occs.length >= 5);
    for (let i = 0; i < 4; i += 1) {
      const rA = await api('/api/presences/manual', {
        method: 'POST',
        token: tSys2Token,
        body: JSON.stringify({ seance_id: seanceSys2TdG1.id, occurrence_id: sys2Occs[i].id, etudiant_id: sA, statut: 'ABSENT' }),
      });
      assert.equal(rA.status, 200);
      if (i === 3) {
        const st = rA.data.absenceStats as { preavisReached: boolean; seuilDepasse: boolean; countedAbsencesCount: number };
        assert.equal(st.countedAbsencesCount, 4);
        assert.equal(st.preavisReached, true);
        assert.equal(st.seuilDepasse, false);
      }
    }
    for (let i = 0; i < 5; i += 1) {
      const rB = await api('/api/presences/manual', {
        method: 'POST',
        token: tSys2Token,
        body: JSON.stringify({ seance_id: seanceSys2TdG1.id, occurrence_id: sys2Occs[i].id, etudiant_id: sB, statut: 'ABSENT' }),
      });
      assert.equal(rB.status, 200);
      if (i === 4) {
        const st = rB.data.absenceStats as { preavisReached: boolean; seuilDepasse: boolean; countedAbsencesCount: number };
        assert.equal(st.countedAbsencesCount, 5);
        assert.equal(st.preavisReached, false);
        assert.equal(st.seuilDepasse, true);
      }
    }

    // Unchecked module BDD2 (5 absences -> triggers NOTHING)
    const bdd2Occs = store.seance_occurrences.filter((o) => o.seance_id === seanceBdd2TpG2.id);
    const teacherBdd2 = store.utilisateurs.find((u) => u.id === seanceBdd2TpG2.enseignant_id)!;
    const tBdd2Login = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: teacherBdd2.email, password: 'Ittar2026!' }),
    });
    const tBdd2Token = String(tBdd2Login.data.token);
    for (let i = 0; i < 5; i += 1) {
      const rC = await api('/api/presences/manual', {
        method: 'POST',
        token: tBdd2Token,
        body: JSON.stringify({ seance_id: seanceBdd2TpG2.id, occurrence_id: bdd2Occs[i].id, etudiant_id: sC, statut: 'ABSENT' }),
      });
      assert.equal(rC.status, 200);
      const st = rC.data.absenceStats as { preavisReached: boolean; seuilDepasse: boolean; thresholdExceeded: boolean };
      assert.equal(st.preavisReached, false);
      assert.equal(st.seuilDepasse, false);
      assert.equal(st.thresholdExceeded, false);
    }

    // CM absences with compter_absences_cm=false (5 absences -> triggers NOTHING)
    const cmOccs = store.seance_occurrences.filter((o) => o.seance_id === SEANCE_1_CM_ID);
    for (let i = 0; i < 5; i += 1) {
      const rD = await api('/api/presences/manual', {
        method: 'POST',
        token: a2Token,
        body: JSON.stringify({ seance_id: SEANCE_1_CM_ID, occurrence_id: cmOccs[i].id, etudiant_id: sD, statut: 'ABSENT' }),
      });
      assert.equal(rD.status, 200);
      const st = rD.data.absenceStats as { preavisReached: boolean; seuilDepasse: boolean; thresholdExceeded: boolean };
      assert.equal(st.preavisReached, false);
      assert.equal(st.seuilDepasse, false);
      assert.equal(st.thresholdExceeded, false);
    }

    // Verify sA got PREAVIS_ABSENCE and sB is in TB-01 studentsOverThreshold (and sC/sD are NOT)
    assert.ok(store.notifications.some((n) => n.destinataire_id === sA && n.type === 'PREAVIS_ABSENCE'));
    const ovStep7 = await api('/api/dashboards/overview', { token: n1Token });
    const over7 = ((ovStep7.data.departments as Array<{ tb01: { studentsOverThreshold: Array<{ etudiant_id: string }> } }>)[0]).tb01.studentsOverThreshold;
    assert.ok(over7.some((x) => x.etudiant_id === sB));
    assert.ok(!over7.some((x) => x.etudiant_id === sA));
    assert.ok(!over7.some((x) => x.etudiant_id === sC));
    assert.ok(!over7.some((x) => x.etudiant_id === sD));

    // STEP 8: Alerted student (sB) submits justificatif -> Chef accepts -> sB exits alert list!
    const sBLogin = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'etudiant.g1.03@ubma.dz', password: 'Ittar2026!' }),
    });
    const sBToken = String(sBLogin.data.token);
    const sBPresence = store.presences.find((p) => p.etudiant_id === sB && p.seance_id === seanceSys2TdG1.id && p.statut === 'ABSENT')!;
    const submitJust = await api('/api/justificatifs', {
      method: 'POST',
      token: sBToken,
      body: JSON.stringify({
        seance_id: seanceSys2TdG1.id,
        presence_id: sBPresence.id,
        motif: 'Certificat médical hospitalier',
      }),
    });
    assert.equal(submitJust.status, 201);
    const justId = String((submitJust.data.justificatif as { id: string }).id);

    const acceptJust = await api(`/api/justificatifs/${justId}`, {
      method: 'PATCH',
      token: n1Token,
      body: JSON.stringify({ statut: 'ACCEPTE', commentaire_decision: 'Justificatif recevable' }),
    });
    assert.equal(acceptJust.status, 200);
    const statsAfterJust = acceptJust.data.absenceStats as { seuilDepasse: boolean; countedAbsencesCount: number };
    assert.equal(statsAfterJust.countedAbsencesCount, 4);
    assert.equal(statsAfterJust.seuilDepasse, false);

    const ovStep8 = await api('/api/dashboards/overview', { token: n1Token });
    const over8 = ((ovStep8.data.departments as Array<{ tb01: { studentsOverThreshold: Array<{ etudiant_id: string }> } }>)[0]).tb01.studentsOverThreshold;
    assert.ok(!over8.some((x) => x.etudiant_id === sB), 'Student should leave alert list once justificatif is accepted');

    // STEP 9: +15 min elapsed session without call -> Chef receives "Enseignant absent présumé" -> confirms absence + bonus replacement teacher
    const elapsedOcc = store.seance_occurrences.find(
      (o) =>
        o.statut === 'PLANIFIEE' &&
        !store.sessions_qr.some((q) => q.seance_id === o.seance_id) &&
        !store.presences.some((p) => p.seance_id === o.seance_id)
    )!;
    assert.ok(elapsedOcc);
    const refAfterEnd = new Date(`${elapsedOcc.date_seance.slice(0, 10)}T21:00:00.000Z`).toISOString();
    const scanAbsRes = await api('/api/rattrapages/teacher-absences/scan', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({ referenceNow: refAfterEnd }),
    });
    assert.equal(scanAbsRes.status, 200);
    assert.ok(
      store.notifications.some(
        (n) => n.type === 'TEACHER_ABSENCE' && n.titre.includes('Enseignant absent présumé')
      )
    );

    const candRes = await api(
      `/api/rattrapages/teacher-absences/${elapsedOcc.seance_id}/replacement-candidates`,
      { token: n1Token }
    );
    assert.equal(candRes.status, 200);
    const firstCand = (candRes.data.candidates as Array<{ id: string }>)[0];

    const confirmAbsRes = await api(`/api/rattrapages/teacher-absences/${elapsedOcc.id}/resolve`, {
      method: 'PATCH',
      token: n1Token,
      body: JSON.stringify({
        statut: 'CONFIRMEE',
        ...(firstCand ? { remplacant_id: firstCand.id } : {}),
      }),
    });
    assert.equal(confirmAbsRes.status, 200);
    assert.equal((confirmAbsRes.data.absence as { statut: string }).statut, 'CONFIRMEE');

    // STEP 10: Schedule 2 EMDs (1 rejected for conflict 409, 1 valid -> published) + print all 5 PDFs (D-01..D-05)
    const emdSection = store.sections.find((s) => s.departement_id === DEPT_INFO_ID)!;
    const emdEdtRes = await api('/api/edt', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({
        code: 'EDT-INFO-EMD-TEST',
        section_id: emdSection.id,
        semestre: 'S6',
      }),
    });
    assert.equal(emdEdtRes.status, 201, JSON.stringify(emdEdtRes.data));
    const emdEdtId = String((emdEdtRes.data.edt as { id: string }).id);
    const l1Mod = store.modules.find((m) => m.departement_id === DEPT_INFO_ID && m.niveau === 'L1')!;
    const l1TeacherId = store.module_enseignants.find((me) => me.module_id === l1Mod.id)!.enseignant_id;

    // EMD #1: Rejected for room conflict against Section A CM in AMPHI-A DIMANCHE 08:00-09:30
    const emdConflict = await api('/api/seances', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({
        emploi_du_temps_id: emdEdtId,
        section_id: emdSection.id,
        module_id: l1Mod.id,
        enseignant_id: l1TeacherId,
        salle_code: 'AMPHI-A',
        type: 'EMD',
        jour_semaine: 'DIMANCHE',
        creneau_horaire: '08:00-09:30',
        date_seance: '2026-12-06',
      }),
    });
    assert.equal(emdConflict.status, 409);

    // EMD #2: Use conflict-free slot/room (from resolutions of rejected EMD #1 or SAMEDI 16:00-17:30) -> succeeds (201) -> publish EDT
    const emdResProp = (
      (emdConflict.data.resolutions as Array<{ jour_semaine: string; creneau_horaire: string; salle_code: string }> | undefined) ?? []
    )[0];
    const emdOk = await api('/api/seances', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({
        emploi_du_temps_id: emdEdtId,
        section_id: emdSection.id,
        module_id: l1Mod.id,
        enseignant_id: l1TeacherId,
        salle_code: emdResProp?.salle_code ?? 'AMPHI-C',
        type: 'EMD',
        jour_semaine: emdResProp?.jour_semaine ?? 'SAMEDI',
        creneau_horaire: emdResProp?.creneau_horaire ?? '16:00-17:30',
        date_seance: '2026-12-12',
      }),
    });
    assert.equal(emdOk.status, 201, JSON.stringify(emdOk.data));
    const emdPub = await api(`/api/edt/${emdEdtId}/publish`, { method: 'PATCH', token: n1Token });
    assert.equal(emdPub.status, 200, JSON.stringify(emdPub.data));

    const teacher1 = store.utilisateurs.find((u) => u.role === ROLES.A2_ENSEIGNANT && u.departement_id === DEPT_INFO_ID)!;
    const pdfPaths = [
      '/api/editions/edt-specialite.pdf',
      '/api/editions/emd-specialite.pdf',
      `/api/editions/edt-enseignant.pdf?enseignant_id=${encodeURIComponent(teacher1.id)}`,
      '/api/editions/occupation-salle.pdf?salle_code=AMPHI-A',
      `/api/editions/volume-horaire.pdf?enseignant_id=${encodeURIComponent(teacher1.id)}`,
    ];
    for (const path of pdfPaths) {
      const pdfRes = await fetch(`${baseUrl}${path}`, { headers: { Authorization: `Bearer ${n1Token}` } });
      assert.equal(pdfRes.status, 200, `PDF ${path} failed`);
      const buf = Buffer.from(await pdfRes.arrayBuffer());
      assert.equal(buf.subarray(0, 4).toString('utf8'), '%PDF');
    }

    // STEP 11: N1 single department dashboard vs N2 comparative faculty dashboard (2 departments) + complete Audit Logs
    const n1Dash = await api('/api/dashboards/overview', { token: n1Token });
    assert.equal(n1Dash.status, 200);
    assert.equal(n1Dash.data.scope, 'DEPARTEMENT');
    assert.equal((n1Dash.data.departments as unknown[]).length, 1);

    const n2Dash = await api('/api/dashboards/overview', { token: n2Token });
    assert.equal(n2Dash.status, 200);
    assert.equal(n2Dash.data.scope, 'FACULTE');
    assert.equal((n2Dash.data.departments as unknown[]).length, 2);

    const auditRes = await api('/api/audit?limit=150', { token: n2Token });
    assert.equal(auditRes.status, 200);
    const actions = new Set((auditRes.data.audit_logs as Array<{ action: string }>).map((l) => l.action));
    for (const expectedAction of [
      'UPDATE_ROOM_ALLOCATIONS',
      'UPDATE_TIME_GRID',
      'UPDATE_DEPT_SETTINGS',
      'REMIND_LATE_TEACHERS',
      'CLOSE_CAMPAIGN',
      'AUTO_PROPOSE_ALLOCATIONS',
      'ASSIGN_VACATAIRE_ALLOCATION',
      'VALIDATE_ALLOCATIONS',
      'CREATE_DEMO_CONFLICTS_EDT',
      'PUBLISH_EDT',
      'CHOOSE_DEBT_SESSION',
      'MOVE_PUBLISHED_SEANCE',
      'QR_START',
      'QR_SCAN_PRESENT',
      'QR_SCAN_REJECTED',
      'SEND_PREAVIS_ABSENCE',
      'TRIGGER_SEUIL_ALERT',
      'REVIEW_JUSTIFICATIF',
      'CLEAR_SEUIL_ALERT',
      'AUTO_DETECT_TEACHER_ABSENCE',
      'CONFIRM_TEACHER_ABSENCE_WITH_REPLACEMENT',
      'EXPORT_EDT_SPECIALITE_PDF',
      'EXPORT_EMD_SPECIALITE_PDF',
      'EXPORT_EDT_ENSEIGNANT_PDF',
      'EXPORT_OCCUPATION_SALLE_PDF',
      'EXPORT_VOLUME_HORAIRE_PDF',
    ]) {
      assert.ok(actions.has(expectedAction), `Missing audit log action: ${expectedAction}`);
    }
  });
});
