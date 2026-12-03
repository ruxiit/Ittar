import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { supabaseAdmin } from '../../config/supabase.js';
import store, { ROLES, isSupabaseActive, sanitizeUser } from '../data/store.js';
import { authenticateJWT, requireRole } from '../middleware/auth.middleware.js';
import { logAudit } from '../services/audit.service.js';
import type {
  Departement,
  EmploiDuTemps,
  Groupe,
  Module as CourseModule,
  Notification,
  Salle,
  Seance,
  Utilisateur,
} from '../types/domain.js';

const router = Router();

const DAY_OFFSET_MAP: Record<string, number> = {
  DIMANCHE: 0,
  LUNDI: 1,
  MARDI: 2,
  MERCREDI: 3,
  JEUDI: 4,
  VENDREDI: 5,
  SAMEDI: 6,
};

function isEdtLocked(edt: EmploiDuTemps): boolean {
  return edt.est_verrouille === true || edt.statut === 'PUBLIE';
}

function getSeanceEdtId(seance: Seance): string | undefined {
  return seance.emploi_du_temps_id ?? seance.emploi_id;
}

async function fetchEdts(departementId?: string): Promise<EmploiDuTemps[]> {
  if (isSupabaseActive() && supabaseAdmin) {
    try {
      let query = supabaseAdmin
        .from('emplois_du_temps')
        .select('*')
        .order('created_at', { ascending: false });

      if (departementId) {
        query = query.eq('departement_id', departementId);
      }

      const { data, error } = await query;
      if (!error && Array.isArray(data)) {
        return data as EmploiDuTemps[];
      }
    } catch (err) {
      console.warn('[EDT] Supabase fetchEdts fallback to memory:', err);
    }
  }

  return store.emplois_du_temps.filter(
    (edt) => !departementId || edt.departement_id === departementId
  );
}

async function findEdtById(id: string): Promise<EmploiDuTemps | null> {
  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin
        .from('emplois_du_temps')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (!error && data) {
        return data as EmploiDuTemps;
      }
    } catch (err) {
      console.warn('[EDT] Supabase findEdtById fallback to memory:', err);
    }
  }

  return store.emplois_du_temps.find((e) => e.id === id) ?? null;
}

async function fetchDepartements(): Promise<Departement[]> {
  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin.from('departements').select('*');
      if (!error && Array.isArray(data)) {
        return data as Departement[];
      }
    } catch (err) {
      console.warn('[EDT] Supabase fetchDepartements fallback to memory:', err);
    }
  }
  return store.departements;
}

async function fetchSeancesByEdt(edtId?: string): Promise<Seance[]> {
  if (isSupabaseActive() && supabaseAdmin) {
    try {
      let query = supabaseAdmin.from('seances').select('*');
      if (edtId) {
        query = query.eq('emploi_du_temps_id', edtId);
      }
      const { data, error } = await query;
      if (!error && Array.isArray(data)) {
        return data as Seance[];
      }
    } catch (err) {
      console.warn('[EDT] Supabase fetchSeances fallback to memory:', err);
    }
  }

  return store.seances.filter((s) => !edtId || getSeanceEdtId(s) === edtId);
}

