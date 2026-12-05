import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { supabaseAdmin } from '../../config/supabase.js';
import {
  ANNEE_UNIVERSITAIRE,
  SEMESTER_END_DATE,
  SEMESTER_START_DATE,
} from '../data/demo-dataset.js';
import store, { ROLES, isSupabaseActive } from '../data/store.js';
import {
  authenticateJWT,
  requireRole,
  requireRoleOrDelegated,
} from '../middleware/auth.middleware.js';
import { logAudit } from '../services/audit.service.js';
import {
  TEACHER_RANK_RULES,
  canTeacherTeachSeanceType,
  resolveTeacherRank,
} from '../services/conflict-engine.service.js';
import { invalidateCache } from '../services/data-cache.service.js';
import {
  parseStudentRosterPdf,
  type ParsedRosterStudent,
} from '../services/pdf-roster.service.js';
import { loadTimetableContext } from '../services/timetable-data.service.js';
import type {
  DemandeAffectationModules,
  GradeEnseignant,
  Groupe,
  Module as CourseModule,
  ModuleEnseignant,
  Section,
  Semestre,
  SemestreModule,
  SemestreSection,
  StatutEnseignant,
} from '../types/domain.js';
import { createNotification } from './presences.routes.js';

const router = Router();

const VALID_GRADES = new Set<GradeEnseignant>(['PR', 'MCA', 'MCB', 'MAA', 'MAB', 'VACATAIRE']);

const uploadRosterPdf = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
}).single('file');

function parseOptionalRosterUpload(req: Request, res: Response, next: NextFunction) {
  uploadRosterPdf(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof multer.MulterError) {
      return res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({
        error: `Erreur PDF : ${err.message}`,
      });
    }
    next(err);
  });
}

function slugifyAscii(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '');
}

function resolveDeptFilter(req: Request): string | null {
  const user = req.user!;
  if (user.role === ROLES.N1_CHEF_DEPT && user.departement_id) {
    return user.departement_id;
  }
  const qDept =
    typeof req.query.departement_id === 'string' && req.query.departement_id.trim()
      ? req.query.departement_id.trim()
      : null;
  return qDept;
}

async function fetchTeacherModuleRequestsRaw(): Promise<DemandeAffectationModules[]> {
  if (isSupabaseActive() && supabaseAdmin) {
    const { data, error } = await supabaseAdmin
      .from('demandes_affectation_modules')
      .select('*')
      .order('created_at', { ascending: false });
    if (!error && Array.isArray(data)) {
      return data as DemandeAffectationModules[];
    }
  }
  return [...store.demandes_affectation_modules].sort((a, b) =>
    b.created_at.localeCompare(a.created_at)
  );
}

function enrichTeacherModuleRequest(
  reqItem: DemandeAffectationModules,
  ctx: Awaited<ReturnType<typeof loadTimetableContext>>
) {
  const teacher = ctx.maps.utilisateurs.get(reqItem.enseignant_id);
  const dept = ctx.departements.find((d) => d.id === reqItem.departement_id);
  const proposer = ctx.maps.utilisateurs.get(reqItem.propose_par);
  const decider = reqItem.valide_par ? ctx.maps.utilisateurs.get(reqItem.valide_par) : undefined;
  const mapMod = (mid: string) => {
    const m = ctx.maps.modules.get(mid);
    return {
      id: mid,
      code: m?.code ?? mid,
      nom: m?.nom ?? m?.intitule ?? m?.code ?? mid,
    };
  };
  return {
    ...reqItem,
    departement_nom: dept?.nom ?? '',
    departement_code: dept?.code ?? '',
    enseignant_nom: teacher?.nom_complet ?? reqItem.enseignant_id,
    enseignant_grade: teacher ? resolveTeacherRank(teacher) : 'MAA',
    enseignant_statut: teacher?.statut_enseignant ?? 'PERMANENT',
    modules_actuels: reqItem.module_ids_actuels.map(mapMod),
    modules_proposes: reqItem.module_ids_proposes.map(mapMod),
    propose_par_nom: proposer?.nom_complet ?? reqItem.propose_par,
    valide_par_nom: decider?.nom_complet ?? null,
  };
}

/**
 * GET /api/academic/overview
 * Returns semestres, semestre_modules, semestre_sections, sections, groupes, modules,
 * module_enseignants, teachers with academic ranks, and rank rules.
 */
