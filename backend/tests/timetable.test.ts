process.env.ITTAR_TEST_MODE = '1';

import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import config from '../config/index.js';
import app from '../src/app.js';
import { deterministicUuid } from '../src/data/demo-dataset.js';
import store, { resetStore } from '../src/data/store.js';
import { detectConflicts } from '../src/services/conflict-engine.service.js';

let server: Server;
let baseUrl = '';
const originalR13Url = config.externalMocks.r13BaseUrl;

const EDT_SEC_B_ID = deterministicUuid(11, 1); // BROUILLON (INFO Sec B)
const EDT_SEC_A_ID = deterministicUuid(11, 2); // PUBLIE (INFO Sec A)
const EDT_MATH_ID = deterministicUuid(11, 3);  // PUBLIE (MATH)

const GRP_G1_ID = deterministicUuid(3, 1);
const GRP_G2_ID = deterministicUuid(3, 2);
const GRP_G3_ID = deterministicUuid(3, 4);

const MOD_ALGO3_ID = deterministicUuid(8, 1); // CM+TD+TP
const MOD_SYS2_ID = deterministicUuid(8, 3);  // CM+TD (has_tp: false)

const PROF_ALGO_ID = deterministicUuid(6, 1); // teaches ALGO3, SYS2
const PROF_BDD_ID = deterministicUuid(6, 2);  // teaches BDD2 (NOT ALGO3)
const PROF_GL_ID = deterministicUuid(6, 6);   // teaches ALGO3, BDD2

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
  assert.equal(res.status, 200, `demo-switch ${preset} failed`);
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
  config.externalMocks.r13BaseUrl = originalR13Url;
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
  });
});

beforeEach(() => {
  resetStore();
});