async function fetchDepartmentRecipientIds(departementId?: string): Promise<string[]> {
  if (!departementId) return [];

  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const recipientIds = new Set<string>();

      const { data: usersData, error: usersError } = await supabaseAdmin
        .from('utilisateurs')
        .select('id, role')
        .eq('departement_id', departementId)
        .in('role', [ROLES.A1_ETUDIANT, ROLES.A2_ENSEIGNANT]);

      if (!usersError && Array.isArray(usersData)) {
        for (const u of usersData as Array<{ id: string }>) {
          recipientIds.add(u.id);
        }
      }

      const { data: groupsData } = await supabaseAdmin
        .from('groupes')
        .select('id')
        .eq('departement_id', departementId);

      const deptGroupIds = Array.isArray(groupsData)
        ? (groupsData as Array<{ id: string }>).map((g) => g.id)
        : [];

      if (deptGroupIds.length > 0) {
        const { data: inscData } = await supabaseAdmin
          .from('inscriptions_etudiants')
          .select('etudiant_id')
          .in('groupe_id', deptGroupIds);

        if (Array.isArray(inscData)) {
          for (const row of inscData as Array<{ etudiant_id: string }>) {
            recipientIds.add(row.etudiant_id);
          }
        }
      }

      if (recipientIds.size > 0) {
        return Array.from(recipientIds);
      }
    } catch (err) {
      console.warn('[EDT] Supabase fetchDepartmentRecipientIds fallback to memory:', err);
    }
  }

  const recipientIds = new Set<string>();
  const deptGroupIds = new Set(
    store.groupes.filter((g) => g.departement_id === departementId).map((g) => g.id)
  );

  for (const user of store.utilisateurs) {
    if (
      user.departement_id === departementId &&
      (user.role === ROLES.A1_ETUDIANT || user.role === ROLES.A2_ENSEIGNANT)
    ) {
      recipientIds.add(user.id);
    }
  }

  for (const insc of store.etudiant_groupes) {
    if (deptGroupIds.has(insc.groupe_id)) {
      recipientIds.add(insc.etudiant_id);
    }
  }

  return Array.from(recipientIds);
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function formatUtcIcsTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getUTCFullYear()}` +
    `${pad(date.getUTCMonth() + 1)}` +
    `${pad(date.getUTCDate())}T` +
    `${pad(date.getUTCHours())}` +
    `${pad(date.getUTCMinutes())}` +
    `${pad(date.getUTCSeconds())}Z`
  );
}

function resolveSeanceDateStr(seance: Seance): string {
  if (seance.date_seance && /^\d{4}-\d{2}-\d{2}/.test(seance.date_seance)) {
    return seance.date_seance.slice(0, 10).replace(/-/g, '');
  }

  // Anchor to the week of 2026-12-06 (Sunday) when date_seance is not set
  const anchorSunday = new Date(Date.UTC(2026, 11, 6));
  const dayKey = (seance.jour_semaine ?? 'DIMANCHE').trim().toUpperCase();
  const offset = DAY_OFFSET_MAP[dayKey] ?? 0;
  const target = new Date(anchorSunday.getTime() + offset * 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${target.getUTCFullYear()}${pad(target.getUTCMonth() + 1)}${pad(target.getUTCDate())}`;
}

function resolveSeanceTimes(seance: Seance): { start: string; end: string } {
  const slotMatch = seance.creneau_horaire?.match(/(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})/);
  const rawStart = slotMatch?.[1] ?? seance.heure_debut ?? '08:30';
  const rawEnd = slotMatch?.[2] ?? seance.heure_fin ?? '10:00';

  const normalize = (t: string) => {
    const [h = '08', m = '30'] = t.split(':');
    return `${h.padStart(2, '0')}${m.padStart(2, '0')}00`;
  };

  return {
    start: normalize(rawStart),
    end: normalize(rawEnd),
  };
}

/**
 * GET /api/edt
 * Lists emplois_du_temps enriched with department name and active seances count.
 */
