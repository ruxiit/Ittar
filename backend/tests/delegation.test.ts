import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import app from '../src/app.js';
import store, { DEMO_PRESETS, resetStore } from '../src/data/store.js';

let server: Server;
let baseUrl = '';

before(async () => {
  process.env.ITTAR_TEST_MODE = '1';
  resetStore();
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
  });
});

async function api(
  path: string,
  options: { method?: string; token?: string; body?: string } = {}
) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body,
  });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = JSON.parse(text) as Record<string, unknown>;
  } catch {
    data = { raw: text };
  }
  return { status: res.status, data };
}

async function loginPreset(preset: keyof typeof DEMO_PRESETS): Promise<{
  token: string;
  user: Record<string, unknown>;
}> {
  const res = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: DEMO_PRESETS[preset], password: 'Ittar2026!' }),
  });
  assert.equal(res.status, 200, `Login failed for ${preset}: ${JSON.stringify(res.data)}`);
  return {
    token: String(res.data.token),
    user: (res.data.user ?? {}) as Record<string, unknown>,
  };
}

describe('N2 -> R2 Delegation, Traceability & N2/N3-Only Admin Audit Log', () => {
  it('R2 starts with 0 permissions and is denied on N2/admin routes', async () => {
    resetStore();
    const { token: r2Token, user: r2User } = await loginPreset('R2');
    assert.equal(r2User.role, 'R2_ADJOINT');
    assert.deepEqual(r2User.delegated_permissions, []);

    const meRes = await api('/api/delegations/me', { token: r2Token });
    assert.equal(meRes.status, 200);
    assert.deepEqual(meRes.data.delegatedPermissions, []);

    // All N2-owned & protected endpoints must deny R2 initially
    const [exRes, roomRes, examRes, dashRes, edtRes, wishesRes, auditRes, delegMgmtRes] =
      await Promise.all([
        api('/api/exclusions', { token: r2Token }),
        api('/api/governance/room-allocations', {
          method: 'PUT',
          token: r2Token,
          body: JSON.stringify({
            departement_id: store.departements[0].id,
            salle_codes: ['AMPHI-A'],
          }),
        }),
        api('/api/schedules/context', { token: r2Token }),
        api('/api/dashboards/overview', { token: r2Token }),
        api(`/api/edt/${store.emplois_du_temps[0].id}/unlock`, {
          method: 'PATCH',
          token: r2Token,
          body: JSON.stringify({ motif: 'Test sans délégation' }),
        }),
        api('/api/wishes', { token: r2Token }),
        api('/api/audit', { token: r2Token }),
        api('/api/delegations', { token: r2Token }),
      ]);

    assert.equal(exRes.status, 403);
    assert.equal(roomRes.status, 403);
    assert.equal(examRes.status, 403);
    assert.equal(dashRes.status, 403);
    assert.equal(edtRes.status, 403);
    assert.equal(wishesRes.status, 403);
    assert.equal(auditRes.status, 403);
    assert.equal(delegMgmtRes.status, 403);
  });

  it('Only N2 can manage delegations and cannot delegate unheld permissions or Admin Audit Log', async () => {
    resetStore();
    const [{ token: n1Token }, { token: n2Token }, { token: n3Token }, { token: r2Token }] =
      await Promise.all([
        loginPreset('N1'),
        loginPreset('N2'),
        loginPreset('N3'),
        loginPreset('R2'),
      ]);

    // N1, N3, R2 cannot read or update delegations
    assert.equal((await api('/api/delegations', { token: n1Token })).status, 403);
    assert.equal((await api('/api/delegations', { token: n3Token })).status, 403);
    assert.equal((await api('/api/delegations', { token: r2Token })).status, 403);
    assert.equal(
      (
        await api('/api/delegations/r2', {
          method: 'PUT',
          token: n1Token,
          body: JSON.stringify({ permissions: ['CONFIRM_EXCLUSIONS'] }),
        })
      ).status,
      403
    );

    // N2 reads catalog
    const catRes = await api('/api/delegations', { token: n2Token });
    assert.equal(catRes.status, 200);
    const catalog = catRes.data.catalog as Array<{
      key: string;
      heldByN2: boolean;
      delegableByN2: boolean;
    }>;
    assert.ok(catalog.some((c) => c.key === 'CONFIRM_EXCLUSIONS' && c.heldByN2 && c.delegableByN2));
    assert.ok(catalog.some((c) => c.key === 'EDIT_UNIVERSITY_CALENDAR' && !c.heldByN2));
    assert.ok(catalog.some((c) => c.key === 'MANAGE_DEPT_TIMETABLE' && !c.heldByN2));
    assert.ok(catalog.some((c) => c.key === 'READ_ADMIN_AUDIT_LOG' && !c.delegableByN2));

    // Condition check: N2 cannot delegate N3 calendar permission (not held by N2)
    const badCal = await api('/api/delegations/r2', {
      method: 'PUT',
      token: n2Token,
      body: JSON.stringify({ permissions: ['EDIT_UNIVERSITY_CALENDAR'] }),
    });
    assert.equal(badCal.status, 403);

    // Condition check: N2 cannot delegate N1 timetable permission (not held by N2)
    const badN1 = await api('/api/delegations/r2', {
      method: 'PUT',
      token: n2Token,
      body: JSON.stringify({ permissions: ['MANAGE_DEPT_TIMETABLE'] }),
    });
    assert.equal(badN1.status, 403);

    // Admin Audit Log cannot be delegated to R2
    const badAudit = await api('/api/delegations/r2', {
      method: 'PUT',
      token: n2Token,
      body: JSON.stringify({ permissions: ['READ_ADMIN_AUDIT_LOG'] }),
    });
    assert.equal(badAudit.status, 403);
  });

  it('Enforces partial delegation to R2 and records exact actor + delegation traceability in N2/N3 admin audit log', async () => {
    resetStore();
    const [{ token: n1Token }, { token: n2Token }, { token: n3Token }, { token: r2Token }] =
      await Promise.all([
        loginPreset('N1'),
        loginPreset('N2'),
        loginPreset('N3'),
        loginPreset('R2'),
      ]);

    // N2 delegates ONLY ALLOCATE_ROOMS & CONFIRM_EXCLUSIONS to R2
    const grantRes = await api('/api/delegations/r2', {
      method: 'PUT',
      token: n2Token,
      body: JSON.stringify({
        permissions: ['ALLOCATE_ROOMS', 'CONFIRM_EXCLUSIONS'],
        motif: 'Intérim commission salles et exclusions S5',
      }),
    });
    assert.equal(grantRes.status, 200);
    assert.deepEqual(grantRes.data.delegatedPermissions, [
      'ALLOCATE_ROOMS',
      'CONFIRM_EXCLUSIONS',
    ]);

    // R2 now sees its active permissions via /delegations/me
    const meAfter = await api('/api/delegations/me', { token: r2Token });
    assert.equal(meAfter.status, 200);
    assert.deepEqual(meAfter.data.delegatedPermissions, [
      'ALLOCATE_ROOMS',
      'CONFIRM_EXCLUSIONS',
    ]);

    // R2 succeeds on ALLOCATE_ROOMS...
    const deptId = store.departements[0].id;
    const allocRes = await api('/api/governance/room-allocations', {
      method: 'PUT',
      token: r2Token,
      body: JSON.stringify({
        departement_id: deptId,
        salle_codes: ['AMPHI-A', 'SALLE-04'],
        motif: 'Allocation par adjoint R2',
      }),
    });
    assert.equal(allocRes.status, 200);

    // ...and stays blocked on un-delegated permissions (UNLOCK_TIMETABLE, MANAGE_EXAM_SCHEDULES)
    const unlockBlocked = await api(`/api/edt/${store.emplois_du_temps[0].id}/unlock`, {
      method: 'PATCH',
      token: r2Token,
      body: JSON.stringify({ motif: 'Non délégué' }),
    });
    assert.equal(unlockBlocked.status, 403);
    assert.equal((await api('/api/schedules/context', { token: r2Token })).status, 403);

    // Admin Audit Log MUST remain strictly ONLY for N2 and N3 (denied for N1 and delegated R2!)
    assert.equal((await api('/api/audit', { token: n1Token })).status, 403);
    assert.equal((await api('/api/audit', { token: r2Token })).status, 403);

    const n2AuditRes = await api('/api/audit', { token: n2Token });
    const n3AuditRes = await api('/api/audit', { token: n3Token });
    assert.equal(n2AuditRes.status, 200);
    assert.equal(n3AuditRes.status, 200);

    const logs = n3AuditRes.data.logs as Array<{
      action: string;
      acteur_role: string | null;
      acteur_nom: string | null;
      via_delegation?: boolean;
      delegated_from_nom?: string | null;
      delegated_from_role?: string | null;
    }>;

    // Verify delegation grant log exists
    const grantLog = logs.find((l) => l.action === 'UPDATE_R2_DELEGATION');
    assert.ok(grantLog, 'Expected UPDATE_R2_DELEGATION audit entry');
    assert.equal(grantLog.acteur_role, 'N2_DOYEN');

    // Verify traceability of R2's room allocation action (who acted + delegated from N2)
    const allocLog = logs.find(
      (l) => l.action === 'UPDATE_ROOM_ALLOCATIONS' && l.acteur_role === 'R2_ADJOINT'
    );
    assert.ok(allocLog, 'Expected R2 action audit entry with R2_ADJOINT actor role');
    assert.equal(allocLog.via_delegation, true);
    assert.equal(allocLog.delegated_from_role, 'N2_DOYEN');
    assert.ok(allocLog.delegated_from_nom?.includes('Meziane'));
    assert.ok(allocLog.acteur_nom?.includes('Bouzid'));

    // N2 revokes all permissions -> R2 returns to 0 permissions & 403 on room allocations
    const revokeRes = await api('/api/delegations/r2', {
      method: 'PUT',
      token: n2Token,
      body: JSON.stringify({ permissions: [], motif: 'Fin de délégation' }),
    });
    assert.equal(revokeRes.status, 200);
    assert.deepEqual(revokeRes.data.delegatedPermissions, []);

    const allocAfterRevoke = await api('/api/governance/room-allocations', {
      method: 'PUT',
      token: r2Token,
      body: JSON.stringify({
        departement_id: deptId,
        salle_codes: ['AMPHI-A'],
      }),
    });
    assert.equal(allocAfterRevoke.status, 403);
  });
});