describe('M1 Timetable Rules & Conflict Engine', () => {
  it('enforces working days (Sat-Thu) and rejects Friday holiday + invalid time slots', async () => {
    const token = await loginPreset('N1');

    // Friday must be rejected (400)
    const fri = await api('/api/seances', {
      method: 'POST',
      token,
      body: JSON.stringify({
        emploi_du_temps_id: EDT_SEC_B_ID,
        module_id: MOD_ALGO3_ID,
        groupe_id: GRP_G3_ID,
        enseignant_id: PROF_ALGO_ID,
        salle_code: 'SALLE-I03',
        type: 'TD',
        jour_semaine: 'VENDREDI',
        creneau_horaire: '09:30-11:00',
      }),
    });
    assert.equal(fri.status, 400);

    // Out-of-bounds time (22:30) must be rejected (400)
    const late = await api('/api/seances', {
      method: 'POST',
      token,
      body: JSON.stringify({
        emploi_du_temps_id: EDT_SEC_B_ID,
        module_id: MOD_ALGO3_ID,
        groupe_id: GRP_G3_ID,
        enseignant_id: PROF_ALGO_ID,
        salle_code: 'SALLE-I03',
        type: 'TD',
        jour_semaine: 'SAMEDI',
        creneau_horaire: '21:00-22:30',
      }),
    });
    assert.equal(late.status, 400);

    // Evening slot 20:30-22:00 on SAMEDI is valid!
    const valid = await api('/api/seances', {
      method: 'POST',
      token,
      body: JSON.stringify({
        emploi_du_temps_id: EDT_SEC_B_ID,
        module_id: MOD_ALGO3_ID,
        groupe_id: GRP_G3_ID,
        enseignant_id: PROF_ALGO_ID,
        salle_code: 'SALLE-I03',
        type: 'TD',
        jour_semaine: 'SAMEDI',
        creneau_horaire: '20:30-22:00',
      }),
    });
    assert.equal(valid.status, 201);
  });

  it('detects minute-level overlapping slots across active EDTs', async () => {
    const token = await loginPreset('N1');

    // In SEC-A, PROF_ALGO teaches DIMANCHE 08:00-09:30.
    // Booking PROF_ALGO on DIMANCHE 08:30-10:00 overlaps!
    const overlap = await api('/api/seances', {
      method: 'POST',
      token,
      body: JSON.stringify({
        emploi_du_temps_id: EDT_SEC_B_ID,
        module_id: MOD_ALGO3_ID,
        groupe_id: GRP_G3_ID,
        enseignant_id: PROF_ALGO_ID,
        salle_code: 'SALLE-I03',
        type: 'TD',
        jour_semaine: 'DIMANCHE',
        creneau_horaire: '08:30-10:00',
      }),
    });
    assert.equal(overlap.status, 409);
    assert.equal(overlap.data.resource, 'ENSEIGNANT');
  });

  it('enforces CM section exclusivity vs parallel TD/TP across different groups', async () => {
    const token = await loginPreset('N1');

    // Create new draft EDT for Section A (2 groups: G1, G2) to test CM exclusivity & parallel TD/TP
    const edtRes = await api('/api/edt', {
      method: 'POST',
      token,
      body: JSON.stringify({
        code: 'EDT-INFO-SECA-TEST',
        semestre: 'S5',
        section_id: deterministicUuid(20, 1),
        periode: 'PRINTEMPS',
      }),
    });
    assert.equal(edtRes.status, 201);
    const testEdtId = String((edtRes.data.edt as { id: string }).id);

    // 1. Add CM on LUNDI 13:00-14:30 -> succeeds with groupe_id: null
    const cmRes = await api('/api/seances', {
      method: 'POST',
      token,
      body: JSON.stringify({
        emploi_du_temps_id: testEdtId,
        module_id: MOD_ALGO3_ID,
        enseignant_id: PROF_ALGO_ID,
        salle_code: 'AMPHI-A',
        type: 'CM',
        jour_semaine: 'LUNDI',
        creneau_horaire: '13:00-14:30',
      }),
    });
    assert.equal(cmRes.status, 201);
    assert.equal((cmRes.data.seance as { groupe_id: null }).groupe_id, null);

    // 2. Trying to add TD for G1 on same LUNDI 13:00-14:30 must fail (SECTION conflict)
    const tdBlocked = await api('/api/seances', {
      method: 'POST',
      token,
      body: JSON.stringify({
        emploi_du_temps_id: testEdtId,
        module_id: MOD_SYS2_ID,
        groupe_id: GRP_G1_ID,
        enseignant_id: deterministicUuid(6, 3),
        salle_code: 'SALLE-I01',
        type: 'TD',
        jour_semaine: 'LUNDI',
        creneau_horaire: '13:00-14:30',
      }),
    });
    assert.equal(tdBlocked.status, 409);
    assert.equal(tdBlocked.data.resource, 'SECTION');

    // 3. Parallel TD for G1 & TP for G2 on MARDI 13:00-14:30 -> BOTH succeed!
    const tdG1 = await api('/api/seances', {
      method: 'POST',
      token,
      body: JSON.stringify({
        emploi_du_temps_id: testEdtId,
        module_id: MOD_ALGO3_ID,
        groupe_id: GRP_G1_ID,
        enseignant_id: PROF_ALGO_ID,
        salle_code: 'SALLE-I01',
        type: 'TD',
        jour_semaine: 'MARDI',
        creneau_horaire: '13:00-14:30',
      }),
    });
    assert.equal(tdG1.status, 201);

    const tpG2 = await api('/api/seances', {
      method: 'POST',
      token,
      body: JSON.stringify({
        emploi_du_temps_id: testEdtId,
        module_id: MOD_ALGO3_ID,
        groupe_id: GRP_G2_ID,
        enseignant_id: PROF_GL_ID,
        salle_code: 'SALLE-TP1',
        type: 'TP',
        jour_semaine: 'MARDI',
        creneau_horaire: '13:00-14:30',
      }),
    });
    assert.equal(tpG2.status, 201);

    // 4. Adding a CM on MARDI 13:00-14:30 (where G1/G2 have TD/TP) must fail (SECTION conflict)
    const cmBlocked = await api('/api/seances', {
      method: 'POST',
      token,
      body: JSON.stringify({
        emploi_du_temps_id: testEdtId,
        module_id: MOD_SYS2_ID,
        enseignant_id: deterministicUuid(6, 3),
        salle_code: 'AMPHI-B',
        type: 'CM',
        jour_semaine: 'MARDI',
        creneau_horaire: '13:00-14:30',
      }),
    });
    assert.equal(cmBlocked.status, 409);
    assert.equal(cmBlocked.data.resource, 'SECTION');
  });

  it('enforces module capabilities, qualified teachers, and /availability busy flags', async () => {
    const token = await loginPreset('N1');

    // SYS2 has has_tp: false -> TP rejected 400
    const badType = await api('/api/seances', {
      method: 'POST',
      token,
      body: JSON.stringify({
        emploi_du_temps_id: EDT_SEC_B_ID,
        module_id: MOD_SYS2_ID,
        groupe_id: GRP_G3_ID,
        enseignant_id: PROF_ALGO_ID,
        salle_code: 'SALLE-TP1',
        type: 'TP',
        jour_semaine: 'MARDI',
        creneau_horaire: '14:30-16:00',
      }),
    });
    assert.equal(badType.status, 400);

    // PROF_BDD does NOT teach ALGO3 -> rejected 400
    const badTeacher = await api('/api/seances', {
      method: 'POST',
      token,
      body: JSON.stringify({
        emploi_du_temps_id: EDT_SEC_B_ID,
        module_id: MOD_ALGO3_ID,
        groupe_id: GRP_G3_ID,
        enseignant_id: PROF_BDD_ID,
        salle_code: 'SALLE-I03',
        type: 'TD',
        jour_semaine: 'MARDI',
        creneau_horaire: '14:30-16:00',
      }),
    });
    assert.equal(badTeacher.status, 400);

    // Availability at LUNDI 08:00-09:30 for ALGO3:
    // - Only ALGO3 teachers returned (PROF_BDD excluded)
    // - PROF_ALGO is busy (teaching G1 TD in SEC-A) -> busy: true
    // - SALLE-I01, SALLE-TP1 busy -> disabled: true; SALLE-M01 maintenance -> disabled: true
    const avail = await api(
      `/api/seances/availability?edt_id=${EDT_SEC_B_ID}&jour_semaine=LUNDI&creneau_horaire=08:00-09:30&module_id=${MOD_ALGO3_ID}&type=TD`,
      { token }
    );
    assert.equal(avail.status, 200);
    const teachers = avail.data.teachers as Array<{ id: string; busy: boolean }>;
    assert.ok(teachers.every((t) => t.id !== PROF_BDD_ID));
    const profAlgoEntry = teachers.find((t) => t.id === PROF_ALGO_ID);
    assert.equal(profAlgoEntry?.busy, true);

    const rooms = avail.data.rooms as Array<{ code: string; disabled: boolean; maintenance: boolean }>;
    assert.equal(rooms.find((r) => r.code === 'SALLE-I01')?.disabled, true);
    assert.equal(rooms.find((r) => r.code === 'SALLE-M01')?.maintenance, true);
    assert.equal(rooms.find((r) => r.code === 'SALLE-M01')?.disabled, true);
  });

  it('enforces specialty isolation and room-type compatibility (CM AMPHI-only, TD/TP allowed in AMPHI)', async () => {
    const token = await loginPreset('N1');

    // Teacher from Algorithmique specialty cannot teach SYS2 (Systèmes) -> 400
    const crossSpecialty = await api('/api/seances', {
      method: 'POST',
      token,
      body: JSON.stringify({
        emploi_du_temps_id: EDT_SEC_B_ID,
        module_id: MOD_SYS2_ID,
        groupe_id: GRP_G3_ID,
        enseignant_id: PROF_ALGO_ID,
        salle_code: 'SALLE-I03',
        type: 'TD',
        jour_semaine: 'JEUDI',
        creneau_horaire: '16:00-17:30',
      }),
    });
    assert.equal(crossSpecialty.status, 400);

    // CM in TD room (SALLE-I01) -> rejected 409 SALLE
    const cmInTdRoom = await api('/api/seances', {
      method: 'POST',
      token,
      body: JSON.stringify({
        emploi_du_temps_id: EDT_SEC_B_ID,
        module_id: MOD_ALGO3_ID,
        enseignant_id: PROF_GL_ID,
        salle_code: 'SALLE-I01',
        type: 'CM',
        jour_semaine: 'JEUDI',
        creneau_horaire: '16:00-17:30',
      }),
    });
    assert.equal(cmInTdRoom.status, 409);
    assert.equal(cmInTdRoom.data.resource, 'SALLE');

    // CM in TP room (SALLE-TP1) -> rejected 409 SALLE
    const cmInTpRoom = await api('/api/seances', {
      method: 'POST',
      token,
      body: JSON.stringify({
        emploi_du_temps_id: EDT_SEC_B_ID,
        module_id: MOD_ALGO3_ID,
        enseignant_id: PROF_GL_ID,
        salle_code: 'SALLE-TP1',
        type: 'CM',
        jour_semaine: 'JEUDI',
        creneau_horaire: '16:00-17:30',
      }),
    });
    assert.equal(cmInTpRoom.status, 409);
    assert.equal(cmInTpRoom.data.resource, 'SALLE');

    // Availability for CM marks TD/TP rooms disabled
    const cmAvail = await api(
      `/api/seances/availability?edt_id=${EDT_SEC_B_ID}&jour_semaine=JEUDI&creneau_horaire=16:00-17:30&module_id=${MOD_ALGO3_ID}&type=CM`,
      { token }
    );
    assert.equal(cmAvail.status, 200);
    const cmRooms = cmAvail.data.rooms as Array<{ code: string; type: string; disabled: boolean }>;
    assert.equal(cmRooms.find((r) => r.code === 'SALLE-I01')?.disabled, true);
    assert.equal(cmRooms.find((r) => r.code === 'SALLE-TP1')?.disabled, true);
    assert.equal(cmRooms.find((r) => r.code === 'AMPHI-B')?.disabled, false);

    // TD in AMPHI room (AMPHI-B) -> allowed (201)
    const tdInAmphi = await api('/api/seances', {
      method: 'POST',
      token,
      body: JSON.stringify({
        emploi_du_temps_id: EDT_SEC_B_ID,
        module_id: MOD_ALGO3_ID,
        groupe_id: GRP_G3_ID,
        enseignant_id: PROF_GL_ID,
        salle_code: 'AMPHI-B',
        type: 'TD',
        jour_semaine: 'JEUDI',
        creneau_horaire: '16:00-17:30',
      }),
    });
    assert.equal(tdInAmphi.status, 201);

    // TP in AMPHI room (AMPHI-B) -> allowed (201)
    const tpInAmphi = await api('/api/seances', {
      method: 'POST',
      token,
      body: JSON.stringify({
        emploi_du_temps_id: EDT_SEC_B_ID,
        module_id: MOD_ALGO3_ID,
        groupe_id: GRP_G3_ID,
        enseignant_id: PROF_GL_ID,
        salle_code: 'AMPHI-B',
        type: 'TP',
        jour_semaine: 'JEUDI',
        creneau_horaire: '17:45-19:15',
      }),
    });
    assert.equal(tpInAmphi.status, 201);
  });

  it('supports atomic drag-and-drop swap (200) and rejects invalid moves/swaps with reasonCode (409)', async () => {
    const token = await loginPreset('N1');
    const SEANCE_5_ID = deterministicUuid(12, 5); // SEC-B CM AMPHI-B SAMEDI 09:30-11:00
    const SEANCE_6_ID = deterministicUuid(12, 6); // SEC-B TD SALLE-I02 DIMANCHE 11:00-12:30
    const SEANCE_7_ID = deterministicUuid(12, 7); // SEC-B CM AMPHI-B LUNDI 11:00-12:30

    // Invalid move: moving TD (seance 6) onto LUNDI 11:00-12:30 where CM (seance 7) is scheduled -> 409 SECTION_CM_BLOCKS_GROUP
    const moveBlockedByCm = await api(`/api/seances/${SEANCE_6_ID}`, {
      method: 'PATCH',
      token,
      body: JSON.stringify({
        jour_semaine: 'LUNDI',
        creneau_horaire: '11:00-12:30',
      }),
    });
    assert.equal(moveBlockedByCm.status, 409);
    assert.equal(moveBlockedByCm.data.resource, 'SECTION');
    assert.equal(moveBlockedByCm.data.reasonCode, 'SECTION_CM_BLOCKS_GROUP');

    // Valid atomic swap: seance 5 (SAMEDI 09:30 AMPHI-B) <-> seance 7 (LUNDI 11:00 AMPHI-B) -> 200
    // (Would fail with sequential PATCHes because both occupy AMPHI-B)
    const swapOk = await api('/api/seances/swap', {
      method: 'POST',
      token,
      body: JSON.stringify({
        seance_a_id: SEANCE_5_ID,
        seance_b_id: SEANCE_7_ID,
      }),
    });
    assert.equal(swapOk.status, 200);
    const swapped = swapOk.data.seances as Array<{ id: string; jour_semaine: string; creneau_horaire: string }>;
    const next5 = swapped.find((s) => s.id === SEANCE_5_ID);
    const next7 = swapped.find((s) => s.id === SEANCE_7_ID);
    assert.equal(next5?.jour_semaine, 'LUNDI');
    assert.equal(next5?.creneau_horaire, '11:00-12:30');
    assert.equal(next7?.jour_semaine, 'SAMEDI');
    assert.equal(next7?.creneau_horaire, '09:30-11:00');

    // Invalid swap: create a session at MARDI 09:30-11:00 (where SEC-A seance 4 holds AMPHI-B)
    // and try swapping it with seance 5 (which uses AMPHI-B) -> 409 ROOM_BUSY
    const createdTue = await api('/api/seances', {
      method: 'POST',
      token,
      body: JSON.stringify({
        emploi_du_temps_id: EDT_SEC_B_ID,
        module_id: MOD_ALGO3_ID,
        groupe_id: GRP_G3_ID,
        enseignant_id: PROF_GL_ID,
        salle_code: 'SALLE-I03',
        type: 'TD',
        jour_semaine: 'MARDI',
        creneau_horaire: '09:30-11:00',
      }),
    });
    assert.equal(createdTue.status, 201);
    const tueId = (createdTue.data.seance as { id: string }).id;

    const swapRoomBusy = await api('/api/seances/swap', {
      method: 'POST',
      token,
      body: JSON.stringify({
        seance_a_id: SEANCE_5_ID,
        seance_b_id: tueId,
      }),
    });
    assert.equal(swapRoomBusy.status, 409);
    assert.equal(swapRoomBusy.data.resource, 'SALLE');
    assert.equal(swapRoomBusy.data.reasonCode, 'ROOM_BUSY');
  });

  it('rejects R13 maintenance (409), creates Mode Degrade unverified draft, and blocks publish until R13 recovers', async () => {
    const token = await loginPreset('N1');

    // Maintenance room -> 409
    const maint = await api('/api/seances', {
      method: 'POST',
      token,
      body: JSON.stringify({
        emploi_du_temps_id: EDT_SEC_B_ID,
        module_id: MOD_ALGO3_ID,
        groupe_id: GRP_G3_ID,
        enseignant_id: PROF_GL_ID,
        salle_code: 'SALLE-M01',
        type: 'TD',
        jour_semaine: 'JEUDI',
        creneau_horaire: '10:15-11:45',
      }),
    });
    assert.equal(maint.status, 409);

    // Enable R13 offline chaos
    await api('/api/mocks/chaos', {
      method: 'POST',
      body: JSON.stringify({ r13Offline: true }),
    });

    const degraded = await api('/api/seances', {
      method: 'POST',
      token,
      body: JSON.stringify({
        emploi_du_temps_id: EDT_SEC_B_ID,
        module_id: MOD_ALGO3_ID,
        groupe_id: GRP_G3_ID,
        enseignant_id: PROF_GL_ID,
        salle_code: 'SALLE-I03',
        type: 'TD',
        jour_semaine: 'JEUDI',
        creneau_horaire: '11:00-12:30',
      }),
    });
    assert.equal(degraded.status, 201);
    assert.equal(degraded.data.modeDegrade, true);
    assert.equal((degraded.data.seance as { r13_verifie: boolean }).r13_verifie, false);

    // Attempt publish while R13 is offline -> blocked 409
    const pubBlocked = await api(`/api/edt/${EDT_SEC_B_ID}/publish`, {
      method: 'PATCH',
      token,
    });
    assert.equal(pubBlocked.status, 409);

    // Restore R13 -> publish succeeds and generates occurrences
    await api('/api/mocks/chaos', {
      method: 'POST',
      body: JSON.stringify({ r13Offline: false }),
    });
    const pubOk = await api(`/api/edt/${EDT_SEC_B_ID}/publish`, {
      method: 'PATCH',
      token,
    });
    assert.equal(pubOk.status, 200);
    assert.ok(Number(pubOk.data.occurrencesGenerated) > 0);
  });

  it('seeds conflict-free schedules for Section A (F05, F06, F07) and Section B (N07, N08, N09)', () => {
    const maps = {
      edts: new Map(store.emplois_du_temps.map((e) => [e.id, e])),
      sections: new Map(store.sections.map((s) => [s.id, s])),
      groupes: new Map(store.groupes.map((g) => [g.id, g])),
      modules: new Map(store.modules.map((m) => [m.id, m])),
      utilisateurs: new Map(store.utilisateurs.map((u) => [u.id, u])),
      salles: new Map(store.salles.map((s) => [s.code.toUpperCase(), s])),
    };

    for (const s of store.seances) {
      const conflicts = detectConflicts(
        store.seances,
        {
          emploi_du_temps_id: s.emploi_du_temps_id ?? s.emploi_id,
          section_id: s.section_id,
          module_id: s.module_id,
          type: s.type ?? 'CM',
          groupe_id: s.groupe_id,
          enseignant_id: s.enseignant_id,
          salle_code: s.salle_code,
          jour_semaine: s.jour_semaine ?? 'DIMANCHE',
          creneau_horaire: s.creneau_horaire ?? '08:00-09:30',
        },
        maps,
        s.id
      );
      assert.deepEqual(conflicts, [], `Conflict in seeded seance ${s.id}`);
    }

    const secAGroups = store.groupes.filter((g) => g.section === 'SEC-INFO-A').map((g) => g.code);
    const secBGroups = store.groupes.filter((g) => g.section === 'SEC-INFO-B').map((g) => g.code);
    assert.deepEqual(secAGroups, ['F05', 'F06', 'F07']);
    assert.deepEqual(secBGroups, ['N07', 'N08', 'N09']);
    assert.ok(store.seances.filter((s) => s.emploi_du_temps_id === EDT_SEC_A_ID).length >= 25);
    assert.ok(store.seances.filter((s) => s.emploi_du_temps_id === EDT_SEC_B_ID).length >= 20);
  });

  it('toggles room maintenance, disables existing seances in that room, notifies teacher & students, and blocks booking', async () => {
    const a3Token = await loginPreset('A3');
    const n1Token = await loginPreset('N1');
    const a2Token = await loginPreset('A2');
    const a1Token = await loginPreset('A1_G1');

    // Put SALLE-I01 into MAINTENANCE (currently hosts published seance 2 for PROF_ALGO & F05 students)
    const maintRes = await api('/api/edt/rooms/SALLE-I01/status', {
      method: 'PATCH',
      token: a3Token,
      body: JSON.stringify({ statut: 'MAINTENANCE' }),
    });
    assert.equal(maintRes.status, 200);
    assert.equal((maintRes.data.room as { statut_r13: string }).statut_r13, 'MAINTENANCE');
    assert.ok(Number(maintRes.data.disabledSeancesCount) >= 1);
    assert.ok((maintRes.data.disabledSeanceIds as string[]).includes(deterministicUuid(12, 2)));
    assert.ok(Number(maintRes.data.notifiedTeachersCount) >= 1);
    assert.ok(Number(maintRes.data.notifiedStudentsCount) >= 1);

    // Affected seance 2 must now be ANNULEE with qr_actif = false
    const seance2 = store.seances.find((s) => s.id === deterministicUuid(12, 2));
    assert.equal(seance2?.statut, 'ANNULEE');
    assert.equal(seance2?.qr_actif, false);

    // Both teacher (A2) and student (A1_G1) receive MAINTENANCE notification
    const a2Notifs = await api('/api/notifications', { token: a2Token });
    const a1Notifs = await api('/api/notifications', { token: a1Token });
    assert.ok(
      (a2Notifs.data.notifications as Array<{ type: string; titre: string }>).some(
        (n) => n.type === 'MAINTENANCE' && n.titre.includes('SALLE-I01')
      )
    );
    assert.ok(
      (a1Notifs.data.notifications as Array<{ type: string; titre: string }>).some(
        (n) => n.type === 'MAINTENANCE' && n.titre.includes('SALLE-I01')
      )
    );

    // Availability shows SALLE-I01 disabled in maintenance; booking fails with 409
    const avail = await api(
      `/api/seances/availability?edt_id=${EDT_SEC_B_ID}&jour_semaine=JEUDI&creneau_horaire=16:00-17:30&module_id=${MOD_ALGO3_ID}&type=TD`,
      { token: n1Token }
    );
    const i01Avail = (avail.data.rooms as Array<{ code: string; maintenance: boolean; disabled: boolean }>).find(
      (r) => r.code === 'SALLE-I01'
    );
    assert.equal(i01Avail?.maintenance, true);
    assert.equal(i01Avail?.disabled, true);

    const bookMaint = await api('/api/seances', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({
        emploi_du_temps_id: EDT_SEC_B_ID,
        module_id: MOD_ALGO3_ID,
        groupe_id: GRP_G3_ID,
        enseignant_id: PROF_GL_ID,
        salle_code: 'SALLE-I01',
        type: 'TD',
        jour_semaine: 'JEUDI',
        creneau_horaire: '16:00-17:30',
      }),
    });
    assert.equal(bookMaint.status, 409);
    assert.equal(bookMaint.data.resource, 'SALLE');

    // Restore SALLE-I01 to DISPONIBLE -> becomes available again
    const restoreRes = await api('/api/edt/rooms/SALLE-I01/status', {
      method: 'PATCH',
      token: a3Token,
      body: JSON.stringify({ statut: 'DISPONIBLE' }),
    });
    assert.equal(restoreRes.status, 200);
    assert.equal((restoreRes.data.room as { statut_r13: string }).statut_r13, 'DISPONIBLE');

    const availAfter = await api(
      `/api/seances/availability?edt_id=${EDT_SEC_B_ID}&jour_semaine=JEUDI&creneau_horaire=16:00-17:30&module_id=${MOD_ALGO3_ID}&type=TD`,
      { token: n1Token }
    );
    const i01After = (availAfter.data.rooms as Array<{ code: string; maintenance: boolean; disabled: boolean }>).find(
      (r) => r.code === 'SALLE-I01'
    );
    assert.equal(i01After?.maintenance, false);
    assert.equal(i01After?.disabled, false);
  });
});