router.get('/', authenticateJWT, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const departementId =
      typeof req.query.departement_id === 'string' && req.query.departement_id.trim()
        ? req.query.departement_id.trim()
        : undefined;

    const [edts, depts, seances] = await Promise.all([
      fetchEdts(departementId),
      fetchDepartements(),
      fetchSeancesByEdt(),
    ]);

    const deptMap = new Map(depts.map((d) => [d.id, d]));
    const countMap = new Map<string, number>();

    for (const s of seances) {
      if (s.statut === 'ANNULEE') continue;
      const edtId = getSeanceEdtId(s);
      if (edtId) {
        countMap.set(edtId, (countMap.get(edtId) ?? 0) + 1);
      }
    }

    const enriched = edts.map((edt) => {
      const dept = edt.departement_id ? deptMap.get(edt.departement_id) : undefined;
      return {
        ...edt,
        est_verrouille: isEdtLocked(edt),
        departement_nom: dept?.nom ?? null,
        departement_code: dept?.code ?? null,
        seances_count: countMap.get(edt.id) ?? 0,
      };
    });

    return res.json({
      emplois_du_temps: enriched,
      count: enriched.length,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/edt/meta
 * Returns sanitized reference metadata (departments, groups, modules, teachers, rooms, students).
 */
router.get('/meta', authenticateJWT, async (_req: Request, res: Response, next: NextFunction) => {
  try {
    let depts = store.departements;
    let groupes = store.groupes;
    let modules = store.modules;
    let salles = store.salles;
    let utilisateurs = store.utilisateurs;

    if (isSupabaseActive() && supabaseAdmin) {
      try {
        const [dRes, gRes, mRes, sRes, uRes] = await Promise.all([
          supabaseAdmin.from('departements').select('*'),
          supabaseAdmin.from('groupes').select('*'),
          supabaseAdmin.from('modules').select('*'),
          supabaseAdmin.from('salles').select('*'),
          supabaseAdmin
            .from('utilisateurs')
            .select('id, email, nom_complet, role, matricule, departement_id, faculte_id, actif'),
        ]);
        if (!dRes.error && Array.isArray(dRes.data)) depts = dRes.data as Departement[];
        if (!gRes.error && Array.isArray(gRes.data)) groupes = gRes.data as Groupe[];
        if (!mRes.error && Array.isArray(mRes.data)) modules = mRes.data as CourseModule[];
        if (!sRes.error && Array.isArray(sRes.data)) salles = sRes.data as Salle[];
        if (!uRes.error && Array.isArray(uRes.data)) utilisateurs = uRes.data as Utilisateur[];
      } catch (err) {
        console.warn('[EDT] Supabase /meta fallback to memory:', err);
      }
    }

    const enseignants = utilisateurs
      .filter((u) => u.role === ROLES.A2_ENSEIGNANT)
      .map((u) => sanitizeUser(u));

    const etudiants = utilisateurs
      .filter((u) => u.role === ROLES.A1_ETUDIANT)
      .slice(0, 15)
      .map((u) => sanitizeUser(u));

    const normalizedModules = modules.map((m) => ({
      ...m,
      nom: m.nom ?? m.intitule ?? m.code,
      intitule: m.intitule ?? m.nom ?? m.code,
    }));

    const normalizedSalles = salles.map((s) => ({
      ...s,
      statut_r13: s.statut_r13 ?? s.statut ?? 'DISPONIBLE',
    }));

    return res.json({
      departements: depts,
      groupes,
      modules: normalizedModules,
      enseignants,
      salles: normalizedSalles,
      etudiants,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/edt
 * Creates a new EmploiDuTemps in BROUILLON state (N1_CHEF_DEPT only).
 */
router.post(
  '/',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = (req.body ?? {}) as {
        code?: unknown;
        semestre?: unknown;
        departement_id?: unknown;
        annee_universitaire?: unknown;
      };

      const code = typeof body.code === 'string' ? body.code.trim() : '';
      const semestre = typeof body.semestre === 'string' ? body.semestre.trim() : '';
      const departement_id =
        typeof body.departement_id === 'string' ? body.departement_id.trim() : '';
      const annee_universitaire =
        typeof body.annee_universitaire === 'string' && body.annee_universitaire.trim()
          ? body.annee_universitaire.trim()
          : '2025-2026';

      if (!code || !semestre || !departement_id) {
        return res.status(400).json({
          error: 'Champs requis manquants : code, semestre et departement_id sont obligatoires',
        });
      }

      const now = new Date().toISOString();
      const newId = crypto.randomUUID();
      let created: EmploiDuTemps | null = null;

      if (isSupabaseActive() && supabaseAdmin) {
        try {
          const { data, error } = await supabaseAdmin
            .from('emplois_du_temps')
            .insert({
              id: newId,
              code,
              semestre,
              annee_universitaire,
              departement_id,
              cree_par: req.user?.id ?? null,
              statut: 'BROUILLON',
              date_publication: null,
            })
            .select('*')
            .single();

          if (error) {
            if (error.code === '23505') {
              return res.status(409).json({
                error: `Un emploi du temps avec le code '${code}' existe déjà`,
              });
            }
            console.warn('[EDT] Supabase insert fallback to memory:', error.message);
          } else if (data) {
            created = {
              ...(data as EmploiDuTemps),
              est_verrouille: false,
            };
          }
        } catch (err) {
          console.warn('[EDT] Supabase insert error fallback to memory:', err);
        }
      }

      if (!created) {
        const duplicate = store.emplois_du_temps.some(
          (e) => (e.code ?? '').toLowerCase() === code.toLowerCase()
        );
        if (duplicate) {
          return res.status(409).json({
            error: `Un emploi du temps avec le code '${code}' existe déjà`,
          });
        }

        created = {
          id: newId,
          code,
          semestre,
          annee_universitaire,
          departement_id,
          cree_par: req.user?.id ?? null,
          statut: 'BROUILLON',
          est_verrouille: false,
          date_publication: null,
          created_at: now,
          updated_at: now,
        };
        store.emplois_du_temps.push(created);
      }

      await logAudit({
        entiteType: 'EMPLOI_DU_TEMPS',
        entiteId: created.id,
        action: 'CREATE_EDT',
        acteurId: req.user?.id ?? null,
        details: {
          code: created.code,
          semestre: created.semestre,
          departement_id: created.departement_id,
          annee_universitaire: created.annee_universitaire,
        },
      });

      return res.status(201).json({ edt: created });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * PATCH /api/edt/:id/publish
 * Locks and publishes an EDT, promotes all child BROUILLON seances to PUBLIEE,
 * records AuditLog, and notifies teachers/students of the department.
 */
router.patch(
  '/:id/publish',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const edt = await findEdtById(id);

      if (!edt) {
        return res.status(404).json({
          error: `Emploi du temps '${id}' introuvable`,
        });
      }

      const now = new Date().toISOString();
      let updatedEdt: EmploiDuTemps | null = null;
      let publishedSeancesCount = 0;

      if (isSupabaseActive() && supabaseAdmin) {
        try {
          const { data: edtData, error: edtError } = await supabaseAdmin
            .from('emplois_du_temps')
            .update({
              statut: 'PUBLIE',
              date_publication: now,
            })
            .eq('id', id)
            .select('*')
            .single();

          if (!edtError && edtData) {
            updatedEdt = {
              ...(edtData as EmploiDuTemps),
              est_verrouille: true,
            };

            const { data: seanceData, error: seanceError } = await supabaseAdmin
              .from('seances')
              .update({ statut: 'PUBLIEE' })
              .eq('emploi_du_temps_id', id)
              .eq('statut', 'BROUILLON')
              .neq('statut', 'ANNULEE')
              .select('id');

            if (!seanceError && Array.isArray(seanceData)) {
              publishedSeancesCount = seanceData.length;
            }
          }
        } catch (err) {
          console.warn('[EDT] Supabase publish fallback to memory:', err);
        }
      }

      if (!updatedEdt) {
        const memEdt = store.emplois_du_temps.find((e) => e.id === id);
        if (!memEdt) {
          return res.status(404).json({ error: `Emploi du temps '${id}' introuvable` });
        }

        memEdt.statut = 'PUBLIE';
        memEdt.est_verrouille = true;
        memEdt.date_publication = now;
        memEdt.updated_at = now;
        updatedEdt = memEdt;

        for (const seance of store.seances) {
          if (
            getSeanceEdtId(seance) === id &&
            seance.statut !== 'ANNULEE' &&
            seance.statut === 'BROUILLON'
          ) {
            seance.statut = 'PUBLIEE';
            seance.updated_at = now;
            publishedSeancesCount += 1;
          }
        }
      }

      await logAudit({
        entiteType: 'EMPLOI_DU_TEMPS',
        entiteId: id,
        action: 'PUBLISH_EDT',
        acteurId: req.user?.id ?? null,
        details: {
          code: updatedEdt.code ?? null,
          publishedSeancesCount,
          date_publication: now,
        },
      });

      const recipientIds = await fetchDepartmentRecipientIds(updatedEdt.departement_id);
      if (recipientIds.length > 0) {
        const notificationsToCreate: Notification[] = recipientIds.map((destId) => ({
          id: crypto.randomUUID(),
          destinataire_id: destId,
          titre: 'Emploi du temps publié',
          message: `L'emploi du temps ${updatedEdt?.code ?? id} (${updatedEdt?.semestre ?? ''}) a été publié et verrouillé.`,
          type: 'INFO',
          severite: 'INFO',
          lu: false,
          lue: false,
          lien_action: '/edt',
          metadata: {
            edt_id: id,
            code: updatedEdt?.code ?? null,
            publishedSeancesCount,
          },
          lue_a: null,
          created_at: now,
        }));

        if (isSupabaseActive() && supabaseAdmin) {
          try {
            const dbRows = notificationsToCreate.map((n) => ({
              id: n.id,
              destinataire_id: n.destinataire_id,
              titre: n.titre,
              message: n.message,
              severite: 'INFO',
              lue: false,
              lien_action: n.lien_action,
              metadata: n.metadata ?? {},
              created_at: n.created_at,
            }));
            const { error } = await supabaseAdmin.from('notifications').insert(dbRows);
            if (error) {
              store.notifications.push(...notificationsToCreate);
            }
          } catch {
            store.notifications.push(...notificationsToCreate);
          }
        } else {
          store.notifications.push(...notificationsToCreate);
        }
      }

      return res.json({
        edt: updatedEdt,
        publishedSeancesCount,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * PATCH /api/edt/:id/unlock
 * Unlocks an EDT and returns it to BROUILLON status (N1_CHEF_DEPT or N2_DOYEN).
 */
router.patch(
  '/:id/unlock',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT, ROLES.N2_DOYEN),
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const edt = await findEdtById(id);

      if (!edt) {
        return res.status(404).json({
          error: `Emploi du temps '${id}' introuvable`,
        });
      }

      const now = new Date().toISOString();
      let updatedEdt: EmploiDuTemps | null = null;

      if (isSupabaseActive() && supabaseAdmin) {
        try {
          const { data, error } = await supabaseAdmin
            .from('emplois_du_temps')
            .update({ statut: 'BROUILLON' })
            .eq('id', id)
            .select('*')
            .single();

          if (!error && data) {
            updatedEdt = {
              ...(data as EmploiDuTemps),
              est_verrouille: false,
            };
          }
        } catch (err) {
          console.warn('[EDT] Supabase unlock fallback to memory:', err);
        }
      }

      if (!updatedEdt) {
        const memEdt = store.emplois_du_temps.find((e) => e.id === id);
        if (!memEdt) {
          return res.status(404).json({ error: `Emploi du temps '${id}' introuvable` });
        }

        memEdt.statut = 'BROUILLON';
        memEdt.est_verrouille = false;
        memEdt.updated_at = now;
        updatedEdt = memEdt;
      }

      await logAudit({
        entiteType: 'EMPLOI_DU_TEMPS',
        entiteId: id,
        action: 'UNLOCK_EDT',
        acteurId: req.user?.id ?? null,
        details: {
          code: updatedEdt.code ?? null,
          unlockedByRole: req.user?.role ?? null,
        },
      });

      return res.json({ edt: updatedEdt });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * GET /api/edt/:id/export.ics
 * Exports all non-cancelled seances of EDT :id in valid RFC-5545 iCalendar format.
 */
router.get(
  '/:id/export.ics',
  authenticateJWT,
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const edt = await findEdtById(id);

      if (!edt) {
        return res.status(404).json({
          error: `Emploi du temps '${id}' introuvable`,
        });
      }

      const rawSeances = (await fetchSeancesByEdt(id)).filter((s) => s.statut !== 'ANNULEE');
      const seances =
        req.user?.role === ROLES.A2_ENSEIGNANT
          ? rawSeances.filter((s) => s.enseignant_id === req.user?.id)
          : rawSeances;

      let modulesList: CourseModule[] = store.modules;
      let groupesList: Groupe[] = store.groupes;
      let usersList: Utilisateur[] = store.utilisateurs;
      let sallesList: Salle[] = store.salles;

      if (isSupabaseActive() && supabaseAdmin) {
        try {
          const [mRes, gRes, uRes, sRes] = await Promise.all([
            supabaseAdmin.from('modules').select('*'),
            supabaseAdmin.from('groupes').select('*'),
            supabaseAdmin.from('utilisateurs').select('id, nom_complet, role'),
            supabaseAdmin.from('salles').select('*'),
          ]);
          if (!mRes.error && Array.isArray(mRes.data)) modulesList = mRes.data as CourseModule[];
          if (!gRes.error && Array.isArray(gRes.data)) groupesList = gRes.data as Groupe[];
          if (!uRes.error && Array.isArray(uRes.data)) usersList = uRes.data as Utilisateur[];
          if (!sRes.error && Array.isArray(sRes.data)) sallesList = sRes.data as Salle[];
        } catch (err) {
          console.warn('[EDT] Supabase iCal enrichment fallback to memory:', err);
        }
      }

      const moduleMap = new Map(modulesList.map((m) => [m.id, m]));
      const groupeMap = new Map(groupesList.map((g) => [g.id, g]));
      const userMap = new Map(usersList.map((u) => [u.id, u]));
      const salleMap = new Map(sallesList.map((s) => [s.code.toUpperCase(), s]));

      const dtStamp = formatUtcIcsTimestamp(new Date());
      const lines: string[] = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//UBMA//Ittar PUI R2//FR',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        `X-WR-CALNAME:${escapeIcsText(`Ittar - ${edt.code ?? id}`)}`,
      ];

      for (const seance of seances) {
        const mod = moduleMap.get(seance.module_id);
        const grp = groupeMap.get(seance.groupe_id);
        const ens = userMap.get(seance.enseignant_id);
        const salle = salleMap.get(seance.salle_code.toUpperCase());

        const moduleCode = mod?.code ?? seance.module_id;
        const moduleNom = mod?.nom ?? mod?.intitule ?? moduleCode;
        const groupeCode = grp?.code ?? seance.groupe_id;
        const groupeNom = grp?.nom ?? groupeCode;
        const enseignantNom = ens?.nom_complet ?? seance.enseignant_id;
        const location = salle?.batiment
          ? `${seance.salle_code} (${salle.batiment})`
          : seance.salle_code;

        const dateStr = resolveSeanceDateStr(seance);
        const { start, end } = resolveSeanceTimes(seance);
        const seanceType = seance.type ?? 'CM';

        const summary = `${seanceType} ${moduleCode} - ${groupeCode}`;
        const description = [
          `Module: ${moduleNom}`,
          `Groupe: ${groupeNom}`,
          `Enseignant: ${enseignantNom}`,
          `Créneau: ${seance.jour_semaine ?? ''} ${seance.creneau_horaire ?? ''}`.trim(),
          `Statut: ${seance.statut}`,
        ].join('\n');

        lines.push(
          'BEGIN:VEVENT',
          `UID:${seance.id}@ittar.ubma.dz`,
          `DTSTAMP:${dtStamp}`,
          `DTSTART:${dateStr}T${start}`,
          `DTEND:${dateStr}T${end}`,
          `SUMMARY:${escapeIcsText(summary)}`,
          `LOCATION:${escapeIcsText(location)}`,
          `DESCRIPTION:${escapeIcsText(description)}`,
          'END:VEVENT'
        );
      }

      lines.push('END:VCALENDAR', '');

      const safeCode = (edt.code || id).replace(/[^A-Za-z0-9._-]/g, '_');
      const filename = `ittar-edt-${safeCode}.ics`;
      res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      return res.send(lines.join('\r\n'));
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
