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
        semestre: 'S6',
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

    // Affected seance 2 must remain in timetable (PUBLIEE, NOT ANNULEE) with qr_actif = false
    const seance2 = store.seances.find((s) => s.id === deterministicUuid(12, 2));
    assert.ok(seance2);
    assert.equal(seance2.statut, 'PUBLIEE');
    assert.equal(seance2.qr_actif, false);
    assert.ok(seance2.motif_annulation);

    // Enriched GET /api/seances exposes room_maintenance_disabled = true and salle_statut = MAINTENANCE
    const secASeancesRes = await api(`/api/seances?edt_id=${EDT_SEC_A_ID}`, { token: n1Token });
    assert.equal(secASeancesRes.status, 200);
    const seance2Enriched = (
      secASeancesRes.data.seances as Array<{
        id: string;
        statut: string;
        salle_statut?: string;
        room_maintenance_disabled?: boolean;
      }>
    ).find((s) => s.id === deterministicUuid(12, 2));
    assert.equal(seance2Enriched?.statut, 'PUBLIEE');
    assert.equal(seance2Enriched?.salle_statut, 'MAINTENANCE');
    assert.equal(seance2Enriched?.room_maintenance_disabled, true);

    // Teacher (A2) cannot start QR code on a maintenance-disabled session -> 403
    const qrMaintRes = await api(`/api/seances/${seance2.id}/qr/start`, {
      method: 'POST',
      token: a2Token,
    });
    assert.equal(qrMaintRes.status, 403);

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

    // Department (N1) CAN edit/reassign the maintenance-disabled session even though EDT_SEC_A_ID is published/locked
    const availForSeance2 = await api(
      `/api/seances/availability?edt_id=${EDT_SEC_A_ID}&jour_semaine=${encodeURIComponent(
        seance2.jour_semaine ?? 'DIMANCHE'
      )}&creneau_horaire=${encodeURIComponent(
        seance2.creneau_horaire ?? '08:00-09:30'
      )}&module_id=${seance2.module_id}&type=${seance2.type ?? 'TD'}${
        seance2.groupe_id ? `&groupe_id=${seance2.groupe_id}` : ''
      }&exclude_seance_id=${seance2.id}`,
      { token: n1Token }
    );
    assert.equal(availForSeance2.status, 200);
    const freeRoom = (
      availForSeance2.data.rooms as Array<{ code: string; disabled: boolean }>
    ).find((r) => !r.disabled && r.code !== 'SALLE-I01');
    assert.ok(freeRoom, 'Expected an available fallback room for seance 2');

    const reassignRes = await api(`/api/seances/${seance2.id}`, {
      method: 'PATCH',
      token: n1Token,
      body: JSON.stringify({ salle_code: freeRoom.code }),
    });
    assert.equal(reassignRes.status, 200);
    const reassigned = reassignRes.data.seance as {
      salle_code: string;
      statut: string;
      room_maintenance_disabled?: boolean;
      motif_annulation?: string | null;
    };
    assert.equal(reassigned.salle_code, freeRoom.code);
    assert.equal(reassigned.statut, 'PUBLIEE');
    assert.equal(reassigned.room_maintenance_disabled, false);
    assert.equal(reassigned.motif_annulation ?? null, null);

    // Restore SALLE-I01 to DISPONIBLE -> becomes available again & clears maintenance motif on remaining sessions
    const restoreRes = await api('/api/edt/rooms/SALLE-I01/status', {
      method: 'PATCH',
      token: a3Token,
      body: JSON.stringify({ statut: 'DISPONIBLE' }),
    });
    assert.equal(restoreRes.status, 200);
    assert.equal((restoreRes.data.room as { statut_r13: string }).statut_r13, 'DISPONIBLE');

    const remainingMaintId = (maintRes.data.disabledSeanceIds as string[]).find(
      (sid) => sid !== seance2.id
    );
    if (remainingMaintId) {
      const restoredSeance = store.seances.find((s) => s.id === remainingMaintId);
      assert.equal(restoredSeance?.motif_annulation ?? null, null);
    }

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

    // N3 reads KPIs
    const n3Stats = await api('/api/edt/stats', { token: n3Token });
    assert.equal(n3Stats.status, 200);
    assert.ok(typeof n3Stats.data.totalEdts === 'number');

    // A2 cannot view drafts
    const a2Seances = await api('/api/seances', { token: a2Token });
    assert.ok(
      (a2Seances.data.seances as Array<{ statut: string }>).every((s) => s.statut === 'PUBLIEE')
    );
  });

  it('completes W4 rattrapage workflow without unlocking EDT', async () => {
    const a2Token = await loginPreset('A2');
    const n1Token = await loginPreset('N1');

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

  it('verifies E-01 end-to-end: N1 creates CM/TD/TP seances with all required fields and they appear in concerned views', async () => {
    const a1G1Token = await loginPreset('A1_G1');
    const a2Token = await loginPreset('A2');
    const a3Token = await loginPreset('A3');
    const n1Token = await loginPreset('N1');
    const n2Token = await loginPreset('N2');
    const n3Token = await loginPreset('N3');

    const g3Login = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'etudiant.g3@ubma.dz', password: 'Ittar2026!' }),
    });
    assert.equal(g3Login.status, 200);
    const g3Token = String(g3Login.data.token);

    const GRP_G5_ID = deterministicUuid(3, 6);

    // Non-N1 roles cannot create seances (403)
    for (const forbiddenToken of [a1G1Token, a2Token, a3Token, n2Token, n3Token]) {
      const denied = await api('/api/seances', {
        method: 'POST',
        token: forbiddenToken,
        body: JSON.stringify({
          emploi_du_temps_id: EDT_SEC_B_ID,
          module_id: MOD_ALGO3_ID,
          groupe_id: GRP_G3_ID,
          enseignant_id: PROF_ALGO_ID,
          salle_code: 'SALLE-I03',
          type: 'TD',
          jour_semaine: 'JEUDI',
          creneau_horaire: '11:00-12:30',
        }),
      });
      assert.equal(denied.status, 403);
    }

    // N1 creates CM, TD, and TP seances with all required E-01 fields
    const cmRes = await api('/api/seances', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({
        emploi_du_temps_id: EDT_SEC_B_ID,
        module_id: MOD_ALGO3_ID,
        enseignant_id: PROF_ALGO_ID,
        salle_code: 'AMPHI-A',
        type: 'CM',
        jour_semaine: 'JEUDI',
        creneau_horaire: '14:30-16:00',
      }),
    });
    assert.equal(cmRes.status, 201);
    const cmSeance = cmRes.data.seance as Record<string, unknown>;
    assert.equal(cmSeance.module_id, MOD_ALGO3_ID);
    assert.equal(cmSeance.type, 'CM');
    assert.equal(cmSeance.groupe_id, null);
    assert.equal(cmSeance.enseignant_id, PROF_ALGO_ID);
    assert.equal(cmSeance.salle_code, 'AMPHI-A');
    assert.equal(cmSeance.jour_semaine, 'JEUDI');
    assert.equal(cmSeance.creneau_horaire, '14:30-16:00');

    const tdRes = await api('/api/seances', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({
        emploi_du_temps_id: EDT_SEC_B_ID,
        module_id: MOD_ALGO3_ID,
        groupe_id: GRP_G3_ID,
        enseignant_id: PROF_ALGO_ID,
        salle_code: 'SALLE-I03',
        type: 'TD',
        jour_semaine: 'JEUDI',
        creneau_horaire: '11:00-12:30',
      }),
    });
    assert.equal(tdRes.status, 201);
    const tdSeance = tdRes.data.seance as Record<string, unknown>;
    assert.equal(tdSeance.type, 'TD');
    assert.equal(tdSeance.groupe_id, GRP_G3_ID);

    const tpRes = await api('/api/seances', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({
        emploi_du_temps_id: EDT_SEC_B_ID,
        module_id: MOD_ALGO3_ID,
        groupe_id: GRP_G5_ID,
        enseignant_id: PROF_GL_ID,
        salle_code: 'SALLE-TP1',
        type: 'TP',
        jour_semaine: 'JEUDI',
        creneau_horaire: '13:00-14:30',
      }),
    });
    assert.equal(tpRes.status, 201);
    const tpSeance = tpRes.data.seance as Record<string, unknown>;
    assert.equal(tpSeance.type, 'TP');
    assert.equal(tpSeance.groupe_id, GRP_G5_ID);

    const createdIds = [String(cmSeance.id), String(tdSeance.id), String(tpSeance.id)];

    // While BROUILLON: N1, N2, N3 see them immediately; A2 and students do NOT
    for (const staffTok of [n1Token, n2Token, n3Token]) {
      const list = await api('/api/seances', { token: staffTok });
      const ids = new Set((list.data.seances as Array<{ id: string }>).map((s) => s.id));
      for (const cid of createdIds) assert.ok(ids.has(cid));
    }

    const a2Draft = await api('/api/seances', { token: a2Token });
    const a2DraftIds = new Set((a2Draft.data.seances as Array<{ id: string }>).map((s) => s.id));
    for (const cid of createdIds) assert.ok(!a2DraftIds.has(cid));

    const g3Draft = await api('/api/seances', { token: g3Token });
    assert.equal((g3Draft.data.seances as unknown[]).length, 0);

    // Publish Section B EDT
    const pub = await api(`/api/edt/${EDT_SEC_B_ID}/publish`, {
      method: 'PATCH',
      token: n1Token,
    });
    assert.equal(pub.status, 200);

    // A2 sees sessions across BOTH EDT_SEC_A_ID and EDT_SEC_B_ID without edt_id filter
    const a2Pub = await api('/api/seances', { token: a2Token });
    const a2Seances = a2Pub.data.seances as Array<{ id: string; emploi_du_temps_id: string }>;
    const a2Ids = new Set(a2Seances.map((s) => s.id));
    assert.ok(a2Ids.has(String(cmSeance.id)));
    assert.ok(a2Ids.has(String(tdSeance.id)));
    assert.ok(!a2Ids.has(String(tpSeance.id))); // assigned to PROF_GL_ID, not A2
    assert.ok(a2Seances.some((s) => s.emploi_du_temps_id === EDT_SEC_A_ID));
    assert.ok(a2Seances.some((s) => s.emploi_du_temps_id === EDT_SEC_B_ID));

    // A2 GET /api/edt excludes 0-seance EDTs (EDT_MATH_ID)
    const a2Edts = await api('/api/edt', { token: a2Token });
    const a2EdtList = a2Edts.data.emplois_du_temps as Array<{ id: string; seances_count: number }>;
    assert.ok(a2EdtList.every((e) => e.seances_count > 0));
    assert.ok(!a2EdtList.some((e) => e.id === EDT_MATH_ID));

    // A2 GET /api/edt/all/export.ics includes newly created CM & TD seances
    const icsRes = await api('/api/edt/all/export.ics', { token: a2Token });
    assert.equal(icsRes.status, 200);
    assert.ok(icsRes.raw.includes('BEGIN:VCALENDAR'));
    assert.ok(icsRes.raw.includes(`${cmSeance.id}@ittar.ubma.dz`));
    assert.ok(icsRes.raw.includes(`${tdSeance.id}@ittar.ubma.dz`));

    // G3 student sees Section B CM + own G3 TD, NOT G5 TP; A1_G1 sees none of Section B
    const g3Pub = await api('/api/seances', { token: g3Token });
    const g3Ids = new Set((g3Pub.data.seances as Array<{ id: string }>).map((s) => s.id));
    assert.ok(g3Ids.has(String(cmSeance.id)));
    assert.ok(g3Ids.has(String(tdSeance.id)));
    assert.ok(!g3Ids.has(String(tpSeance.id)));

    const a1G1Pub = await api('/api/seances', { token: a1G1Token });
    const a1G1Ids = new Set((a1G1Pub.data.seances as Array<{ id: string }>).map((s) => s.id));
    for (const cid of createdIds) assert.ok(!a1G1Ids.has(cid));
  });

  it('verifies E-02 conflict detection: blocks SALLE, ENSEIGNANT, GROUPE, and simultaneous multi-resource conflicts on POST and PATCH with exact resource details', async () => {
    const n1Token = await loginPreset('N1');
    const GRP_G5_ID = deterministicUuid(3, 6);

    // Anchor session on JEUDI 14:30-16:00 in SEC-B (N07, PROF_ALGO, SALLE-I01)
    const anchorRes = await api('/api/seances', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({
        emploi_du_temps_id: EDT_SEC_B_ID,
        module_id: MOD_ALGO3_ID,
        groupe_id: GRP_G3_ID,
        enseignant_id: PROF_ALGO_ID,
        salle_code: 'SALLE-I01',
        type: 'TD',
        jour_semaine: 'JEUDI',
        creneau_horaire: '14:30-16:00',
      }),
    });
    assert.equal(anchorRes.status, 201);

    // 1. Isolated SALLE conflict -> 409 SALLE / ROOM_BUSY
    const roomConflict = await api('/api/seances', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({
        emploi_du_temps_id: EDT_SEC_B_ID,
        module_id: MOD_ALGO3_ID,
        groupe_id: GRP_G5_ID,
        enseignant_id: PROF_GL_ID,
        salle_code: 'SALLE-I01',
        type: 'TD',
        jour_semaine: 'JEUDI',
        creneau_horaire: '14:30-16:00',
      }),
    });
    assert.equal(roomConflict.status, 409);
    assert.equal(roomConflict.data.resource, 'SALLE');
    assert.equal(roomConflict.data.reasonCode, 'ROOM_BUSY');
    assert.ok(String(roomConflict.data.message).includes('SALLE-I01'));

    // 2. Isolated ENSEIGNANT conflict -> 409 ENSEIGNANT / TEACHER_BUSY
    const teacherConflict = await api('/api/seances', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({
        emploi_du_temps_id: EDT_SEC_B_ID,
        module_id: MOD_ALGO3_ID,
        groupe_id: GRP_G5_ID,
        enseignant_id: PROF_ALGO_ID,
        salle_code: 'SALLE-I03',
        type: 'TD',
        jour_semaine: 'JEUDI',
        creneau_horaire: '14:30-16:00',
      }),
    });
    assert.equal(teacherConflict.status, 409);
    assert.equal(teacherConflict.data.resource, 'ENSEIGNANT');
    assert.equal(teacherConflict.data.reasonCode, 'TEACHER_BUSY');
    assert.ok(String(teacherConflict.data.message).includes('Kamel Bouzid'));

    // 3. Isolated GROUPE conflict -> 409 GROUPE / GROUP_BUSY
    const groupConflict = await api('/api/seances', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({
        emploi_du_temps_id: EDT_SEC_B_ID,
        module_id: MOD_ALGO3_ID,
        groupe_id: GRP_G3_ID,
        enseignant_id: PROF_GL_ID,
        salle_code: 'SALLE-I03',
        type: 'TD',
        jour_semaine: 'JEUDI',
        creneau_horaire: '14:30-16:00',
      }),
    });
    assert.equal(groupConflict.status, 409);
    assert.equal(groupConflict.data.resource, 'GROUPE');
    assert.equal(groupConflict.data.reasonCode, 'GROUP_BUSY');
    assert.ok(String(groupConflict.data.message).includes('N07'));

    // 4. Simultaneous triple conflict (SALLE + ENSEIGNANT + GROUPE)
    const tripleConflict = await api('/api/seances', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({
        emploi_du_temps_id: EDT_SEC_B_ID,
        module_id: MOD_ALGO3_ID,
        groupe_id: GRP_G3_ID,
        enseignant_id: PROF_ALGO_ID,
        salle_code: 'SALLE-I01',
        type: 'TD',
        jour_semaine: 'JEUDI',
        creneau_horaire: '14:30-16:00',
      }),
    });
    assert.equal(tripleConflict.status, 409);
    const tripleResources = new Set(
      (tripleConflict.data.conflicts as Array<{ resource: string }>).map((c) => c.resource)
    );
    assert.ok(tripleResources.has('SALLE'));
    assert.ok(tripleResources.has('ENSEIGNANT'));
    assert.ok(tripleResources.has('GROUPE'));

    // 5. Correcting the conflicting fields allows creation (201)
    const correctedRes = await api('/api/seances', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({
        emploi_du_temps_id: EDT_SEC_B_ID,
        module_id: MOD_ALGO3_ID,
        groupe_id: GRP_G5_ID,
        enseignant_id: PROF_GL_ID,
        salle_code: 'SALLE-I03',
        type: 'TD',
        jour_semaine: 'JEUDI',
        creneau_horaire: '14:30-16:00',
      }),
    });
    assert.equal(correctedRes.status, 201);
    const secondId = String((correctedRes.data.seance as { id: string }).id);

    // 6. PATCH into conflicting room / teacher / group is blocked (409) with exact resource + reasonCode
    const patchRoom = await api(`/api/seances/${secondId}`, {
      method: 'PATCH',
      token: n1Token,
      body: JSON.stringify({ salle_code: 'SALLE-I01' }),
    });
    assert.equal(patchRoom.status, 409);
    assert.equal(patchRoom.data.resource, 'SALLE');
    assert.equal(patchRoom.data.reasonCode, 'ROOM_BUSY');

    const patchTeacher = await api(`/api/seances/${secondId}`, {
      method: 'PATCH',
      token: n1Token,
      body: JSON.stringify({ enseignant_id: PROF_ALGO_ID }),
    });
    assert.equal(patchTeacher.status, 409);
    assert.equal(patchTeacher.data.resource, 'ENSEIGNANT');
    assert.equal(patchTeacher.data.reasonCode, 'TEACHER_BUSY');

    const patchGroup = await api(`/api/seances/${secondId}`, {
      method: 'PATCH',
      token: n1Token,
      body: JSON.stringify({ groupe_id: GRP_G3_ID }),
    });
    assert.equal(patchGroup.status, 409);
    assert.equal(patchGroup.data.resource, 'GROUPE');
    assert.equal(patchGroup.data.reasonCode, 'GROUP_BUSY');
  });

  it('verifies E-03, E-06, E-07 (.ics VTIMEZONE + one-off rattrapage), and E-08 (W4 replacement + notifications)', async () => {
    const n1Token = await loginPreset('N1');
    const a2Token = await loginPreset('A2');
    const a1Token = await loginPreset('A1_G1');
    const GRP_G5_ID = deterministicUuid(3, 6);

    // E-03: Booking a maintenance room returns 409 with SALLE / MAINTENANCE / code
    const maintRes = await api('/api/seances', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({
        emploi_du_temps_id: EDT_SEC_B_ID,
        module_id: MOD_ALGO3_ID,
        groupe_id: GRP_G3_ID,
        enseignant_id: PROF_GL_ID,
        salle_code: 'SALLE-M01',
        type: 'TD',
        jour_semaine: 'JEUDI',
        creneau_horaire: '14:30-16:00',
      }),
    });
    assert.equal(maintRes.status, 409);
    assert.equal(maintRes.data.resource, 'SALLE');
    assert.equal(maintRes.data.reasonCode, 'MAINTENANCE');
    assert.equal(maintRes.data.code, 'SALLE-M01');

    // E-06: Published EDT (EDT_SEC_A_ID) blocks POST, PATCH, DELETE, and swap with 409 EDT_LOCKED
    const lockedPost = await api('/api/seances', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({
        emploi_du_temps_id: EDT_SEC_A_ID,
        module_id: MOD_ALGO3_ID,
        groupe_id: GRP_G1_ID,
        enseignant_id: PROF_ALGO_ID,
        salle_code: 'SALLE-I03',
        type: 'TD',
        jour_semaine: 'JEUDI',
        creneau_horaire: '14:30-16:00',
      }),
    });
    assert.equal(lockedPost.status, 409);
    assert.equal(lockedPost.data.reasonCode, 'EDT_LOCKED');

    const lockedPatch = await api(`/api/seances/${deterministicUuid(12, 2)}`, {
      method: 'PATCH',
      token: n1Token,
      body: JSON.stringify({ salle_code: 'SALLE-I03' }),
    });
    assert.equal(lockedPatch.status, 409);
    assert.equal(lockedPatch.data.reasonCode, 'EDT_LOCKED');

    const lockedDelete = await api(`/api/seances/${deterministicUuid(12, 2)}`, {
      method: 'DELETE',
      token: n1Token,
    });
    assert.equal(lockedDelete.status, 409);
    assert.equal(lockedDelete.data.reasonCode, 'EDT_LOCKED');

    const lockedSwap = await api('/api/seances/swap', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({
        seance_a_id: deterministicUuid(12, 1),
        seance_b_id: deterministicUuid(12, 2),
      }),
    });
    assert.equal(lockedSwap.status, 409);
    assert.equal(lockedSwap.data.reasonCode, 'EDT_LOCKED');

    const tlRes = await api(`/api/edt/${EDT_SEC_A_ID}/timeline`, { token: n1Token });
    assert.equal(tlRes.status, 200);
    const tlSteps = tlRes.data.steps as Array<{ step: string; status: string; date: string | null }>;
    assert.equal(tlSteps.length, 4);
    assert.ok(tlSteps.every((s) => s.status === 'completed' && Boolean(s.date)));

    // E-07: Approved one-off RATTRAPAGE has explicit date & NO RRULE, while weekly sessions have RRULE + VTIMEZONE
    const ratReq = await api('/api/rattrapages', {
      method: 'POST',
      token: a2Token,
      body: JSON.stringify({
        seance_origine_id: deterministicUuid(12, 1),
        type_demande: 'RATTRAPAGE',
        motif_absence: 'Séminaire scientifique',
        jour_semaine: 'JEUDI',
        creneau_horaire: '14:30-16:00',
        salle_code: 'AMPHI-A',
        date_proposee: '2026-12-10',
      }),
    });
    assert.equal(ratReq.status, 201);
    const ratId = String((ratReq.data.demande as { id: string }).id);

    const ratApprove = await api(`/api/rattrapages/${ratId}/decision`, {
      method: 'PATCH',
      token: n1Token,
      body: JSON.stringify({ statut: 'APPROUVEE' }),
    });
    assert.equal(ratApprove.status, 200);
    const ratSeanceId = String((ratApprove.data.seance as { id: string }).id);

    const icsRes = await api(`/api/edt/${EDT_SEC_A_ID}/export.ics`, { token: n1Token });
    assert.equal(icsRes.status, 200);
    assert.ok(icsRes.raw.includes('BEGIN:VTIMEZONE'));
    assert.ok(icsRes.raw.includes('TZID:Africa/Algiers'));
    assert.ok(icsRes.raw.includes('END:VTIMEZONE'));
    assert.ok(icsRes.raw.includes('RRULE:FREQ=WEEKLY'));

    const ratEventBlock = icsRes.raw
      .split('BEGIN:VEVENT')
      .find((blk) => blk.includes(`${ratSeanceId}@ittar.ubma.dz`));
    assert.ok(ratEventBlock, 'One-off rattrapage VEVENT must be present in .ics');
    assert.ok(ratEventBlock.includes('DTSTART;TZID=Africa/Algiers:20261210T143000'));
    assert.ok(!ratEventBlock.includes('RRULE:FREQ=WEEKLY'));

    // E-08: W4 REMPLACEMENT workflow (conflict check on approval + substitute/student notifications)
    const rempReq = await api('/api/rattrapages', {
      method: 'POST',
      token: a2Token,
      body: JSON.stringify({
        seance_origine_id: deterministicUuid(12, 2),
        type_demande: 'REMPLACEMENT',
        motif_absence: 'Congé maladie',
        remplacant_id: PROF_GL_ID,
      }),
    });
    assert.equal(rempReq.status, 201);
    const rempId = String((rempReq.data.demande as { id: string }).id);

    // Create a draft session making PROF_GL_ID busy on LUNDI 08:00-09:30 -> approval must return 409
    const blockerRes = await api('/api/seances', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({
        emploi_du_temps_id: EDT_SEC_B_ID,
        module_id: MOD_ALGO3_ID,
        groupe_id: GRP_G5_ID,
        enseignant_id: PROF_GL_ID,
        salle_code: 'SALLE-I03',
        type: 'TD',
        jour_semaine: 'LUNDI',
        creneau_horaire: '08:00-09:30',
      }),
    });
    assert.equal(blockerRes.status, 201);
    const blockerId = String((blockerRes.data.seance as { id: string }).id);

    const rempBlocked = await api(`/api/rattrapages/${rempId}/decision`, {
      method: 'PATCH',
      token: n1Token,
      body: JSON.stringify({ statut: 'APPROUVEE' }),
    });
    assert.equal(rempBlocked.status, 409);
    assert.equal(rempBlocked.data.resource, 'ENSEIGNANT');
    assert.equal(rempBlocked.data.reasonCode, 'TEACHER_BUSY');

    // Cancel the conflicting draft session, then approve replacement -> 200
    const cancelBlocker = await api(`/api/seances/${blockerId}`, {
      method: 'DELETE',
      token: n1Token,
    });
    assert.equal(cancelBlocker.status, 200);

    const rempApprove = await api(`/api/rattrapages/${rempId}/decision`, {
      method: 'PATCH',
      token: n1Token,
      body: JSON.stringify({ statut: 'APPROUVEE', commentaire_decision: 'Validé par N1' }),
    });
    assert.equal(rempApprove.status, 200);

    // Orig seance teacher updated to PROF_GL_ID
    const updatedOrig = store.seances.find((s) => s.id === deterministicUuid(12, 2));
    assert.equal(updatedOrig?.enseignant_id, PROF_GL_ID);

    // Notifications created for absent teacher (PROF_ALGO), substitute (PROF_GL), and G1 student
    const glLogin = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'prof.gl@ubma.dz', password: 'Ittar2026!' }),
    });
    assert.equal(glLogin.status, 200);
    const glNotifs = await api('/api/notifications', { token: String(glLogin.data.token) });
    assert.ok(
      (glNotifs.data.notifications as Array<{ titre: string }>).some((n) =>
        n.titre.includes('Affectation de remplacement')
      )
    );

    const a1Notifs = await api('/api/notifications', { token: a1Token });
    assert.ok(
      (a1Notifs.data.notifications as Array<{ titre: string }>).some((n) =>
        n.titre.includes("Remplacement d'enseignant")
      )
    );
  });

  it('prevents duplicate section+semester EDTs, allows deleting drafts, and supports revising + publishing updates with targeted notifications', async () => {
    const n1Token = await loginPreset('N1');
    const a1G1Token = await loginPreset('A1_G1');
    const a1G2Token = await loginPreset('A1_G2');
    const profAlgoToken = await loginPreset('A2');

    const SEC_A_ID = deterministicUuid(20, 1);
    const SEC_B_ID = deterministicUuid(20, 2);

    // 1. Creating a new EDT for Section A S5 (already PUBLIE) or Section B S5 (already BROUILLON) -> 409
    const dupSecA = await api('/api/edt', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({
        code: 'EDT-DUP-SECA-S5',
        semestre: 'S5',
        section_id: SEC_A_ID,
      }),
    });
    assert.equal(dupSecA.status, 409);
    assert.equal(dupSecA.data.reasonCode, 'EDT_ALREADY_EXISTS');

    const dupSecB = await api('/api/edt', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({
        code: 'EDT-DUP-SECB-S5',
        semestre: 'S5',
        section_id: SEC_B_ID,
      }),
    });
    assert.equal(dupSecB.status, 409);
    assert.equal(dupSecB.data.reasonCode, 'EDT_ALREADY_EXISTS');

    // Creating S6 for Section B succeeds (different semester), and N1 can delete this draft!
    const createS6 = await api('/api/edt', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({
        code: 'EDT-INFO-SECB-S6',
        semestre: 'S6',
        periode: 'PRINTEMPS',
        section_id: SEC_B_ID,
      }),
    });
    assert.equal(createS6.status, 201);
    const s6DraftId = String((createS6.data.edt as { id: string }).id);

    // Cannot delete a PUBLIE EDT (409)
    const delPub = await api(`/api/edt/${EDT_SEC_A_ID}`, {
      method: 'DELETE',
      token: n1Token,
    });
    assert.equal(delPub.status, 409);

    // Can delete a BROUILLON EDT (200), after which S6 can be created again
    const delDraft = await api(`/api/edt/${s6DraftId}`, {
      method: 'DELETE',
      token: n1Token,
    });
    assert.equal(delDraft.status, 200);
    assert.equal(delDraft.data.deleted, true);

    // 2. Revise published EDT_SEC_A_ID into a BROUILLON draft (must clone ALL active seances, never empty)
    const publishedSeancesRes = await api(`/api/seances?edt_id=${EDT_SEC_A_ID}`, { token: n1Token });
    const publishedActiveCount = (publishedSeancesRes.data.seances as Array<{ statut: string }>).filter(
      (s) => s.statut !== 'ANNULEE'
    ).length;
    assert.ok(publishedActiveCount > 0);

    const reviseRes = await api(`/api/edt/${EDT_SEC_A_ID}/revise`, {
      method: 'POST',
      token: n1Token,
    });
    assert.equal(reviseRes.status, 201);
    const draftEdt = reviseRes.data.edt as { id: string; statut: string; replaces_edt_id: string };
    assert.equal(draftEdt.statut, 'BROUILLON');
    assert.equal(draftEdt.replaces_edt_id, EDT_SEC_A_ID);
    assert.equal(Number(reviseRes.data.clonedSeancesCount), publishedActiveCount);

    // Calling /revise again returns the existing draft instead of duplicating
    const reviseAgain = await api(`/api/edt/${EDT_SEC_A_ID}/revise`, {
      method: 'POST',
      token: n1Token,
    });
    assert.equal(reviseAgain.status, 200);
    assert.equal(reviseAgain.data.alreadyExisted, true);
    assert.equal((reviseAgain.data.edt as { id: string }).id, draftEdt.id);

    // Find a TD seance in the revision draft for GRP_G1_ID (PROF_ALGO_ID) and move its slot
    const draftSeancesRes = await api(`/api/seances?edt_id=${draftEdt.id}`, { token: n1Token });
    assert.equal(draftSeancesRes.status, 200);
    const draftSeances = draftSeancesRes.data.seances as Array<{
      id: string;
      groupe_id: string | null;
      enseignant_id: string;
      type: string;
      jour_semaine: string;
      creneau_horaire: string;
    }>;

    // Pick G1 TD taught by PROF_ALGO_ID (cloned from seance 2 or 16)
    const targetG1Seance = draftSeances.find(
      (s) => s.groupe_id === GRP_G1_ID && s.enseignant_id === PROF_ALGO_ID && s.type === 'TD'
    );
    assert.ok(targetG1Seance, 'Expected cloned G1 TD seance for PROF_ALGO_ID');

    // Move only that G1 TD seance to JEUDI 19:00-20:30 (leaves PROF_BDD_ID and G2 untouched)
    const patchRes = await api(`/api/seances/${targetG1Seance.id}`, {
      method: 'PATCH',
      token: n1Token,
      body: JSON.stringify({
        jour_semaine: 'JEUDI',
        creneau_horaire: '19:00-20:30',
      }),
    });
    assert.equal(patchRes.status, 200);

    // Before publishing the revision, student A1_G1 still sees the original published EDT_SEC_A_ID
    const prePubEdts = await api('/api/edt', { token: a1G1Token });
    assert.equal((prePubEdts.data.emplois_du_temps as Array<{ id: string }>).length, 1);
    assert.equal((prePubEdts.data.emplois_du_temps as Array<{ id: string }>)[0].id, EDT_SEC_A_ID);

    // Count notifications before publish
    const bddLogin = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'prof.bdd@ubma.dz', password: 'Ittar2026!' }),
    });
    assert.equal(bddLogin.status, 200);
    const profBddToken = String(bddLogin.data.token);

    const beforeAlgoCount = ((await api('/api/notifications', { token: profAlgoToken })).data
      .notifications as unknown[]).length;
    const beforeBddCount = ((await api('/api/notifications', { token: profBddToken })).data
      .notifications as unknown[]).length;
    const beforeG1Count = ((await api('/api/notifications', { token: a1G1Token })).data
      .notifications as unknown[]).length;
    const beforeG2Count = ((await api('/api/notifications', { token: a1G2Token })).data
      .notifications as unknown[]).length;

    // 3. Publish the update!
    const pubUpdate = await api(`/api/edt/${draftEdt.id}/publish`, {
      method: 'PATCH',
      token: n1Token,
    });
    assert.equal(pubUpdate.status, 200);
    assert.equal(pubUpdate.data.isUpdate, true);
    assert.equal(pubUpdate.data.archivedEdtId, EDT_SEC_A_ID);
    assert.equal(pubUpdate.data.notifiedTeachersCount, 1);

    // Old EDT is ARCHIVE, new EDT is PUBLIE
    const oldEdt = store.emplois_du_temps.find((e) => e.id === EDT_SEC_A_ID);
    assert.equal(oldEdt?.statut, 'ARCHIVE');
    const newEdt = store.emplois_du_temps.find((e) => e.id === draftEdt.id);
    assert.equal(newEdt?.statut, 'PUBLIE');

    // Students now see ONLY the new published EDT (not the archived one)
    const postPubEdts = await api('/api/edt', { token: a1G1Token });
    assert.equal((postPubEdts.data.emplois_du_temps as Array<{ id: string }>).length, 1);
    assert.equal((postPubEdts.data.emplois_du_temps as Array<{ id: string }>)[0].id, draftEdt.id);

    // Targeted notifications check:
    // - PROF_ALGO (whose seance moved) WAS notified
    const afterAlgoNotifs = (await api('/api/notifications', { token: profAlgoToken })).data
      .notifications as Array<{ type?: string }>;
    assert.equal(afterAlgoNotifs.length, beforeAlgoCount + 1);
    assert.ok(afterAlgoNotifs.some((n) => n.type === 'EDT_MIS_A_JOUR'));

    // - PROF_BDD (whose seances were untouched) was NOT notified
    const afterBddNotifs = (await api('/api/notifications', { token: profBddToken })).data
      .notifications as unknown[];
    assert.equal(afterBddNotifs.length, beforeBddCount);

    // - A1_G1 student (whose TD moved) WAS notified
    const afterG1Notifs = (await api('/api/notifications', { token: a1G1Token })).data
      .notifications as Array<{ type?: string }>;
    assert.equal(afterG1Notifs.length, beforeG1Count + 1);
    assert.ok(afterG1Notifs.some((n) => n.type === 'EDT_MIS_A_JOUR'));

    // - A1_G2 student (unaffected group) was NOT notified
    const afterG2Notifs = (await api('/api/notifications', { token: a1G2Token })).data
      .notifications as unknown[];
    assert.equal(afterG2Notifs.length, beforeG2Count);
  });
});