describe('RBAC Matrix across all 6 Roles + W4 + M2 Integration', () => {
  it('enforces strict role & department/faculty isolation across endpoints', async () => {
    const a1Token = await loginPreset('A1_G1');
    const a2Token = await loginPreset('A2');
    const a3Token = await loginPreset('A3');
    const n1Token = await loginPreset('N1');
    const n2Token = await loginPreset('N2');
    const n3Token = await loginPreset('N3');

    // A1 sees ONLY published Section A EDT, NO drafts, NO etudiants in /meta
    const a1Edts = await api('/api/edt', { token: a1Token });
    const edtIds = (a1Edts.data.emplois_du_temps as Array<{ id: string }>).map((e) => e.id);
    assert.ok(edtIds.includes(EDT_SEC_A_ID));
    assert.ok(!edtIds.includes(EDT_SEC_B_ID));

    const a1Meta = await api('/api/edt/meta', { token: a1Token });
    assert.equal((a1Meta.data.etudiants as unknown[]).length, 0);

    // A1 seances: sees Section A CM + G1 TD, NOT G2 TP, NOT BROUILLON
    const a1Seances = await api('/api/seances', { token: a1Token });
    const sList = a1Seances.data.seances as Array<{ groupe_id: string | null; statut: string }>;
    assert.ok(sList.every((s) => s.statut === 'PUBLIEE' || s.statut === 'RATTRAPAGE'));
    assert.ok(sList.some((s) => s.groupe_id === null)); // CM included
    assert.ok(sList.every((s) => s.groupe_id === null || s.groupe_id === GRP_G1_ID));

    // A3 sees only published seances
    const a3Seances = await api('/api/seances', { token: a3Token });
    assert.ok(
      (a3Seances.data.seances as Array<{ statut: string }>).every((s) => s.statut === 'PUBLIEE')
    );

    // N1 cannot publish or unlock Math EDT (403)
    const n1MathPub = await api(`/api/edt/${EDT_MATH_ID}/publish`, {
      method: 'PATCH',
      token: n1Token,
    });
    assert.equal(n1MathPub.status, 403);

    // N1 cannot unlock (N2 only -> 403)
    const n1Unlock = await api(`/api/edt/${EDT_SEC_A_ID}/unlock`, {
      method: 'PATCH',
      token: n1Token,
      body: JSON.stringify({ motif: 'Test N1 unlock' }),
    });
    assert.equal(n1Unlock.status, 403);

    // N2 cannot publish (403)
    const n2Pub = await api(`/api/edt/${EDT_SEC_B_ID}/publish`, {
      method: 'PATCH',
      token: n2Token,
    });
    assert.equal(n2Pub.status, 403);

    // N2 unlock requires motif (400 without motif, 200 with motif)
    const n2UnlockNoMotif = await api(`/api/edt/${EDT_SEC_A_ID}/unlock`, {
      method: 'PATCH',
      token: n2Token,
      body: JSON.stringify({ motif: '' }),
    });
    assert.equal(n2UnlockNoMotif.status, 400);

    const n2UnlockOk = await api(`/api/edt/${EDT_SEC_A_ID}/unlock`, {
      method: 'PATCH',
      token: n2Token,
      body: JSON.stringify({ motif: 'Correction volume horaire urgente' }),
    });
    assert.equal(n2UnlockOk.status, 200);

    // N3 reads KPIs & dashboards/calendar only, and is blocked from removed modules
    const n3Stats = await api('/api/edt/stats', { token: n3Token });
    assert.equal(n3Stats.status, 200);
    assert.ok(typeof n3Stats.data.totalEdts === 'number');
    const n3Audit = await api('/api/audit', { token: n3Token });
    assert.equal(n3Audit.status, 403);
    const n3Wishes = await api('/api/wishes', { token: n3Token });
    assert.equal(n3Wishes.status, 403);
    const n3Exclusions = await api('/api/exclusions', { token: n3Token });
    assert.equal(n3Exclusions.status, 403);
    const n3Resources = await api('/api/resources', { token: n3Token });
    assert.equal(n3Resources.status, 403);
    const n3Presences = await api('/api/presences', { token: n3Token });
    assert.equal(n3Presences.status, 403);
    const n3Progres = await api('/api/mocks/progres/grades/00000004-0000-4000-8000-000000000001', {
      token: n3Token,
    });
    assert.equal(n3Progres.status, 403);

    // A2 cannot view drafts
    const a2Seances = await api('/api/seances', { token: a2Token });
    assert.ok(
      (a2Seances.data.seances as Array<{ statut: string }>).every((s) => s.statut === 'PUBLIEE')
    );

    // CDC v6 matrix: resources are authored by teachers only, governance reads them
    const n1CreateResource = await api('/api/resources', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({ module_id: MOD_ALGO3_ID, titre: 'N1 must not publish' }),
    });
    assert.equal(n1CreateResource.status, 403);

    const a2CreateResource = await api('/api/resources', {
      method: 'POST',
      token: a2Token,
      body: JSON.stringify({ module_id: MOD_ALGO3_ID, titre: 'Support de TD ALGO3' }),
    });
    assert.equal(a2CreateResource.status, 201);

    // CDC v6 matrix: A3 (scolarité/logistique) only consults timetables & room status
    const a3Presences = await api('/api/presences', { token: a3Token });
    assert.equal(a3Presences.status, 403);
    const a3Justifs = await api('/api/justificatifs', { token: a3Token });
    assert.equal(a3Justifs.status, 403);
    const a3Resources = await api('/api/resources', { token: a3Token });
    assert.equal(a3Resources.status, 403);
    const a3Progres = await api('/api/mocks/progres/grades/00000004-0000-4000-8000-000000000001', {
      token: a3Token,
    });
    assert.equal(a3Progres.status, 403);
  });

  it('completes W4 rattrapage workflow without unlocking EDT', async () => {
    const a2Token = await loginPreset('A2');
    const n1Token = await loginPreset('N1');

    // E-08 acceptance: the conflict preview must agree with the submission
    const availRes = await api(
      `/api/rattrapages/availability?seance_origine_id=${deterministicUuid(12, 1)}&jour_semaine=JEUDI&creneau_horaire=14:30-16:00&salle_code=AMPHI-A&date_proposee=2026-12-10`,
      { token: a2Token }
    );
    assert.equal(availRes.status, 200);
    assert.equal(availRes.data.available, true);

    // A2 proposes rattrapage for seance 1 (ALGO3 CM)
    const reqRes = await api('/api/rattrapages', {
      method: 'POST',
      token: a2Token,
      body: JSON.stringify({
        seance_origine_id: deterministicUuid(12, 1),
        type_demande: 'RATTRAPAGE',
        motif_absence: 'Mission de jury',
        jour_semaine: 'JEUDI',
        creneau_horaire: '14:30-16:00',
        salle_code: 'AMPHI-A',
        date_proposee: '2026-12-10',
      }),
    });
    assert.equal(reqRes.status, 201);
    const demandeId = String((reqRes.data.demande as { id: string }).id);

    // E-08: the proposed date must match the chosen weekday
    const badDateRes = await api('/api/rattrapages', {
      method: 'POST',
      token: a2Token,
      body: JSON.stringify({
        seance_origine_id: deterministicUuid(12, 1),
        type_demande: 'RATTRAPAGE',
        motif_absence: 'Mission de jury',
        jour_semaine: 'JEUDI',
        creneau_horaire: '14:30-16:00',
        salle_code: 'AMPHI-A',
        date_proposee: '2026-12-11',
      }),
    });
    assert.equal(badDateRes.status, 400);

    // N1 approves -> creates RATTRAPAGE seance while EDT stays locked
    const decRes = await api(`/api/rattrapages/${demandeId}/decision`, {
      method: 'PATCH',
      token: n1Token,
      body: JSON.stringify({ statut: 'APPROUVEE', commentaire_decision: 'Accordé' }),
    });
    assert.equal(decRes.status, 200);
    assert.equal((decRes.data.seance as { statut: string }).statut, 'RATTRAPAGE');
    assert.equal(
      store.emplois_du_temps.find((e) => e.id === EDT_SEC_A_ID)?.statut,
      'PUBLIE'
    );
  });

  it('blocks QR/attendance on BROUILLON seances and supports section-wide CM in M2', async () => {
    const a2Token = await loginPreset('A2');
    const a1Token = await loginPreset('A1_G1');
    const n1Token = await loginPreset('N1');

    // BROUILLON seance (seance 5 in SEC-B) cannot start QR or take manual attendance
    const draftQr = await api(`/api/seances/${deterministicUuid(12, 5)}/qr/start`, {
      method: 'POST',
      token: a2Token,
    });
    assert.equal(draftQr.status, 403);

    const draftManual = await api('/api/presences/manual', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({
        seance_id: deterministicUuid(12, 5),
        etudiant_id: deterministicUuid(4, 91),
        statut: 'ABSENT',
      }),
    });
    assert.equal(draftManual.status, 403);

    // Section-wide CM (seance 1: ALGO3 CM, groupe_id: null) accepts QR start & scan for G1 student!
    const cmQr = await api(`/api/seances/${deterministicUuid(12, 1)}/qr/start`, {
      method: 'POST',
      token: a2Token,
    });
    assert.equal(cmQr.status, 200);

    const scanRes = await api('/api/presences/scan', {
      method: 'POST',
      token: a1Token,
      body: JSON.stringify({
        seanceId: deterministicUuid(12, 1),
        token: String((cmQr.data.qr as { token: string }).token),
      }),
    });
    assert.equal(scanRes.status, 200);
    assert.equal(scanRes.data.status, 'PRESENT');
  });
});