router.get(
  '/overview',
  authenticateJWT,
  requireRoleOrDelegated(
    ['APPROVE_MODULE_REQUESTS', 'VIEW_DASHBOARDS_PDF', 'UNLOCK_TIMETABLE', 'MANAGE_EXAM_SCHEDULES'],
    ROLES.N1_CHEF_DEPT,
    ROLES.N2_DOYEN,
    ROLES.N3_RECTORAT,
    ROLES.A2_ENSEIGNANT
  ),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ctx = await loadTimetableContext();
      const deptFilter = resolveDeptFilter(req);

      const semestres = (deptFilter
        ? ctx.semestres.filter((s) => s.departement_id === deptFilter)
        : ctx.semestres
      ).map((sem) => {
        const modIds = ctx.semestreModules
          .filter((sm) => sm.semestre_id === sem.id)
          .map((sm) => sm.module_id);
        const secIds = ctx.semestreSections
          .filter((ss) => ss.semestre_id === sem.id)
          .map((ss) => ss.section_id);
        return {
          ...sem,
          module_ids: modIds,
          section_ids: secIds,
        };
      });

      const sections = deptFilter
        ? ctx.sections.filter((s) => s.departement_id === deptFilter)
        : ctx.sections;

      const groupes = deptFilter
        ? ctx.groupes.filter((g) => g.departement_id === deptFilter)
        : ctx.groupes;

      const modules = (deptFilter
        ? ctx.modules.filter((m) => m.departement_id === deptFilter)
        : ctx.modules
      ).map((m) => ({
        ...m,
        nom: m.nom ?? m.intitule ?? m.code,
        intitule: m.intitule ?? m.nom ?? m.code,
        has_cm: m.has_cm ?? true,
        has_td: m.has_td ?? true,
        has_tp: m.has_tp ?? false,
      }));

      const moduleIds = new Set(modules.map((m) => m.id));
      const module_enseignants = ctx.moduleEnseignants.filter((me) =>
        moduleIds.has(me.module_id)
      );

      const teachers = ctx.utilisateurs
        .filter(
          (u) =>
            u.role === ROLES.A2_ENSEIGNANT &&
            (!deptFilter ||
              u.departement_id === deptFilter ||
              u.departement_secondaire_id === deptFilter)
        )
        .map((u) => {
          const rank = resolveTeacherRank(u);
          const rule = TEACHER_RANK_RULES[rank];
          const allowedTypes: Array<'CM' | 'TD' | 'TP'> = [...rule.allowedTypes];
          if (rank === 'MAA' && u.peut_assurer_cm_exception && !allowedTypes.includes('CM')) {
            allowedTypes.unshift('CM');
          }
          return {
            id: u.id,
            nom_complet: u.nom_complet,
            email: u.email,
            departement_id: u.departement_id,
            departement_secondaire_id: u.departement_secondaire_id ?? null,
            specialite: u.specialite ?? '',
            grade: rank,
            statut_enseignant:
              u.statut_enseignant ?? (rank === 'VACATAIRE' ? 'VACATAIRE' : 'PERMANENT'),
            peut_assurer_cm_exception: Boolean(u.peut_assurer_cm_exception),
            allowed_types: allowedTypes,
            rank_rule: rule,
          };
        });

      const allRequests = await fetchTeacherModuleRequestsRaw();
      const visibleRequests = allRequests
        .filter((r) => {
          if (req.user?.role === ROLES.A2_ENSEIGNANT) {
            return r.enseignant_id === req.user.id;
          }
          if (deptFilter) return r.departement_id === deptFilter;
          return true;
        })
        .map((r) => enrichTeacherModuleRequest(r, ctx));

      return res.json({
        semestres,
        semestre_modules: ctx.semestreModules,
        semestre_sections: ctx.semestreSections,
        sections,
        groupes,
        modules,
        module_enseignants,
        teachers,
        rank_rules: TEACHER_RANK_RULES,
        teacher_module_requests: visibleRequests,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/academic/semestres
 * N1_CHEF_DEPT creates a semester with MANDATORY module_ids (>= 1).
 */
router.post(
  '/semestres',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
      const nom = typeof body.nom === 'string' ? body.nom.trim() : '';
      const niveau = typeof body.niveau === 'string' && body.niveau.trim() ? body.niveau.trim().toUpperCase() : 'L3';
      const periode =
        typeof body.periode === 'string' && body.periode.trim().toUpperCase() === 'PRINTEMPS'
          ? 'PRINTEMPS'
          : 'AUTOMNE';
      const annee_universitaire =
        typeof body.annee_universitaire === 'string' && body.annee_universitaire.trim()
          ? body.annee_universitaire.trim()
          : ANNEE_UNIVERSITAIRE;
      const date_debut =
        typeof body.date_debut === 'string' && body.date_debut.trim()
          ? body.date_debut.trim().slice(0, 10)
          : SEMESTER_START_DATE;
      const date_fin =
        typeof body.date_fin === 'string' && body.date_fin.trim()
          ? body.date_fin.trim().slice(0, 10)
          : SEMESTER_END_DATE;

      const rawModuleIds = Array.isArray(body.module_ids)
        ? Array.from(
            new Set(
              body.module_ids
                .map((x) => (typeof x === 'string' ? x.trim() : ''))
                .filter(Boolean)
            )
          )
        : [];

      if (!code || !nom) {
        return res.status(400).json({
          error: 'Le code et le nom du semestre sont obligatoires.',
        });
      }

      if (rawModuleIds.length === 0) {
        return res.status(400).json({
          error: 'Impossible de créer un semestre sans sélectionner au moins un module.',
          reasonCode: 'SEMESTER_MODULES_REQUIRED',
        });
      }

      if (date_debut >= date_fin) {
        return res.status(400).json({
          error: 'La date de début du semestre doit être antérieure à la date de fin.',
        });
      }

      const ctx = await loadTimetableContext();
      const departement_id =
        req.user?.departement_id ??
        (typeof body.departement_id === 'string' ? body.departement_id.trim() : '') ??
        ctx.departements[0]?.id ??
        '';

      if (!departement_id || !ctx.departements.some((d) => d.id === departement_id)) {
        return res.status(400).json({ error: 'Département introuvable pour ce semestre.' });
      }

      for (const modId of rawModuleIds) {
        const mod = ctx.maps.modules.get(modId);
        if (!mod) {
          return res.status(404).json({ error: `Module '${modId}' introuvable.` });
        }
        if (mod.departement_id !== departement_id) {
          return res.status(403).json({
            error: `Le module ${mod.code} n'appartient pas à votre département.`,
          });
        }
      }

      const duplicate = ctx.semestres.some(
        (s) =>
          s.departement_id === departement_id &&
          s.code.trim().toLowerCase() === code.toLowerCase() &&
          s.annee_universitaire === annee_universitaire
      );
      if (duplicate) {
        return res.status(409).json({
          error: `Un semestre '${code}' existe déjà pour ${annee_universitaire}.`,
          reasonCode: 'SEMESTER_ALREADY_EXISTS',
        });
      }

      const now = new Date().toISOString();
      const newId = crypto.randomUUID();
      const createdSemestre: Semestre = {
        id: newId,
        departement_id,
        code,
        nom,
        niveau,
        periode,
        annee_universitaire,
        date_debut,
        date_fin,
        statut: 'ACTIF',
        cree_par: req.user?.id ?? null,
        created_at: now,
        updated_at: now,
      };

      const moduleLinks: SemestreModule[] = rawModuleIds.map((module_id) => ({
        id: crypto.randomUUID(),
        semestre_id: newId,
        module_id,
        created_at: now,
      }));

      const rawSectionIds = Array.isArray(body.section_ids)
        ? Array.from(
            new Set(
              body.section_ids
                .map((x) => (typeof x === 'string' ? x.trim() : ''))
                .filter(Boolean)
            )
          )
        : [];
      const validSectionLinks: SemestreSection[] = [];
      for (const secId of rawSectionIds) {
        const sec = ctx.maps.sections.get(secId);
        if (sec && sec.departement_id === departement_id) {
          validSectionLinks.push({
            id: crypto.randomUUID(),
            semestre_id: newId,
            section_id: secId,
            created_at: now,
          });
        }
      }

      if (isSupabaseActive() && supabaseAdmin) {
        const { data: semData, error: semErr } = await supabaseAdmin
          .from('semestres')
          .insert({
            id: createdSemestre.id,
            departement_id: createdSemestre.departement_id,
            code: createdSemestre.code,
            nom: createdSemestre.nom,
            niveau: createdSemestre.niveau,
            periode: createdSemestre.periode,
            annee_universitaire: createdSemestre.annee_universitaire,
            date_debut: createdSemestre.date_debut,
            date_fin: createdSemestre.date_fin,
            statut: createdSemestre.statut,
            cree_par: createdSemestre.cree_par,
          })
          .select('*')
          .single();

        if (semErr) {
          return res.status(semErr.code === '23505' ? 409 : 500).json({ error: semErr.message });
        }
        Object.assign(createdSemestre, semData);

        const { error: smErr } = await supabaseAdmin
          .from('semestre_modules')
          .insert(moduleLinks.map(({ id, semestre_id, module_id }) => ({ id, semestre_id, module_id })));
        if (smErr) {
          await supabaseAdmin.from('semestres').delete().eq('id', newId);
          return res.status(500).json({ error: smErr.message });
        }

        if (validSectionLinks.length > 0) {
          await supabaseAdmin
            .from('semestre_sections')
            .insert(validSectionLinks.map(({ id, semestre_id, section_id }) => ({ id, semestre_id, section_id })));
        }

        invalidateCache('table:semestres', 'table:semestre_modules', 'table:semestre_sections');
      } else {
        store.semestres.push(createdSemestre);
        store.semestre_modules.push(...moduleLinks);
        store.semestre_sections.push(...validSectionLinks);
      }

      await logAudit({
        entiteType: 'SEMESTRE',
        entiteId: newId,
        action: 'CREATE_SEMESTRE',
        acteurId: req.user?.id ?? null,
        details: {
          code,
          nom,
          niveau,
          periode,
          module_ids: rawModuleIds,
          section_ids: validSectionLinks.map((s) => s.section_id),
        },
      });

      return res.status(201).json({
        semestre: {
          ...createdSemestre,
          module_ids: rawModuleIds,
          section_ids: validSectionLinks.map((s) => s.section_id),
        },
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * PUT /api/academic/semestres/:id/modules
 * Updates the modules assigned to a semester (still enforces >= 1 module).
 */
router.put(
  '/semestres/:id/modules',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const body = (req.body ?? {}) as { module_ids?: unknown };
      const moduleIds = Array.isArray(body.module_ids)
        ? Array.from(
            new Set(
              body.module_ids
                .map((x) => (typeof x === 'string' ? x.trim() : ''))
                .filter(Boolean)
            )
          )
        : [];

      if (moduleIds.length === 0) {
        return res.status(400).json({
          error: 'Un semestre doit contenir au moins un module.',
          reasonCode: 'SEMESTER_MODULES_REQUIRED',
        });
      }

      const ctx = await loadTimetableContext();
      const semestre = ctx.semestres.find((s) => s.id === id);
      if (!semestre) {
        return res.status(404).json({ error: `Semestre '${id}' introuvable.` });
      }
      if (req.user?.departement_id && semestre.departement_id !== req.user.departement_id) {
        return res.status(403).json({ error: 'Accès refusé : autre département.' });
      }

      for (const modId of moduleIds) {
        const mod = ctx.maps.modules.get(modId);
        if (!mod || mod.departement_id !== semestre.departement_id) {
          return res.status(400).json({
            error: `Module '${modId}' invalide pour ce département.`,
          });
        }
      }

      // Prevent removing a module already used by active seances of this semester's EDTs
      const semEdtIds = new Set(
        ctx.edts
          .filter(
            (e) =>
              e.statut !== 'ARCHIVE' &&
              (e.semestre_id === id ||
                (e.departement_id === semestre.departement_id &&
                  (e.semestre ?? '').trim().toLowerCase() === semestre.code.toLowerCase()))
          )
          .map((e) => e.id)
      );
      const nextModSet = new Set(moduleIds);
      const usedRemoved = ctx.seances.find(
        (s) =>
          !s.archivee &&
          s.statut !== 'ANNULEE' &&
          semEdtIds.has(s.emploi_du_temps_id ?? s.emploi_id ?? '') &&
          !nextModSet.has(s.module_id)
      );
      if (usedRemoved) {
        const mod = ctx.maps.modules.get(usedRemoved.module_id);
        return res.status(409).json({
          error: `Impossible de retirer le module ${mod?.code ?? usedRemoved.module_id} car il possède déjà des séances planifiées dans ce semestre.`,
        });
      }

      const now = new Date().toISOString();
      const newLinks: SemestreModule[] = moduleIds.map((module_id) => ({
        id: crypto.randomUUID(),
        semestre_id: id,
        module_id,
        created_at: now,
      }));

      if (isSupabaseActive() && supabaseAdmin) {
        await supabaseAdmin.from('semestre_modules').delete().eq('semestre_id', id);
        const { error } = await supabaseAdmin
          .from('semestre_modules')
          .insert(newLinks.map(({ id: lid, semestre_id, module_id }) => ({ id: lid, semestre_id, module_id })));
        if (error) return res.status(500).json({ error: error.message });
        invalidateCache('table:semestre_modules');
      } else {
        store.semestre_modules = store.semestre_modules.filter((sm) => sm.semestre_id !== id);
        store.semestre_modules.push(...newLinks);
      }

      await logAudit({
        entiteType: 'SEMESTRE',
        entiteId: id,
        action: 'UPDATE_SEMESTRE_MODULES',
        acteurId: req.user?.id ?? null,
        details: { module_ids: moduleIds },
      });

      return res.json({ semestre_id: id, module_ids: moduleIds });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/academic/semestres/:id/sections
 * Links an existing section OR creates a new section (with groups) and attaches it to the semester.
 */
router.post(
  '/semestres/:id/sections',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const ctx = await loadTimetableContext();
      const semestre = ctx.semestres.find((s) => s.id === id);
      if (!semestre) {
        return res.status(404).json({ error: `Semestre '${id}' introuvable.` });
      }
      if (req.user?.departement_id && semestre.departement_id !== req.user.departement_id) {
        return res.status(403).json({ error: 'Accès refusé : autre département.' });
      }

      const existingSectionId =
        typeof body.section_id === 'string' && body.section_id.trim()
          ? body.section_id.trim()
          : null;

      let targetSection: Section | null = null;
      const createdGroups: Groupe[] = [];
      const now = new Date().toISOString();

      if (existingSectionId) {
        const sec = ctx.maps.sections.get(existingSectionId);
        if (!sec) {
          return res.status(404).json({ error: `Section '${existingSectionId}' introuvable.` });
        }
        if (sec.departement_id !== semestre.departement_id) {
          return res.status(403).json({ error: 'Cette section appartient à un autre département.' });
        }
        targetSection = sec;
      } else {
        const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
        const nom = typeof body.nom === 'string' ? body.nom.trim() : '';
        const dept = ctx.departements.find((d) => d.id === semestre.departement_id);
        const filiere =
          typeof body.filiere === 'string' && body.filiere.trim()
            ? body.filiere.trim()
            : dept?.nom ?? 'Informatique';
        const niveau =
          typeof body.niveau === 'string' && body.niveau.trim()
            ? body.niveau.trim().toUpperCase()
            : semestre.niveau;

        if (!code || !nom) {
          return res.status(400).json({
            error: 'Pour créer une section, code et nom sont obligatoires (ou passez section_id).',
          });
        }

        if (ctx.sections.some((s) => s.code.toLowerCase() === code.toLowerCase())) {
          return res.status(409).json({
            error: `Une section avec le code '${code}' existe déjà.`,
          });
        }

        const secId = crypto.randomUUID();
        targetSection = {
          id: secId,
          departement_id: semestre.departement_id,
          code,
          nom,
          filiere,
          niveau,
          annee_universitaire: semestre.annee_universitaire,
          created_at: now,
        };

        // Optional groups creation (either explicit `groupes` array or `group_count`)
        const rawGroups = Array.isArray(body.groupes) ? body.groupes : null;
        const groupCount =
          typeof body.group_count === 'number' && Number.isFinite(body.group_count)
            ? Math.max(0, Math.min(12, Math.floor(body.group_count)))
            : rawGroups
              ? 0
              : 2;
        const defaultCap =
          typeof body.effectif_max === 'number' && body.effectif_max > 0
            ? Math.round(body.effectif_max)
            : 30;

        if (rawGroups && rawGroups.length > 0) {
          for (const g of rawGroups as Array<Record<string, unknown>>) {
            const gCode = typeof g.code === 'string' ? g.code.trim().toUpperCase() : '';
            if (!gCode) continue;
            createdGroups.push({
              id: crypto.randomUUID(),
              departement_id: semestre.departement_id,
              section_id: secId,
              section: code,
              filiere,
              code: gCode,
              nom: typeof g.nom === 'string' && g.nom.trim() ? g.nom.trim() : `Groupe ${gCode} — ${nom}`,
              niveau,
              annee_universitaire: semestre.annee_universitaire,
              effectif_max:
                typeof g.effectif_max === 'number' && g.effectif_max > 0
                  ? Math.round(g.effectif_max)
                  : defaultCap,
              created_at: now,
            });
          }
        } else {
          for (let i = 1; i <= groupCount; i += 1) {
            const gCode = `${code}-G${i}`;
            createdGroups.push({
              id: crypto.randomUUID(),
              departement_id: semestre.departement_id,
              section_id: secId,
              section: code,
              filiere,
              code: gCode,
              nom: `Groupe G${i} — ${nom}`,
              niveau,
              annee_universitaire: semestre.annee_universitaire,
              effectif_max: defaultCap,
              created_at: now,
            });
          }
        }

        if (isSupabaseActive() && supabaseAdmin) {
          const { data: sData, error: sErr } = await supabaseAdmin
            .from('sections')
            .insert({
              id: targetSection.id,
              departement_id: targetSection.departement_id,
              code: targetSection.code,
              nom: targetSection.nom,
              filiere: targetSection.filiere,
              niveau: targetSection.niveau,
              annee_universitaire: targetSection.annee_universitaire,
            })
            .select('*')
            .single();
          if (sErr) return res.status(500).json({ error: sErr.message });
          Object.assign(targetSection, sData);

          if (createdGroups.length > 0) {
            await supabaseAdmin.from('groupes').insert(
              createdGroups.map((g) => ({
                id: g.id,
                departement_id: g.departement_id,
                section_id: g.section_id,
                section: g.section,
                filiere: g.filiere,
                code: g.code,
                nom: g.nom,
                niveau: g.niveau,
                annee_universitaire: g.annee_universitaire,
                effectif_max: g.effectif_max,
              }))
            );
          }
          invalidateCache('table:sections', 'table:groupes');
        } else {
          store.sections.push(targetSection);
          store.groupes.push(...createdGroups);
        }
      }

      // Attach section to semester idempotently
      const alreadyLinked = ctx.semestreSections.some(
        (ss) => ss.semestre_id === id && ss.section_id === targetSection!.id
      );
      if (!alreadyLinked) {
        const link: SemestreSection = {
          id: crypto.randomUUID(),
          semestre_id: id,
          section_id: targetSection.id,
          created_at: now,
        };
        if (isSupabaseActive() && supabaseAdmin) {
          await supabaseAdmin
            .from('semestre_sections')
            .upsert(
              { id: link.id, semestre_id: link.semestre_id, section_id: link.section_id },
              { onConflict: 'semestre_id,section_id' }
            );
          invalidateCache('table:semestre_sections');
        } else {
          store.semestre_sections.push(link);
        }
      }

      await logAudit({
        entiteType: 'SEMESTRE',
        entiteId: id,
        action: 'ADD_SEMESTRE_SECTION',
        acteurId: req.user?.id ?? null,
        details: {
          semestre_id: id,
          section_id: targetSection.id,
          section_code: targetSection.code,
          groups_created: createdGroups.map((g) => g.code),
        },
      });

      return res.status(201).json({
        semestre_id: id,
        section: targetSection,
        groupes: createdGroups,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/academic/parse-roster-pdf
 * Parses an uploaded PDF student roster and returns structured preview (metadata, sections, groups, students).
 */
router.post(
  '/parse-roster-pdf',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  parseOptionalRosterUpload,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      let pdfBuffer: Buffer | null = req.file?.buffer ?? null;
      if (!pdfBuffer && typeof req.body?.fileBase64 === 'string' && req.body.fileBase64.trim()) {
        const cleanB64 = req.body.fileBase64.replace(/^data:[^;]+;base64,/, '');
        pdfBuffer = Buffer.from(cleanB64, 'base64');
      }
      if (!pdfBuffer || pdfBuffer.length === 0) {
        return res.status(400).json({ error: 'Veuillez joindre un fichier PDF valide.' });
      }
      const parsed = await parseStudentRosterPdf(pdfBuffer);
      return res.json(parsed);
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/academic/semestres/:id/import-pdf
 * Imports extracted sections, groups, and students from a PDF (or pre-parsed JSON) into the semester.
 */
router.post(
  '/semestres/:id/import-pdf',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  parseOptionalRosterUpload,
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const ctx = await loadTimetableContext();
      const semestre = ctx.semestres.find((s) => s.id === id);
      if (!semestre) {
        return res.status(404).json({ error: `Semestre '${id}' introuvable.` });
      }
      if (req.user?.departement_id && semestre.departement_id !== req.user.departement_id) {
        return res.status(403).json({ error: 'Accès refusé : autre département.' });
      }

      let studentsList: ParsedRosterStudent[] = [];
      let offreMeta: string | null = null;

      if (req.file?.buffer) {
        const parsed = await parseStudentRosterPdf(req.file.buffer);
        studentsList = parsed.students;
        offreMeta = parsed.metadata.offre_de_formation;
      } else if (typeof req.body?.fileBase64 === 'string' && req.body.fileBase64.trim()) {
        const cleanB64 = req.body.fileBase64.replace(/^data:[^;]+;base64,/, '');
        const parsed = await parseStudentRosterPdf(Buffer.from(cleanB64, 'base64'));
        studentsList = parsed.students;
        offreMeta = parsed.metadata.offre_de_formation;
      } else if (Array.isArray(req.body?.students)) {
        studentsList = (req.body.students as Array<Record<string, unknown>>)
          .map((s, idx) => ({
            num: Number(s.num ?? idx + 1),
            nom: String(s.nom ?? '').trim(),
            prenom: String(s.prenom ?? '').trim(),
            nom_complet: String(
              s.nom_complet ?? `${String(s.prenom ?? '').trim()} ${String(s.nom ?? '').trim()}`
            ).trim(),
            section: String(s.section ?? '').trim().toUpperCase(),
            groupe: String(s.groupe ?? '').trim().toUpperCase(),
          }))
          .filter((s) => s.nom.length > 0 && s.section.length > 0 && s.groupe.length > 0);
        offreMeta =
          typeof req.body?.offre_de_formation === 'string'
            ? req.body.offre_de_formation.trim()
            : null;
      }

      if (studentsList.length === 0) {
        return res.status(400).json({
          error: 'Aucun étudiant valide trouvé dans le document.',
        });
      }

      const dept = ctx.departements.find((d) => d.id === semestre.departement_id);
      const filiere =
        (typeof req.body?.filiere === 'string' && req.body.filiere.trim()) ||
        offreMeta ||
        dept?.nom ||
        'Informatique';
      const niveau =
        (typeof req.body?.niveau === 'string' && req.body.niveau.trim().toUpperCase()) ||
        semestre.niveau;
      const now = new Date().toISOString();

      // Group students by section -> groupe
      const bySection = new Map<string, Map<string, ParsedRosterStudent[]>>();
      for (const st of studentsList) {
        if (!bySection.has(st.section)) bySection.set(st.section, new Map());
        const grpMap = bySection.get(st.section)!;
        const arr = grpMap.get(st.groupe) ?? [];
        arr.push(st);
        grpMap.set(st.groupe, arr);
      }

      const resultingSections: Section[] = [];
      const resultingGroups: Groupe[] = [];
      let importedStudentsCount = 0;
      let skippedDuplicatesCount = 0;

      const semModuleIds = ctx.semestreModules
        .filter((sm) => sm.semestre_id === id)
        .map((sm) => sm.module_id);
      const existingPasswordHash =
        ctx.utilisateurs[0]?.password_hash ?? ctx.utilisateurs[0]?.mot_de_passe_hash ?? '';

      for (const [secCode, grpMap] of bySection.entries()) {
        let section = ctx.sections.find(
          (s) =>
            s.departement_id === semestre.departement_id &&
            s.code.trim().toUpperCase() === secCode
        );
        if (!section) {
          const secTakenElsewhere = ctx.sections.some(
            (s) => s.code.trim().toUpperCase() === secCode
          );
          const uniqueSecCode = secTakenElsewhere
            ? `${secCode}-${semestre.code}`.slice(0, 50)
            : secCode;
          section = {
            id: crypto.randomUUID(),
            departement_id: semestre.departement_id,
            code: uniqueSecCode,
            nom:
              typeof req.body?.section_nom === 'string' && req.body.section_nom.trim()
                ? req.body.section_nom.trim()
                : offreMeta
                  ? `${secCode} — ${offreMeta}`
                  : `Section ${secCode}`,
            filiere,
            niveau,
            annee_universitaire: semestre.annee_universitaire,
            created_at: now,
          };
          if (isSupabaseActive() && supabaseAdmin) {
            const { error: secErr } = await supabaseAdmin.from('sections').insert({
              id: section.id,
              departement_id: section.departement_id,
              code: section.code,
              nom: section.nom,
              filiere: section.filiere,
              niveau: section.niveau,
              annee_universitaire: section.annee_universitaire,
            });
            if (secErr) return res.status(500).json({ error: secErr.message });
          } else {
            store.sections.push(section);
          }
          ctx.sections.push(section);
          ctx.maps.sections.set(section.id, section);
        }
        resultingSections.push(section);

        // Link section to semester idempotently
        if (!ctx.semestreSections.some((ss) => ss.semestre_id === id && ss.section_id === section!.id)) {
          const link: SemestreSection = {
            id: crypto.randomUUID(),
            semestre_id: id,
            section_id: section.id,
            created_at: now,
          };
          if (isSupabaseActive() && supabaseAdmin) {
            await supabaseAdmin
              .from('semestre_sections')
              .upsert(
                { id: link.id, semestre_id: link.semestre_id, section_id: link.section_id },
                { onConflict: 'semestre_id,section_id' }
              );
          } else {
            store.semestre_sections.push(link);
          }
          ctx.semestreSections.push(link);
        }

        for (const [grpCode, grpStudents] of grpMap.entries()) {
          let group = ctx.groupes.find(
            (g) => g.section_id === section!.id && g.code.trim().toUpperCase() === grpCode
          );
          const cap = Math.max(grpStudents.length, 25);
          if (!group) {
            const grpTakenElsewhere = ctx.groupes.some(
              (g) => g.section_id !== section!.id && g.code.trim().toUpperCase() === grpCode
            );
            const uniqueGrpCode = grpTakenElsewhere
              ? `${section.code}-${grpCode}`.slice(0, 50)
              : grpCode;
            group = {
              id: crypto.randomUUID(),
              departement_id: semestre.departement_id,
              section_id: section.id,
              code: uniqueGrpCode,
              nom: `${grpCode} (${filiere})`,
              niveau,
              annee_universitaire: semestre.annee_universitaire,
              effectif_max: cap,
            };
            if (isSupabaseActive() && supabaseAdmin) {
              const { error: grpErr } = await supabaseAdmin.from('groupes').insert({
                id: group.id,
                departement_id: group.departement_id,
                section_id: group.section_id,
                code: group.code,
                nom: group.nom,
                niveau: group.niveau,
                annee_universitaire: group.annee_universitaire,
                effectif_max: group.effectif_max,
              });
              if (grpErr) return res.status(500).json({ error: grpErr.message });
            } else {
              store.groupes.push(group);
            }
            ctx.groupes.push(group);
            ctx.maps.groupes.set(group.id, group);
          } else if (group.effectif_max < grpStudents.length) {
            group.effectif_max = grpStudents.length;
          }
          resultingGroups.push(group);

          // Link group to semester modules (module_groupes) so students appear in rosters
          const mgInserts: Array<{
            id: string;
            module_id: string;
            groupe_id: string;
            enseignant_id: string | null;
          }> = [];
          for (const modId of semModuleIds) {
            const mod = ctx.maps.modules.get(modId);
            const hasMg = store.module_groupes.some(
              (mg) => mg.module_id === modId && mg.groupe_id === group!.id
            );
            if (!hasMg) {
              const mgRow = {
                id: crypto.randomUUID(),
                module_id: modId,
                groupe_id: group.id,
                enseignant_id: mod?.enseignant_id ?? null,
              };
              if (!isSupabaseActive()) {
                store.module_groupes.push(mgRow);
              } else {
                mgInserts.push(mgRow);
              }
            }
          }
          if (isSupabaseActive() && supabaseAdmin && mgInserts.length > 0) {
            await supabaseAdmin
              .from('module_groupes')
              .upsert(mgInserts, { onConflict: 'module_id,groupe_id' });
          }

          // Import students into group (batch-safe for both Supabase and in-memory mode)
          const existingMatricules = new Set(
            ctx.utilisateurs
              .map((u) => (u.matricule ?? '').trim().toUpperCase())
              .filter(Boolean)
          );
          const usersToUpsert: Array<{
            id: string;
            email: string;
            mot_de_passe_hash: string;
            prenom: string;
            nom: string;
            role: typeof ROLES.A1_ETUDIANT;
            matricule: string;
            departement_id: string;
            faculte_id: string | null;
            actif: boolean;
          }> = [];
          const enrollmentsToUpsert: Array<{
            etudiant_id: string;
            groupe_id: string;
            annee_universitaire: string;
          }> = [];

          for (const st of grpStudents) {
            const emailSlug = `${slugifyAscii(secCode)}.${slugifyAscii(grpCode)}.${slugifyAscii(st.nom)}.${slugifyAscii(st.prenom)}.${st.num}@etu.ubma.dz`;
            let existingUser = ctx.utilisateurs.find(
              (u) => u.email.toLowerCase() === emailSlug.toLowerCase()
            );
            if (!existingUser) {
              const studentId = crypto.randomUUID();
              let matricule = `ETU-${secCode}-${grpCode}-${String(st.num).padStart(3, '0')}`;
              if (existingMatricules.has(matricule.toUpperCase())) {
                matricule = `${matricule}-${studentId.slice(0, 4).toUpperCase()}`;
              }
              existingMatricules.add(matricule.toUpperCase());

              existingUser = {
                id: studentId,
                email: emailSlug,
                password_hash: existingPasswordHash,
                mot_de_passe_hash: existingPasswordHash,
                prenom: st.prenom || st.nom,
                nom: st.nom,
                nom_complet: st.nom_complet,
                role: ROLES.A1_ETUDIANT,
                matricule,
                departement_id: semestre.departement_id,
                faculte_id: dept?.faculte_id ?? null,
                actif: true,
              };
              if (isSupabaseActive()) {
                // Note: omit generated columns (password_hash, nom_complet) for PostgreSQL compatibility
                usersToUpsert.push({
                  id: existingUser.id,
                  email: existingUser.email,
                  mot_de_passe_hash: existingUser.mot_de_passe_hash ?? existingPasswordHash,
                  prenom: existingUser.prenom ?? (st.prenom || st.nom),
                  nom: existingUser.nom ?? st.nom,
                  role: ROLES.A1_ETUDIANT,
                  matricule: existingUser.matricule ?? matricule,
                  departement_id: semestre.departement_id,
                  faculte_id: dept?.faculte_id ?? null,
                  actif: true,
                });
              } else {
                store.utilisateurs.push(existingUser);
              }
              ctx.utilisateurs.push(existingUser);
              ctx.maps.utilisateurs.set(existingUser.id, existingUser);
            }

            if (isSupabaseActive()) {
              enrollmentsToUpsert.push({
                etudiant_id: existingUser.id,
                groupe_id: group.id,
                annee_universitaire: semestre.annee_universitaire,
              });
            } else {
              const alreadyInGroup = store.etudiant_groupes.some(
                (eg) => eg.etudiant_id === existingUser!.id && eg.groupe_id === group!.id
              );
              if (!alreadyInGroup) {
                store.etudiant_groupes.push({
                  id: crypto.randomUUID(),
                  etudiant_id: existingUser.id,
                  groupe_id: group.id,
                  annee_universitaire: semestre.annee_universitaire,
                });
                importedStudentsCount += 1;
              } else {
                skippedDuplicatesCount += 1;
              }
            }
          }

          if (isSupabaseActive() && supabaseAdmin) {
            if (usersToUpsert.length > 0) {
              const { error: uUpsertErr } = await supabaseAdmin
                .from('utilisateurs')
                .upsert(usersToUpsert, { onConflict: 'email' });
              if (uUpsertErr) {
                return res.status(500).json({ error: uUpsertErr.message });
              }
            }
            if (enrollmentsToUpsert.length > 0) {
              const { error: egErr } = await supabaseAdmin
                .from('inscriptions_etudiants')
                .upsert(enrollmentsToUpsert, { onConflict: 'etudiant_id,groupe_id' });
              if (egErr) {
                return res.status(500).json({ error: egErr.message });
              }
              importedStudentsCount += enrollmentsToUpsert.length;
            }
          }
        }
      }

      if (isSupabaseActive()) {
        invalidateCache(
          'table:sections',
          'table:groupes',
          'table:semestre_sections',
          'table:module_groupes',
          'table:inscriptions_etudiants',
          'table:utilisateurs'
        );
      }

      await logAudit({
        entiteType: 'SEMESTRE',
        entiteId: id,
        action: 'IMPORT_ROSTER_PDF',
        acteurId: req.user?.id ?? null,
        details: {
          semestre_id: id,
          sections: resultingSections.map((s) => s.code),
          groupes: resultingGroups.map((g) => g.code),
          importedStudentsCount,
          skippedDuplicatesCount,
        },
      });

      return res.status(201).json({
        semestre_id: id,
        sections: resultingSections,
        groupes: resultingGroups,
        importedStudentsCount,
        skippedDuplicatesCount,
        offre_de_formation: offreMeta,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/academic/modules
 * Creates a module with configurable CM/TD/TP flags (at least one required) and assigned teachers.
 */
router.post(
  '/modules',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
      const nom = typeof body.nom === 'string' ? body.nom.trim() : '';
      const specialite = typeof body.specialite === 'string' ? body.specialite.trim() : '';
      const niveau = typeof body.niveau === 'string' && body.niveau.trim() ? body.niveau.trim().toUpperCase() : 'L3';
      const semestre = typeof body.semestre === 'string' && body.semestre.trim() ? body.semestre.trim().toUpperCase() : 'S5';
      const coefficient = typeof body.coefficient === 'number' && body.coefficient > 0 ? Math.round(body.coefficient) : 2;
      const credits = typeof body.credits === 'number' && body.credits > 0 ? Math.round(body.credits) : 4;

      const has_cm = Boolean(body.has_cm);
      const has_td = Boolean(body.has_td);
      const has_tp = Boolean(body.has_tp);

      if (!code || !nom) {
        return res.status(400).json({ error: 'Le code et le nom du module sont obligatoires.' });
      }
      if (!has_cm && !has_td && !has_tp) {
        return res.status(400).json({
          error: 'Un module doit comporter au moins un type de séance (CM, TD ou TP).',
          reasonCode: 'MODULE_TYPE_REQUIRED',
        });
      }

      const volume_cm = has_cm ? Math.max(0, Number(body.volume_cm ?? 21)) : 0;
      const volume_td = has_td ? Math.max(0, Number(body.volume_td ?? 21)) : 0;
      const volume_tp = has_tp ? Math.max(0, Number(body.volume_tp ?? 21)) : 0;

      const ctx = await loadTimetableContext();
      const departement_id = req.user?.departement_id ?? ctx.departements[0]?.id ?? '';
      if (ctx.modules.some((m) => m.code.toLowerCase() === code.toLowerCase())) {
        return res.status(409).json({ error: `Un module avec le code '${code}' existe déjà.` });
      }

      const teacherIds = Array.isArray(body.enseignant_ids)
        ? Array.from(new Set(body.enseignant_ids.map((x) => String(x).trim()).filter(Boolean)))
        : [];

      const now = new Date().toISOString();
      const modId = crypto.randomUUID();
      const createdModule: CourseModule = {
        id: modId,
        code,
        nom,
        intitule: nom,
        departement_id,
        enseignant_id: teacherIds[0] ?? null,
        responsable_id: teacherIds[0] ?? null,
        niveau,
        specialite: specialite || undefined,
        semestre,
        coefficient,
        credits,
        seuil_absence_pct: 20,
        has_cm,
        has_td,
        has_tp,
        volume_cm,
        volume_td,
        volume_tp,
        created_at: now,
      };

      const links: ModuleEnseignant[] = [];
      for (const tid of teacherIds) {
        const teacher = ctx.maps.utilisateurs.get(tid);
        if (!teacher || teacher.role !== ROLES.A2_ENSEIGNANT) {
          return res.status(400).json({ error: `Enseignant '${tid}' invalide.` });
        }
        links.push({
          id: crypto.randomUUID(),
          module_id: modId,
          enseignant_id: tid,
          peut_cm: has_cm && canTeacherTeachSeanceType(teacher, 'CM').ok,
          peut_td: has_td && canTeacherTeachSeanceType(teacher, 'TD').ok,
          peut_tp: has_tp && canTeacherTeachSeanceType(teacher, 'TP').ok,
          created_at: now,
        });
      }

      if (isSupabaseActive() && supabaseAdmin) {
        const { data, error } = await supabaseAdmin
          .from('modules')
          .insert({
            id: createdModule.id,
            code: createdModule.code,
            nom: createdModule.nom,
            departement_id: createdModule.departement_id,
            responsable_id: createdModule.responsable_id,
            niveau: createdModule.niveau,
            specialite: createdModule.specialite ?? null,
            semestre: createdModule.semestre,
            coefficient: createdModule.coefficient,
            credits: createdModule.credits,
            has_cm: createdModule.has_cm,
            has_td: createdModule.has_td,
            has_tp: createdModule.has_tp,
            volume_cm: createdModule.volume_cm,
            volume_td: createdModule.volume_td,
            volume_tp: createdModule.volume_tp,
          })
          .select('*')
          .single();
        if (error) return res.status(500).json({ error: error.message });
        Object.assign(createdModule, data);

        if (links.length > 0) {
          await supabaseAdmin.from('module_enseignants').insert(
            links.map((l) => ({
              id: l.id,
              module_id: l.module_id,
              enseignant_id: l.enseignant_id,
              peut_cm: l.peut_cm,
              peut_td: l.peut_td,
              peut_tp: l.peut_tp,
            }))
          );
        }
        invalidateCache('table:modules', 'table:module_enseignants');
      } else {
        store.modules.push(createdModule);
        store.module_enseignants.push(...links);
      }

      await logAudit({
        entiteType: 'MODULE',
        entiteId: modId,
        action: 'CREATE_MODULE',
        acteurId: req.user?.id ?? null,
        details: { code, nom, has_cm, has_td, has_tp, enseignant_ids: teacherIds },
      });

      return res.status(201).json({ module: createdModule, module_enseignants: links });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * PATCH /api/academic/modules/:id
 * Updates a module's CM/TD/TP settings & volumes (must keep >= 1 type active).
 */
router.patch(
  '/modules/:id',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const ctx = await loadTimetableContext();
      const mod = ctx.maps.modules.get(id);
      if (!mod) {
        return res.status(404).json({ error: `Module '${id}' introuvable.` });
      }
      if (req.user?.departement_id && mod.departement_id !== req.user.departement_id) {
        return res.status(403).json({ error: 'Accès refusé : autre département.' });
      }

      const has_cm = body.has_cm !== undefined ? Boolean(body.has_cm) : (mod.has_cm ?? true);
      const has_td = body.has_td !== undefined ? Boolean(body.has_td) : (mod.has_td ?? true);
      const has_tp = body.has_tp !== undefined ? Boolean(body.has_tp) : (mod.has_tp ?? false);

      if (!has_cm && !has_td && !has_tp) {
        return res.status(400).json({
          error: 'Un module doit comporter au moins un type de séance (CM, TD ou TP).',
          reasonCode: 'MODULE_TYPE_REQUIRED',
        });
      }

      const nom = typeof body.nom === 'string' && body.nom.trim() ? body.nom.trim() : (mod.nom ?? mod.intitule ?? mod.code);
      const specialite = body.specialite !== undefined ? (typeof body.specialite === 'string' ? body.specialite.trim() : '') : mod.specialite;
      const volume_cm = has_cm ? Math.max(0, Number(body.volume_cm ?? mod.volume_cm ?? 21)) : 0;
      const volume_td = has_td ? Math.max(0, Number(body.volume_td ?? mod.volume_td ?? 21)) : 0;
      const volume_tp = has_tp ? Math.max(0, Number(body.volume_tp ?? mod.volume_tp ?? 21)) : 0;

      if (isSupabaseActive() && supabaseAdmin) {
        const { data, error } = await supabaseAdmin
          .from('modules')
          .update({
            nom,
            specialite: specialite || null,
            has_cm,
            has_td,
            has_tp,
            volume_cm,
            volume_td,
            volume_tp,
          })
          .eq('id', id)
          .select('*')
          .single();
        if (error) return res.status(500).json({ error: error.message });
        Object.assign(mod, data);
        invalidateCache('table:modules');
      } else {
        const memMod = store.modules.find((m) => m.id === id);
        if (memMod) {
          memMod.nom = nom;
          memMod.intitule = nom;
          memMod.specialite = specialite || undefined;
          memMod.has_cm = has_cm;
          memMod.has_td = has_td;
          memMod.has_tp = has_tp;
          memMod.volume_cm = volume_cm;
          memMod.volume_td = volume_td;
          memMod.volume_tp = volume_tp;
          Object.assign(mod, memMod);
        }
      }

      await logAudit({
        entiteType: 'MODULE',
        entiteId: id,
        action: 'UPDATE_MODULE',
        acteurId: req.user?.id ?? null,
        details: { has_cm, has_td, has_tp, volume_cm, volume_td, volume_tp },
      });

      return res.json({ module: mod });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * PUT /api/academic/modules/:id/enseignants
 * Assigns the list of qualified teachers for a module with per-type capability flags
 * intersected with each teacher's academic rank.
 */
router.put(
  '/modules/:id/enseignants',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const body = (req.body ?? {}) as {
        enseignant_ids?: unknown;
        enseignants?: Array<{
          enseignant_id?: unknown;
          peut_cm?: unknown;
          peut_td?: unknown;
          peut_tp?: unknown;
        }>;
      };

      const ctx = await loadTimetableContext();
      const mod = ctx.maps.modules.get(id);
      if (!mod) {
        return res.status(404).json({ error: `Module '${id}' introuvable.` });
      }
      if (req.user?.departement_id && mod.departement_id !== req.user.departement_id) {
        return res.status(403).json({ error: 'Accès refusé : autre département.' });
      }

      const rawEntries: Array<{
        enseignant_id: string;
        peut_cm?: boolean;
        peut_td?: boolean;
        peut_tp?: boolean;
      }> = [];

      if (Array.isArray(body.enseignants)) {
        for (const item of body.enseignants) {
          const tid = typeof item?.enseignant_id === 'string' ? item.enseignant_id.trim() : '';
          if (!tid) continue;
          rawEntries.push({
            enseignant_id: tid,
            peut_cm: typeof item.peut_cm === 'boolean' ? item.peut_cm : undefined,
            peut_td: typeof item.peut_td === 'boolean' ? item.peut_td : undefined,
            peut_tp: typeof item.peut_tp === 'boolean' ? item.peut_tp : undefined,
          });
        }
      } else if (Array.isArray(body.enseignant_ids)) {
        for (const x of body.enseignant_ids) {
          const tid = typeof x === 'string' ? x.trim() : '';
          if (tid) rawEntries.push({ enseignant_id: tid });
        }
      }

      const dedup = new Map<string, typeof rawEntries[number]>();
      for (const entry of rawEntries) {
        dedup.set(entry.enseignant_id, entry);
      }

      const now = new Date().toISOString();
      const newLinks: ModuleEnseignant[] = [];
      for (const entry of dedup.values()) {
        const teacher = ctx.maps.utilisateurs.get(entry.enseignant_id);
        if (!teacher || teacher.role !== ROLES.A2_ENSEIGNANT) {
          return res.status(400).json({ error: `Enseignant '${entry.enseignant_id}' invalide.` });
        }
        const canCm = Boolean(mod.has_cm ?? true) && canTeacherTeachSeanceType(teacher, 'CM').ok;
        const canTd = Boolean(mod.has_td ?? true) && canTeacherTeachSeanceType(teacher, 'TD').ok;
        const canTp = Boolean(mod.has_tp ?? false) && canTeacherTeachSeanceType(teacher, 'TP').ok;

        if (entry.peut_cm === true && !canCm) {
          return res.status(400).json({
            error: `${teacher.nom_complet} ne peut pas assurer le CM selon sa configuration de grade ou du module.`,
          });
        }

        newLinks.push({
          id: crypto.randomUUID(),
          module_id: id,
          enseignant_id: entry.enseignant_id,
          peut_cm: entry.peut_cm !== undefined ? entry.peut_cm && canCm : canCm,
          peut_td: entry.peut_td !== undefined ? entry.peut_td && canTd : canTd,
          peut_tp: entry.peut_tp !== undefined ? entry.peut_tp && canTp : canTp,
          created_at: now,
        });
      }

      if (isSupabaseActive() && supabaseAdmin) {
        await supabaseAdmin.from('module_enseignants').delete().eq('module_id', id);
        if (newLinks.length > 0) {
          const { error } = await supabaseAdmin.from('module_enseignants').insert(
            newLinks.map((l) => ({
              id: l.id,
              module_id: l.module_id,
              enseignant_id: l.enseignant_id,
              peut_cm: l.peut_cm,
              peut_td: l.peut_td,
              peut_tp: l.peut_tp,
            }))
          );
          if (error) return res.status(500).json({ error: error.message });
        }
        invalidateCache('table:module_enseignants');
      } else {
        store.module_enseignants = store.module_enseignants.filter((me) => me.module_id !== id);
        store.module_enseignants.push(...newLinks);
      }

      await logAudit({
        entiteType: 'MODULE',
        entiteId: id,
        action: 'UPDATE_MODULE_ENSEIGNANTS',
        acteurId: req.user?.id ?? null,
        details: { module_id: id, enseignant_ids: newLinks.map((l) => l.enseignant_id) },
      });

      return res.json({ module_id: id, module_enseignants: newLinks });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * PATCH /api/academic/teachers/:id/rank
 * Updates a department teacher's academic rank (PR, MCA, MCB, MAA, MAB, VACATAIRE)
 * and MAA CM exception flag.
 */
router.patch(
  '/teachers/:id/rank',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const body = (req.body ?? {}) as {
        grade?: unknown;
        statut_enseignant?: unknown;
        peut_assurer_cm_exception?: unknown;
      };

      const ctx = await loadTimetableContext();
      const teacher = ctx.maps.utilisateurs.get(id);
      if (!teacher || teacher.role !== ROLES.A2_ENSEIGNANT) {
        return res.status(404).json({ error: `Enseignant '${id}' introuvable.` });
      }
      if (
        req.user?.departement_id &&
        teacher.departement_id !== req.user.departement_id &&
        teacher.departement_secondaire_id !== req.user.departement_id
      ) {
        return res.status(403).json({ error: 'Accès refusé : cet enseignant appartient à un autre département.' });
      }

      const rawGrade =
        typeof body.grade === 'string' ? body.grade.trim().toUpperCase() : resolveTeacherRank(teacher);
      if (!VALID_GRADES.has(rawGrade as GradeEnseignant)) {
        return res.status(400).json({
          error: "Grade invalide. Valeurs autorisées : PR, MCA, MCB, MAA, MAB, VACATAIRE.",
        });
      }
      const nextGrade = rawGrade as GradeEnseignant;
      const nextStatut: StatutEnseignant =
        nextGrade === 'VACATAIRE'
          ? 'VACATAIRE'
          : typeof body.statut_enseignant === 'string' &&
              body.statut_enseignant.trim().toUpperCase() === 'VACATAIRE'
            ? 'VACATAIRE'
            : 'PERMANENT';
      const nextException =
        nextGrade === 'MAA'
          ? body.peut_assurer_cm_exception !== undefined
            ? Boolean(body.peut_assurer_cm_exception)
            : Boolean(teacher.peut_assurer_cm_exception)
          : false;

      const updatedTeacherObj = {
        ...teacher,
        grade: nextGrade,
        statut_enseignant: nextStatut,
        peut_assurer_cm_exception: nextException,
      };
      const canTeachCmAfter = canTeacherTeachSeanceType(updatedTeacherObj, 'CM').ok;

      if (isSupabaseActive() && supabaseAdmin) {
        const { error } = await supabaseAdmin
          .from('utilisateurs')
          .update({
            grade: nextGrade,
            statut_enseignant: nextStatut,
            peut_assurer_cm_exception: nextException,
          })
          .eq('id', id);
        if (error) return res.status(500).json({ error: error.message });

        const linkedMods = ctx.moduleEnseignants.filter((me) => me.enseignant_id === id);
        for (const link of linkedMods) {
          const modHasCm = Boolean(ctx.maps.modules.get(link.module_id)?.has_cm ?? true);
          await supabaseAdmin
            .from('module_enseignants')
            .update({ peut_cm: canTeachCmAfter && modHasCm })
            .eq('id', link.id);
        }
        invalidateCache('table:utilisateurs', 'table:module_enseignants');
      } else {
        const memUser = store.utilisateurs.find((u) => u.id === id);
        if (memUser) {
          memUser.grade = nextGrade;
          memUser.statut_enseignant = nextStatut;
          memUser.peut_assurer_cm_exception = nextException;
        }
        for (const link of store.module_enseignants) {
          if (link.enseignant_id === id) {
            const modHasCm = Boolean(ctx.maps.modules.get(link.module_id)?.has_cm ?? true);
            link.peut_cm = canTeachCmAfter && modHasCm;
          }
        }
      }

      await logAudit({
        entiteType: 'ENSEIGNANT',
        entiteId: id,
        action: 'UPDATE_TEACHER_RANK',
        acteurId: req.user?.id ?? null,
        details: {
          grade: nextGrade,
          statut_enseignant: nextStatut,
          peut_assurer_cm_exception: nextException,
        },
      });

      const rule = TEACHER_RANK_RULES[nextGrade];
      const allowedTypes = [...rule.allowedTypes];
      if (nextGrade === 'MAA' && nextException && !allowedTypes.includes('CM')) {
        allowedTypes.unshift('CM');
      }

      return res.json({
        teacher: {
          id,
          nom_complet: teacher.nom_complet,
          grade: nextGrade,
          statut_enseignant: nextStatut,
          peut_assurer_cm_exception: nextException,
          allowed_types: allowedTypes,
        },
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * GET /api/academic/teacher-module-requests
 * Lists N1 -> N2 Dean approval requests for changing which modules a teacher teaches.
 */
router.get(
  '/teacher-module-requests',
  authenticateJWT,
  requireRoleOrDelegated(
    'APPROVE_MODULE_REQUESTS',
    ROLES.N1_CHEF_DEPT,
    ROLES.N2_DOYEN,
    ROLES.N3_RECTORAT,
    ROLES.A2_ENSEIGNANT
  ),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ctx = await loadTimetableContext();
      const deptFilter = resolveDeptFilter(req);
      const raw = await fetchTeacherModuleRequestsRaw();
      const user = req.user!;

      const filtered = raw.filter((r) => {
        if (user.role === ROLES.A2_ENSEIGNANT) return r.enseignant_id === user.id;
        if (user.role === ROLES.N1_CHEF_DEPT && user.departement_id) {
          return r.departement_id === user.departement_id;
        }
        if (
          (user.role === ROLES.N2_DOYEN || user.role === ROLES.R2_ADJOINT) &&
          user.faculte_id
        ) {
          const dept = ctx.departements.find((d) => d.id === r.departement_id);
          if (dept?.faculte_id && dept.faculte_id !== user.faculte_id) return false;
        }
        if (deptFilter) return r.departement_id === deptFilter;
        return true;
      });

      return res.json({
        requests: filtered.map((r) => enrichTeacherModuleRequest(r, ctx)),
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/academic/teachers/:id/modules-request
 * N1_CHEF_DEPT proposes a set of modules for a teacher; requires N2_DOYEN approval before taking effect.
 */
router.post(
  '/teachers/:id/modules-request',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const { id: teacherId } = req.params;
      const body = (req.body ?? {}) as { module_ids?: unknown; motif?: unknown };
      const proposedIds = Array.isArray(body.module_ids)
        ? Array.from(
            new Set(
              body.module_ids.map((x) => (typeof x === 'string' ? x.trim() : '')).filter(Boolean)
            )
          )
        : [];
      const motif = typeof body.motif === 'string' && body.motif.trim() ? body.motif.trim() : null;

      const ctx = await loadTimetableContext();
      const teacher = ctx.maps.utilisateurs.get(teacherId);
      if (!teacher || teacher.role !== ROLES.A2_ENSEIGNANT) {
        return res.status(404).json({ error: `Enseignant '${teacherId}' introuvable.` });
      }

      const deptId = req.user?.departement_id ?? teacher.departement_id ?? '';
      if (!deptId) {
        return res.status(400).json({ error: 'Département introuvable.' });
      }
      if (
        req.user?.departement_id &&
        teacher.departement_id !== req.user.departement_id &&
        teacher.departement_secondaire_id !== req.user.departement_id
      ) {
        return res.status(403).json({ error: 'Accès refusé : enseignant d’un autre département.' });
      }

      for (const mid of proposedIds) {
        const mod = ctx.maps.modules.get(mid);
        if (!mod) {
          return res.status(404).json({ error: `Module '${mid}' introuvable.` });
        }
        if (mod.departement_id && mod.departement_id !== deptId) {
          return res.status(403).json({
            error: `Le module ${mod.code} appartient à un autre département.`,
          });
        }
      }

      const currentDeptModuleIds = Array.from(
        new Set(
          ctx.moduleEnseignants
            .filter((me) => {
              if (me.enseignant_id !== teacherId) return false;
              const mod = ctx.maps.modules.get(me.module_id);
              return !mod?.departement_id || mod.departement_id === deptId;
            })
            .map((me) => me.module_id)
        )
      );

      const sameSet =
        currentDeptModuleIds.length === proposedIds.length &&
        currentDeptModuleIds.every((mid) => proposedIds.includes(mid));
      if (sameSet) {
        return res.status(400).json({
          error: 'Aucun changement détecté par rapport aux modules actuels de cet enseignant.',
          reasonCode: 'NO_CHANGES_DETECTED',
        });
      }

      const now = new Date().toISOString();
      const existingPending = (await fetchTeacherModuleRequestsRaw()).find(
        (r) =>
          r.enseignant_id === teacherId &&
          r.departement_id === deptId &&
          r.statut === 'EN_ATTENTE_DOYEN'
      );

      let savedReq: DemandeAffectationModules;
      if (existingPending) {
        savedReq = {
          ...existingPending,
          module_ids_actuels: currentDeptModuleIds,
          module_ids_proposes: proposedIds,
          motif,
          propose_par: req.user!.id,
          updated_at: now,
        };
        if (isSupabaseActive() && supabaseAdmin) {
          const { error } = await supabaseAdmin
            .from('demandes_affectation_modules')
            .update({
              module_ids_actuels: savedReq.module_ids_actuels,
              module_ids_proposes: savedReq.module_ids_proposes,
              motif: savedReq.motif,
              propose_par: savedReq.propose_par,
              updated_at: now,
            })
            .eq('id', existingPending.id);
          if (error) return res.status(500).json({ error: error.message });
        } else {
          const idx = store.demandes_affectation_modules.findIndex(
            (r) => r.id === existingPending.id
          );
          if (idx >= 0) store.demandes_affectation_modules[idx] = savedReq;
        }
      } else {
        savedReq = {
          id: crypto.randomUUID(),
          departement_id: deptId,
          enseignant_id: teacherId,
          module_ids_actuels: currentDeptModuleIds,
          module_ids_proposes: proposedIds,
          statut: 'EN_ATTENTE_DOYEN',
          motif,
          commentaire_decision: null,
          propose_par: req.user!.id,
          valide_par: null,
          date_decision: null,
          created_at: now,
          updated_at: now,
        };
        if (isSupabaseActive() && supabaseAdmin) {
          const { error } = await supabaseAdmin
            .from('demandes_affectation_modules')
            .insert(savedReq);
          if (error) return res.status(500).json({ error: error.message });
        } else {
          store.demandes_affectation_modules.push(savedReq);
        }
      }

      // Notify Dean (N2_DOYEN)
      const dept = ctx.departements.find((d) => d.id === deptId);
      const deans = ctx.utilisateurs.filter(
        (u) =>
          u.role === ROLES.N2_DOYEN &&
          (!dept?.faculte_id || !u.faculte_id || u.faculte_id === dept.faculte_id)
      );
      const proposedCodes = proposedIds
        .map((mid) => ctx.maps.modules.get(mid)?.code ?? mid)
        .join(', ');
      for (const dean of deans) {
        await createNotification({
          destinataire_id: dean.id,
          titre: `Validation requise : modules de ${teacher.nom_complet}`,
          message: `Le chef du département ${dept?.code ?? ''} propose les modules [${proposedCodes || 'Aucun'}] pour ${teacher.nom_complet}.${motif ? ` Motif : ${motif}` : ''}`,
          type: 'VALIDATION_MODULES_DOYEN',
          severite: 'WARNING',
          lien_action: '/portal?tab=wishes',
          metadata: { request_id: savedReq.id, enseignant_id: teacherId },
        });
      }

      await logAudit({
        entiteType: 'DEMANDE_AFFECTATION_MODULES',
        entiteId: savedReq.id,
        action: 'PROPOSE_TEACHER_MODULES',
        acteurId: req.user!.id,
        details: {
          enseignant_id: teacherId,
          module_ids_actuels: currentDeptModuleIds,
          module_ids_proposes: proposedIds,
          motif,
        },
      });

      return res.status(existingPending ? 200 : 201).json({
        request: enrichTeacherModuleRequest(savedReq, ctx),
        notifiedDeansCount: deans.length,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * PATCH /api/academic/teacher-module-requests/:requestId/decision
 * N2_DOYEN approves or refuses a department head's request to change a teacher's modules.
 */
router.patch(
  '/teacher-module-requests/:requestId/decision',
  authenticateJWT,
  requireRoleOrDelegated('APPROVE_MODULE_REQUESTS', ROLES.N2_DOYEN),
  async (req: Request<{ requestId: string }>, res: Response, next: NextFunction) => {
    try {
      const { requestId } = req.params;
      const body = (req.body ?? {}) as {
        statut?: unknown;
        commentaire_decision?: unknown;
      };
      const rawStatut = typeof body.statut === 'string' ? body.statut.trim().toUpperCase() : '';
      if (rawStatut !== 'APPROUVEE' && rawStatut !== 'REFUSEE') {
        return res.status(400).json({
          error: "statut doit être 'APPROUVEE' ou 'REFUSEE'.",
        });
      }
      const statut = rawStatut as 'APPROUVEE' | 'REFUSEE';
      const commentaire =
        typeof body.commentaire_decision === 'string' && body.commentaire_decision.trim()
          ? body.commentaire_decision.trim()
          : null;

      const ctx = await loadTimetableContext();
      const allReqs = await fetchTeacherModuleRequestsRaw();
      const target = allReqs.find((r) => r.id === requestId);
      if (!target) {
        return res.status(404).json({ error: `Demande '${requestId}' introuvable.` });
      }
      if (target.statut !== 'EN_ATTENTE_DOYEN') {
        return res.status(409).json({
          error: `Cette demande a déjà été traitée (${target.statut}).`,
        });
      }

      const dept = ctx.departements.find((d) => d.id === target.departement_id);
      if (
        req.user?.faculte_id &&
        dept?.faculte_id &&
        dept.faculte_id !== req.user.faculte_id
      ) {
        return res.status(403).json({
          error: 'Accès refusé : cette demande concerne une autre faculté.',
        });
      }

      const teacher = ctx.maps.utilisateurs.get(target.enseignant_id);
      if (!teacher) {
        return res.status(404).json({ error: 'Enseignant introuvable.' });
      }

      const now = new Date().toISOString();

      if (statut === 'APPROUVEE') {
        const deptModuleIds = new Set(
          ctx.modules
            .filter((m) => !m.departement_id || m.departement_id === target.departement_id)
            .map((m) => m.id)
        );
        const proposedSet = new Set(target.module_ids_proposes);

        const existingDeptLinks = ctx.moduleEnseignants.filter(
          (me) => me.enseignant_id === target.enseignant_id && deptModuleIds.has(me.module_id)
        );
        const linksToDelete = existingDeptLinks.filter((me) => !proposedSet.has(me.module_id));
        const existingKeptModuleIds = new Set(
          existingDeptLinks
            .filter((me) => proposedSet.has(me.module_id))
            .map((me) => me.module_id)
        );

        const linksToAdd: ModuleEnseignant[] = [];
        for (const modId of target.module_ids_proposes) {
          if (existingKeptModuleIds.has(modId)) continue;
          const mod = ctx.maps.modules.get(modId);
          if (!mod) continue;
          linksToAdd.push({
            id: crypto.randomUUID(),
            module_id: modId,
            enseignant_id: target.enseignant_id,
            peut_cm: Boolean(mod.has_cm ?? true) && canTeacherTeachSeanceType(teacher, 'CM').ok,
            peut_td: Boolean(mod.has_td ?? true) && canTeacherTeachSeanceType(teacher, 'TD').ok,
            peut_tp: Boolean(mod.has_tp ?? false) && canTeacherTeachSeanceType(teacher, 'TP').ok,
            created_at: now,
          });
        }

        if (isSupabaseActive() && supabaseAdmin) {
          if (linksToDelete.length > 0) {
            await supabaseAdmin
              .from('module_enseignants')
              .delete()
              .in(
                'id',
                linksToDelete.map((l) => l.id)
              );
          }
          if (linksToAdd.length > 0) {
            await supabaseAdmin.from('module_enseignants').insert(
              linksToAdd.map((l) => ({
                id: l.id,
                module_id: l.module_id,
                enseignant_id: l.enseignant_id,
                peut_cm: l.peut_cm,
                peut_td: l.peut_td,
                peut_tp: l.peut_tp,
              }))
            );
          }
          invalidateCache('table:module_enseignants');
        } else {
          const deleteIds = new Set(linksToDelete.map((l) => l.id));
          store.module_enseignants = store.module_enseignants.filter((me) => !deleteIds.has(me.id));
          store.module_enseignants.push(...linksToAdd);
        }
      }

      const updatedReq: DemandeAffectationModules = {
        ...target,
        statut,
        commentaire_decision: commentaire,
        valide_par: req.user!.id,
        date_decision: now,
        updated_at: now,
      };

      if (isSupabaseActive() && supabaseAdmin) {
        const { error } = await supabaseAdmin
          .from('demandes_affectation_modules')
          .update({
            statut,
            commentaire_decision: commentaire,
            valide_par: req.user!.id,
            date_decision: now,
            updated_at: now,
          })
          .eq('id', requestId);
        if (error) return res.status(500).json({ error: error.message });
      } else {
        const idx = store.demandes_affectation_modules.findIndex((r) => r.id === requestId);
        if (idx >= 0) store.demandes_affectation_modules[idx] = updatedReq;
      }

      const modCodes = target.module_ids_proposes
        .map((mid) => ctx.maps.modules.get(mid)?.code ?? mid)
        .join(', ');

      // Notify Chef de Département (N1)
      await createNotification({
        destinataire_id: target.propose_par,
        titre:
          statut === 'APPROUVEE'
            ? `Modules approuvés par le Doyen : ${teacher.nom_complet}`
            : `Modules refusés par le Doyen : ${teacher.nom_complet}`,
        message:
          statut === 'APPROUVEE'
            ? `Le Doyen a validé la nouvelle liste de modules [${modCodes || 'Aucun'}] pour ${teacher.nom_complet}.`
            : `Le Doyen a refusé la proposition pour ${teacher.nom_complet}.${commentaire ? ` Motif : ${commentaire}` : ''}`,
        type: 'DECISION_MODULES_DOYEN',
        severite: statut === 'APPROUVEE' ? 'INFO' : 'WARNING',
        lien_action: '/portal?tab=timetable',
        metadata: { request_id: updatedReq.id, statut },
      });

      // Notify Teacher if approved
      if (statut === 'APPROUVEE') {
        await createNotification({
          destinataire_id: teacher.id,
          titre: 'Mise à jour de vos modules enseignés',
          message: `Le Doyen a approuvé vos modules assignés : ${modCodes || 'Aucun'}.`,
          type: 'DECISION_MODULES_DOYEN',
          severite: 'INFO',
          lien_action: '/portal?tab=wishes',
          metadata: { request_id: updatedReq.id },
        });
      }

      await logAudit({
        entiteType: 'DEMANDE_AFFECTATION_MODULES',
        entiteId: updatedReq.id,
        action: statut === 'APPROUVEE' ? 'APPROVE_TEACHER_MODULES' : 'REFUSE_TEACHER_MODULES',
        acteurId: req.user!.id,
        details: {
          enseignant_id: target.enseignant_id,
          module_ids_proposes: target.module_ids_proposes,
          commentaire_decision: commentaire,
        },
      });

      const refreshedCtx = await loadTimetableContext();
      return res.json({
        request: enrichTeacherModuleRequest(updatedReq, refreshedCtx),
      });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