describe('P-08 · Synchronisation PROGRES des absences finales', () => {
  it('sends one message per absence case and never duplicates on retry', async () => {
    const a2Token = await loginPreset('A2');
    const a1Token = await loginPreset('A1_G1');
    const n1Token = await loginPreset('N1');
    const seanceId = deterministicUuid(12, 1);
    const etudiantId = deterministicUuid(4, 1);

    // Teacher records a final absence for the student
    const manual = await api('/api/presences/manual', {
      method: 'POST',
      token: a2Token,
      body: JSON.stringify({ seance_id: seanceId, etudiant_id: etudiantId, statut: 'ABSENT' }),
    });
    assert.equal(manual.status, 200);
    const presenceId = String((manual.data.presence as { id: string }).id);

    // Student justifies, N1 refuses → the absence becomes final
    const justif = await api('/api/justificatifs', {
      method: 'POST',
      token: a1Token,
      body: JSON.stringify({ presence_id: presenceId, motif: 'Certificat non conforme' }),
    });
    assert.equal(justif.status, 201);
    const justifId = String((justif.data.justificatif as { id: string }).id);

    const refuse = await api(`/api/justificatifs/${justifId}`, {
      method: 'PATCH',
      token: n1Token,
      body: JSON.stringify({ statut: 'REFUSE', commentaire_decision: 'Justificatif non conforme' }),
    });
    assert.equal(refuse.status, 200);
    const sync = refuse.data.progresSync as {
      synced: boolean;
      queued: boolean;
      duplicateIgnored: boolean;
    };
    assert.equal(sync.synced, true);
    assert.equal(sync.queued, false);

    // The test environment received exactly ONE message for this case
    const inbox = await api('/api/mocks/progres/absences', { token: n1Token });
    assert.equal(inbox.status, 200);
    const messages = inbox.data.messages as Array<{ idempotency_key: string }>;
    const key = `absence-${presenceId}`;
    assert.equal(messages.filter((m) => m.idempotency_key === key).length, 1);
    const countAfterFirst = messages.length;

    // Re-deciding the same case must be acknowledged as a duplicate
    const refuseAgain = await api(`/api/justificatifs/${justifId}`, {
      method: 'PATCH',
      token: n1Token,
      body: JSON.stringify({ statut: 'REFUSE' }),
    });
    assert.equal(refuseAgain.status, 200);
    const syncAgain = refuseAgain.data.progresSync as { duplicateIgnored: boolean };
    assert.equal(syncAgain.duplicateIgnored, true);
    const inboxAgain = await api('/api/mocks/progres/absences', { token: n1Token });
    assert.equal((inboxAgain.data.messages as unknown[]).length, countAfterFirst);

    // PROGRES offline → the case is queued, then retried with the same key (no duplicate)
    await api('/api/mocks/chaos', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({ progresOffline: true }),
    });

    const refuseOffline = await api(`/api/justificatifs/${justifId}`, {
      method: 'PATCH',
      token: n1Token,
      body: JSON.stringify({ statut: 'REFUSE' }),
    });
    assert.equal(refuseOffline.status, 200);
    const offlineSync = refuseOffline.data.progresSync as {
      synced: boolean;
      queued: boolean;
    };
    assert.equal(offlineSync.synced, false);
    assert.equal(offlineSync.queued, true);

    await api('/api/mocks/chaos', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({ progresOffline: false }),
    });
    const retry = await api('/api/progres/sync/retry', { method: 'POST', token: n1Token });
    assert.equal(retry.status, 200);
    assert.equal(retry.data.remaining, 0);

    // Retrying a case already delivered must not create a second message
    const inboxAfterRetry = await api('/api/mocks/progres/absences', { token: n1Token });
    assert.equal((inboxAfterRetry.data.messages as unknown[]).length, countAfterFirst);

    const retryAgain = await api('/api/progres/sync/retry', { method: 'POST', token: n1Token });
    assert.equal(retryAgain.status, 200);
    assert.equal(retryAgain.data.remaining, 0);
    const inboxFinal = await api('/api/mocks/progres/absences', { token: n1Token });
    assert.equal((inboxFinal.data.messages as unknown[]).length, countAfterFirst);
  });
});
describe('E-08 · Compensation de séance (sans remplaçant)', () => {
  it('moves the same session to a conflict-free slot and keeps the teacher', async () => {
    const a2Token = await loginPreset('A2');
    const n1Token = await loginPreset('N1');
    const seanceId = deterministicUuid(12, 1);
    const targetDate = '2026-12-12'; // SAMEDI

    // The preview must accept the target slot (the original slot is excluded)
    const avail = await api(
      `/api/rattrapages/availability?seance_origine_id=${seanceId}&type_demande=REMPLACEMENT&jour_semaine=SAMEDI&creneau_horaire=16:00-17:30&salle_code=AMPHI-B&date_proposee=${targetDate}`,
      { token: a2Token }
    );
    assert.equal(avail.status, 200);
    assert.equal(avail.data.available, true);

    const req = await api('/api/rattrapages', {
      method: 'POST',
      token: a2Token,
      body: JSON.stringify({
        seance_origine_id: seanceId,
        type_demande: 'REMPLACEMENT',
        motif_absence: 'Absence pour mission de jury',
        jour_semaine: 'SAMEDI',
        creneau_horaire: '16:00-17:30',
        salle_code: 'AMPHI-B',
        date_proposee: targetDate,
      }),
    });
    assert.equal(req.status, 201);
    const demandeId = String((req.data.demande as { id: string }).id);

    const seanceCountBefore = store.seances.length;
    const dec = await api(`/api/rattrapages/${demandeId}/decision`, {
      method: 'PATCH',
      token: n1Token,
      body: JSON.stringify({ statut: 'APPROUVEE' }),
    });
    assert.equal(dec.status, 200);

    // No extra séance: the same one was moved (compensation, not replacement teacher)
    assert.equal(store.seances.length, seanceCountBefore);
    const moved = store.seances.find((s) => s.id === seanceId);
    assert.ok(moved);
    assert.equal(moved?.jour_semaine, 'SAMEDI');
    assert.equal(moved?.creneau_horaire, '16:00-17:30');
    assert.equal(moved?.salle_code, 'AMPHI-B');
    assert.equal(moved?.date_seance, targetDate);
    assert.equal(moved?.enseignant_id, PROF_ALGO_ID);
  });

  it('automatically reflects confirmed absences and confirmed exclusions in PROGRES transcript', async () => {
    const a2Token = await loginPreset('A2');
    const a1G2Token = await loginPreset('A1_G2');
    const n1Token = await loginPreset('N1');
    const n2Token = await loginPreset('N2');
    const seanceId = deterministicUuid(12, 1); // ALGO3 CM (Section A, includes G2)
    const saraId = deterministicUuid(4, 31);   // Sara Mansouri (A1_G2)

    // Initially Sara has 0 absences and 0 exclusions in PROGRES
    const initialReport = await api(`/api/mocks/progres/grades/${saraId}`, { token: a1G2Token });
    assert.equal(initialReport.status, 200);
    assert.equal(initialReport.data.absences_non_justifiees_total, 0);
    assert.equal(initialReport.data.exclusions_count, 0);

    // Teacher marks Sara ABSENT, Sara submits justificatif, N1 refuses → confirmed absence
    const manual = await api('/api/presences/manual', {
      method: 'POST',
      token: a2Token,
      body: JSON.stringify({ seance_id: seanceId, etudiant_id: saraId, statut: 'ABSENT' }),
    });
    assert.equal(manual.status, 200);
    const presenceId = String((manual.data.presence as { id: string }).id);

    const justif = await api('/api/justificatifs', {
      method: 'POST',
      token: a1G2Token,
      body: JSON.stringify({ presence_id: presenceId, motif: 'Absence non justifiée' }),
    });
    assert.equal(justif.status, 201);
    const justifId = String((justif.data.justificatif as { id: string }).id);

    const refuse = await api(`/api/justificatifs/${justifId}`, {
      method: 'PATCH',
      token: n1Token,
      body: JSON.stringify({ statut: 'REFUSE', commentaire_decision: 'Pièce invalide' }),
    });
    assert.equal(refuse.status, 200);

    // PROGRES transcript automatically shows the confirmed absence
    const afterAbsence = await api(`/api/mocks/progres/grades/${saraId}`, { token: a1G2Token });
    assert.equal(afterAbsence.status, 200);
    assert.equal(afterAbsence.data.absences_non_justifiees_total, 1);
    assert.equal(afterAbsence.data.confirmed_absences_count, 1);
    const records = afterAbsence.data.absence_records as Array<{
      presence_id: string;
      module_code: string;
      sync_status: string;
    }>;
    assert.equal(records.length, 1);
    assert.equal(records[0].presence_id, presenceId);
    assert.equal(records[0].module_code, 'ALGO3');
    assert.equal(records[0].sync_status, 'CONFIRMEE_PROGRES');

    // N1 proposes exclusion for ALGO3 and N2 confirms → PROGRES marks ALGO3 as EXCLU
    const propose = await api('/api/exclusions', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({
        etudiant_id: saraId,
        module_id: MOD_ALGO3_ID,
        avis_motive: 'Dépassement du seuil d’absences',
      }),
    });
    assert.equal(propose.status, 201);
    const decisionId = String((propose.data.decision as { id: string }).id);

    const confirm = await api(`/api/exclusions/${decisionId}/confirm`, {
      method: 'PATCH',
      token: n2Token,
      body: JSON.stringify({ statut: 'CONFIRMEE', commentaire_decision: 'Exclusion validée' }),
    });
    assert.equal(confirm.status, 200);

    const afterExclusion = await api(`/api/mocks/progres/grades/${saraId}`, { token: a1G2Token });
    assert.equal(afterExclusion.status, 200);
    assert.equal(afterExclusion.data.exclusions_count, 1);
    const grades = afterExclusion.data.grades as Array<{
      module_code: string;
      statut_module: string;
      credits_acquis: number;
      absences_non_justifiees: number;
      exclusion: { decision_id: string; pdf_verification_code: string | null } | null;
    }>;
    const algoGrade = grades.find((g) => g.module_code === 'ALGO3');
    assert.ok(algoGrade);
    assert.equal(algoGrade?.statut_module, 'EXCLU');
    assert.equal(algoGrade?.credits_acquis, 0);
    assert.equal(algoGrade?.absences_non_justifiees, 1);
    assert.equal(algoGrade?.exclusion?.decision_id, decisionId);
    assert.ok(algoGrade?.exclusion?.pdf_verification_code);
  });

  it('tracks R-05 resource view rate & downloads and enforces R-06 threaded e-learning comments', async () => {
    const a2Token = await loginPreset('A2');
    const a1G1Token = await loginPreset('A1_G1');
    const resId = deterministicUuid(15, 1); // ALGO3 resource (G1 enrolled)

    // Enrolled student downloads → increments downloads and unique view rate
    const dl = await api(`/api/resources/${resId}/download`, { token: a1G1Token });
    assert.equal(dl.status, 200);

    const listAfterDl = await api('/api/resources', { token: a2Token });
    assert.equal(listAfterDl.status, 200);
    const items = listAfterDl.data.resources as Array<{
      id: string;
      nombre_telechargements: number;
      nombre_vues_uniques: number;
      taux_visualisation_pct: number;
      nombre_commentaires: number;
    }>;
    const target = items.find((r) => r.id === resId);
    assert.ok(target);
    assert.ok(target!.nombre_telechargements >= 1);
    assert.equal(target!.nombre_vues_uniques, 1);
    assert.ok(target!.taux_visualisation_pct > 0);

    // Enrolled student posts a question, teacher replies
    const qRes = await api(`/api/resources/${resId}/comments`, {
      method: 'POST',
      token: a1G1Token,
      body: JSON.stringify({ contenu: 'Est-ce que ce chapitre est inclus dans le contrôle ?' }),
    });
    assert.equal(qRes.status, 201);
    const commentId = String((qRes.data.comment as { id: string }).id);

    const rRes = await api(`/api/resources/${resId}/comments`, {
      method: 'POST',
      token: a2Token,
      body: JSON.stringify({
        contenu: 'Oui, il est inclus.',
        parent_id: commentId,
      }),
    });
    assert.equal(rRes.status, 201);
    assert.equal((rRes.data.comment as { parent_id: string; is_teacher: boolean }).parent_id, commentId);
    assert.equal((rRes.data.comment as { is_teacher: boolean }).is_teacher, true);

    const thread = await api(`/api/resources/${resId}/comments`, { token: a1G1Token });
    assert.equal(thread.status, 200);
    assert.equal(thread.data.count, 2);
  });
});
