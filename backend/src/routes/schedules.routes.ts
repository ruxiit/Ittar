import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { isSupabaseConfigured, supabaseAdmin } from '../../config/supabase.js';
import store, { isSupabaseActive, ROLES } from '../data/store.js';
import {
  authenticateJWT,
  requireRoleOrDelegated,
} from '../middleware/auth.middleware.js';
import { logAudit } from '../services/audit.service.js';
import {
  DEFAULT_EXAM_TIME_SLOTS,
  solveExamSchedule,
  validateExamScheduleEntries,
  type ExamAmphiInput,
  type ExamClassInput,
  type ExamGeneratorInput,
  type ExamModuleInput,
  type ExamProfessorInput,
} from '../services/exam-scheduler.service.js';
import { nextValidExamDate } from '../services/exam-cadence.service.js';
import type {
  ExamPatternWeights,
  ExamScheduleEntry,
  ExamSchedulingMode,
  SavedExamSchedule,
} from '../types/domain.js';

const router = Router();

function resolveDeptIdForUser(req: Request): string {
  const queryDept =
    typeof req.query.departement_id === 'string' && req.query.departement_id.trim()
      ? req.query.departement_id.trim()
      : '';
  const bodyDept =
    typeof req.body?.departement_id === 'string' && req.body.departement_id.trim()
      ? req.body.departement_id.trim()
      : '';
  if (req.user?.role === ROLES.N1_CHEF_DEPT && req.user.departement_id) {
    return req.user.departement_id;
  }
  return bodyDept || queryDept || req.user?.departement_id || store.departements[0]?.id || '';
}

function buildExamContextForDepartment(deptId: string): {
  professors: ExamProfessorInput[];
  classes: ExamClassInput[];
  modules: ExamModuleInput[];
  amphitheatres: ExamAmphiInput[];
} {
  const allocatedRoomCodes = new Set(
    store.attributions_salles
      .filter((a) => !deptId || a.departement_id === deptId)
      .map((a) => a.salle_code.toUpperCase())
  );

  // Amphitheatres (plus large rooms if needed) allocated to the department
  const deptRooms = store.salles.filter((s) => {
    if (s.statut === 'MAINTENANCE' || s.statut_r13 === 'MAINTENANCE') return false;
    if (allocatedRoomCodes.size > 0 && !allocatedRoomCodes.has(s.code.toUpperCase())) {
      return false;
    }
    return s.type === 'AMPHI' || s.capacite >= 40;
  });

  const sortedRooms = [...deptRooms].sort((a, b) => {
    const aAmphi = a.type === 'AMPHI' ? 0 : 1;
    const bAmphi = b.type === 'AMPHI' ? 0 : 1;
    if (aAmphi !== bAmphi) return aAmphi - bAmphi;
    return b.capacite - a.capacite;
  });

  const amphitheatres: ExamAmphiInput[] = sortedRooms.map((s) => ({
    id: s.code,
    name: `${s.code} — ${s.nom}`,
    capacity: s.capacite,
    unavailableDates: [...(s.unavailableDates ?? [])],
  }));

  const amphiOnly = sortedRooms.filter((s) => s.type === 'AMPHI');
  const defaultRoomPool = amphiOnly.length > 0 ? amphiOnly : sortedRooms;

  const deptSections = store.sections.filter((s) => !deptId || s.departement_id === deptId);
  const classes: ExamClassInput[] = deptSections.map((sec, idx) => {
    const secGroups = store.groupes.filter((g) => g.section_id === sec.id);
    const enrolledCount = store.etudiant_groupes.filter((eg) =>
      secGroups.some((g) => g.id === eg.groupe_id)
    ).length;
    const fallbackCapSum = secGroups.reduce((sum, g) => sum + (g.effectif_max || 30), 0);
    const studentCount = sec.studentCount ?? (enrolledCount > 0 ? enrolledCount : Math.min(140, fallbackCapSum || 60));
    const defaultRoom = defaultRoomPool[idx % Math.max(1, defaultRoomPool.length)];
    return {
      id: sec.id,
      name: `${sec.code} (${sec.niveau})`,
      studentCount,
      defaultAmphiId: sec.defaultAmphiId ?? defaultRoom?.code ?? null,
    };
  });

  const teachers = store.utilisateurs.filter(
    (u) =>
      u.role === ROLES.A2_ENSEIGNANT &&
      (!deptId || u.departement_id === deptId || u.departement_secondaire_id === deptId)
  );
  const professors: ExamProfessorInput[] = teachers.map((t) => ({
    id: t.id,
    name: t.nom_complet,
    codeOrEmail: t.email,
    unavailableDates: [...(t.unavailableDates ?? [])],
  }));
  const profIds = new Set(professors.map((p) => p.id));

  const deptModules = store.modules.filter((m) => !deptId || m.departement_id === deptId);
  const modules: ExamModuleInput[] = [];

  for (let i = 0; i < deptModules.length; i += 1) {
    const mod = deptModules[i];
    const matchingClass =
      classes.find((c) => {
        const sec = deptSections.find((s) => s.id === c.id);
        return sec?.niveau === mod.niveau;
      }) ?? classes[i % Math.max(1, classes.length)];
    if (!matchingClass) continue;

    const assignedLink = store.module_enseignants.find((me) => me.module_id === mod.id);
    const candidateProfId =
      (mod.responsable_id && profIds.has(mod.responsable_id) && mod.responsable_id) ||
      (mod.enseignant_id && profIds.has(mod.enseignant_id) && mod.enseignant_id) ||
      (assignedLink && profIds.has(assignedLink.enseignant_id) && assignedLink.enseignant_id) ||
      professors[i % Math.max(1, professors.length)]?.id;
    if (!candidateProfId) continue;

    modules.push({
      id: mod.id,
      code: mod.code,
      name: mod.nom ?? mod.intitule ?? mod.code,
      professorId: candidateProfId,
      classId: matchingClass.id,
      durationMinutes: mod.durationMinutes ?? 90,
      requiredAmphiId: mod.requiredAmphiId ?? null,
    });
  }

  return { professors, classes, modules, amphitheatres };
}

function ensureDefaultExamSchedules(): void {
  if (store.exam_schedules.length > 0) return;
  const primaryDept = store.departements[0];
  if (!primaryDept) return;

  const ctx = buildExamContextForDepartment(primaryDept.id);
  if (ctx.modules.length === 0 || ctx.amphitheatres.length === 0) return;

  const rawStart =
    store.calendrier_universitaire.periode_emd_debut || '2026-12-19';
  const startDate = nextValidExamDate(rawStart, true);
  const holidays = (store.calendrier_universitaire.jours_feries ?? []).map((h) => h.date);

  const solved = solveExamSchedule({
    professors: ctx.professors,
    classes: ctx.classes,
    modules: ctx.modules,
    amphitheatres: ctx.amphitheatres,
    config: {
      startDate,
      includeSaturday: true,
      maxExamsPerClassPerDay: 1,
      keepBlocksContiguous: true,
      schedulingMode: 'EVERY_TWO_DAYS',
      timeSlots: [...DEFAULT_EXAM_TIME_SLOTS],
      holidays,
      seed: 101,
    },
  });

  if (!solved.ok) return;

  store.exam_schedules.push({
    id: crypto.randomUUID(),
    departement_id: primaryDept.id,
    title: `Planning EMD ${primaryDept.code} — Semestre 1`,
    semestre: 'S5',
    startDate,
    includeSaturday: true,
    maxExamsPerClassPerDay: 1,
    keepBlocksContiguous: true,
    schedulingMode: 'EVERY_TWO_DAYS',
    timeSlots: [...DEFAULT_EXAM_TIME_SLOTS],
    seed: solved.seed,
    qualityScore: solved.qualityScore,
    entries: solved.entries,
    createdBy: store.utilisateurs.find((u) => u.role === ROLES.N1_CHEF_DEPT)?.id ?? 'system',
    created_at: new Date().toISOString(),
  });
}

/**
 * GET /api/schedules/context
 * Returns professors, cohorts, modules, amphitheatres, and saved schedules for Exam Generation.
 */
router.get(
  '/context',
  authenticateJWT,
  requireRoleOrDelegated('MANAGE_EXAM_SCHEDULES', ROLES.N1_CHEF_DEPT, ROLES.N2_DOYEN),
  (req: Request, res: Response) => {
    ensureDefaultExamSchedules();
    const deptId = resolveDeptIdForUser(req);
    const ctx = buildExamContextForDepartment(deptId);
    const rawStart =
      store.calendrier_universitaire.periode_emd_debut ||
      new Date().toISOString().slice(0, 10);
    const defaultStartDate = nextValidExamDate(rawStart, true);

    const savedSchedules = store.exam_schedules.filter(
      (s) => !deptId || s.departement_id === deptId
    );

    res.json({
      departement_id: deptId,
      defaultStartDate,
      defaultTimeSlots: [...DEFAULT_EXAM_TIME_SLOTS],
      holidays: (store.calendrier_universitaire.jours_feries ?? []).map((h) => h.date),
      ...ctx,
      savedSchedules,
    });
  }
);

/**
 * GET /api/schedules
 * Lists saved exam schedules scoped by role (including A1_ETUDIANT & A2_ENSEIGNANT).
 */
router.get(
  '/',
  authenticateJWT,
  requireRoleOrDelegated(
    ['MANAGE_EXAM_SCHEDULES', 'VIEW_DASHBOARDS_PDF', 'UNLOCK_TIMETABLE'],
    ROLES.A1_ETUDIANT,
    ROLES.A2_ENSEIGNANT,
    ROLES.A3_ATS,
    ROLES.N1_CHEF_DEPT,
    ROLES.N2_DOYEN,
    ROLES.N3_RECTORAT
  ),
  (req: Request, res: Response) => {
    ensureDefaultExamSchedules();
    const user = req.user!;
    const deptId = resolveDeptIdForUser(req);
    const ctx = buildExamContextForDepartment(deptId);
    const rawStart =
      store.calendrier_universitaire.periode_emd_debut ||
      new Date().toISOString().slice(0, 10);
    const defaultStartDate = nextValidExamDate(rawStart, true);

    const baseList =
      user.role === ROLES.N2_DOYEN ||
      user.role === ROLES.N3_RECTORAT ||
      user.role === ROLES.R2_ADJOINT
        ? store.exam_schedules
        : store.exam_schedules.filter((s) => !deptId || s.departement_id === deptId);

    const schedules = baseList.map((sch) => {
      if (user.role === ROLES.A1_ETUDIANT) {
        const studentGroupSet = new Set(user.group_ids ?? []);
        const studentSectionIds = new Set(
          store.groupes
            .filter((g) => studentGroupSet.has(g.id) && g.section_id)
            .map((g) => g.section_id)
        );
        if (studentSectionIds.size > 0) {
          const matching = sch.entries.filter((e) => studentSectionIds.has(e.classId));
          if (matching.length > 0) {
            return { ...sch, entries: matching };
          }
        }
      }
      return sch;
    });

    res.json({
      departement_id: deptId,
      defaultStartDate,
      defaultTimeSlots: [...DEFAULT_EXAM_TIME_SLOTS],
      holidays: (store.calendrier_universitaire.jours_feries ?? []).map((h) => h.date),
      ...ctx,
      schedules,
    });
  }
);

/**
 * POST /api/schedules/generate
 * Runs the CSP backtracking exam scheduler in dry-run preview mode.
 */
router.post(
  '/generate',
  authenticateJWT,
  requireRoleOrDelegated('MANAGE_EXAM_SCHEDULES', ROLES.N1_CHEF_DEPT, ROLES.N2_DOYEN),
  (req: Request, res: Response, next: NextFunction) => {
    try {
      const deptId = resolveDeptIdForUser(req);
      const ctx = buildExamContextForDepartment(deptId);
      const body = (req.body ?? {}) as Record<string, unknown>;

      const professors = Array.isArray(body.professors)
        ? (body.professors as ExamProfessorInput[])
        : ctx.professors;
      const classes = Array.isArray(body.classes)
        ? (body.classes as ExamClassInput[])
        : ctx.classes;
      const modules = Array.isArray(body.modules)
        ? (body.modules as ExamModuleInput[])
        : ctx.modules;
      const amphitheatres = Array.isArray(body.amphitheatres)
        ? (body.amphitheatres as ExamAmphiInput[])
        : ctx.amphitheatres;

      const rawConfig = (body.config ?? body) as Record<string, unknown>;
      const startDate =
        typeof rawConfig.startDate === 'string' && rawConfig.startDate.trim()
          ? rawConfig.startDate.trim().slice(0, 10)
          : nextValidExamDate(
              store.calendrier_universitaire.periode_emd_debut ||
                new Date().toISOString().slice(0, 10),
              true
            );

      const schedulingMode = (
        typeof rawConfig.schedulingMode === 'string' && rawConfig.schedulingMode.trim()
          ? rawConfig.schedulingMode.trim().toUpperCase()
          : 'DAY_BY_DAY'
      ) as ExamSchedulingMode;

      const generatorInput: ExamGeneratorInput = {
        professors,
        classes,
        modules,
        amphitheatres,
        config: {
          startDate,
          includeSaturday:
            typeof rawConfig.includeSaturday === 'boolean' ? rawConfig.includeSaturday : true,
          maxExamsPerClassPerDay:
            typeof rawConfig.maxExamsPerClassPerDay === 'number'
              ? rawConfig.maxExamsPerClassPerDay
              : 1,
          keepBlocksContiguous:
            typeof rawConfig.keepBlocksContiguous === 'boolean'
              ? rawConfig.keepBlocksContiguous
              : true,
          blockRestDays:
            typeof rawConfig.blockRestDays === 'number' ? rawConfig.blockRestDays : 1,
          schedulingMode,
          patternWeights:
            rawConfig.patternWeights && typeof rawConfig.patternWeights === 'object'
              ? (rawConfig.patternWeights as ExamPatternWeights)
              : undefined,
          timeSlots: Array.isArray(rawConfig.timeSlots)
            ? (rawConfig.timeSlots as string[])
            : [...DEFAULT_EXAM_TIME_SLOTS],
          seed:
            typeof rawConfig.seed === 'number' && Number.isFinite(rawConfig.seed)
              ? rawConfig.seed
              : Math.floor(Math.random() * 1_000_000) + 1,
          candidateRuns:
            typeof rawConfig.candidateRuns === 'number' ? rawConfig.candidateRuns : undefined,
          holidays: Array.isArray(rawConfig.holidays)
            ? (rawConfig.holidays as string[])
            : (store.calendrier_universitaire.jours_feries ?? []).map((h) => h.date),
        },
      };

      const result = solveExamSchedule(generatorInput);
      if (!result.ok) {
        return res.status(422).json(result);
      }
      return res.json(result);
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/schedules/validate-swap
 * Validates manual slot/date/amphitheatre adjustments before persisting.
 */
router.post(
  '/validate-swap',
  authenticateJWT,
  requireRoleOrDelegated('MANAGE_EXAM_SCHEDULES', ROLES.N1_CHEF_DEPT, ROLES.N2_DOYEN),
  (req: Request, res: Response, next: NextFunction) => {
    try {
      const deptId = resolveDeptIdForUser(req);
      const ctx = buildExamContextForDepartment(deptId);
      const body = (req.body ?? {}) as Record<string, unknown>;

      const entries = Array.isArray(body.entries) ? (body.entries as ExamScheduleEntry[]) : [];
      const professors = Array.isArray(body.professors)
        ? (body.professors as ExamProfessorInput[])
        : ctx.professors;
      const classes = Array.isArray(body.classes)
        ? (body.classes as ExamClassInput[])
        : ctx.classes;
      const amphitheatres = Array.isArray(body.amphitheatres)
        ? (body.amphitheatres as ExamAmphiInput[])
        : ctx.amphitheatres;
      const maxExamsPerClassPerDay =
        typeof body.maxExamsPerClassPerDay === 'number' ? body.maxExamsPerClassPerDay : 1;

      const check = validateExamScheduleEntries({
        entries,
        professors,
        classes,
        amphitheatres,
        maxExamsPerClassPerDay,
      });

      if (!check.valid) {
        return res.status(409).json(check);
      }
      return res.json(check);
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/schedules/save
 * Validates and persists an approved exam schedule.
 */
router.post(
  '/save',
  authenticateJWT,
  requireRoleOrDelegated('MANAGE_EXAM_SCHEDULES', ROLES.N1_CHEF_DEPT, ROLES.N2_DOYEN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const deptId = resolveDeptIdForUser(req);
      const ctx = buildExamContextForDepartment(deptId);
      const body = (req.body ?? {}) as Record<string, unknown>;

      const entries = Array.isArray(body.entries) ? (body.entries as ExamScheduleEntry[]) : [];
      if (entries.length === 0) {
        return res.status(400).json({ error: 'Exam schedule entries cannot be empty.' });
      }

      const professors = Array.isArray(body.professors)
        ? (body.professors as ExamProfessorInput[])
        : ctx.professors;
      const classes = Array.isArray(body.classes)
        ? (body.classes as ExamClassInput[])
        : ctx.classes;
      const amphitheatres = Array.isArray(body.amphitheatres)
        ? (body.amphitheatres as ExamAmphiInput[])
        : ctx.amphitheatres;
      const maxExamsPerClassPerDay =
        typeof body.maxExamsPerClassPerDay === 'number' ? body.maxExamsPerClassPerDay : 1;

      const check = validateExamScheduleEntries({
        entries,
        professors,
        classes,
        amphitheatres,
        maxExamsPerClassPerDay,
      });
      if (!check.valid) {
        return res.status(409).json({
          error: 'Schedule contains conflicts and cannot be saved.',
          conflicts: check.conflicts,
        });
      }

      const schedule: SavedExamSchedule = {
        id: crypto.randomUUID(),
        departement_id: deptId,
        title:
          typeof body.title === 'string' && body.title.trim()
            ? body.title.trim()
            : `Planning EMD — ${new Date().toISOString().slice(0, 10)}`,
        semestre: typeof body.semestre === 'string' ? body.semestre : null,
        startDate:
          typeof body.startDate === 'string' && body.startDate.trim()
            ? body.startDate.trim().slice(0, 10)
            : entries[0].date,
        includeSaturday:
          typeof body.includeSaturday === 'boolean' ? body.includeSaturday : true,
        maxExamsPerClassPerDay,
        keepBlocksContiguous:
          typeof body.keepBlocksContiguous === 'boolean' ? body.keepBlocksContiguous : true,
        schedulingMode: (
          typeof body.schedulingMode === 'string' ? body.schedulingMode : 'DAY_BY_DAY'
        ) as ExamSchedulingMode,
        patternWeights:
          body.patternWeights && typeof body.patternWeights === 'object'
            ? (body.patternWeights as ExamPatternWeights)
            : undefined,
        timeSlots: Array.isArray(body.timeSlots)
          ? (body.timeSlots as string[])
          : [...DEFAULT_EXAM_TIME_SLOTS],
        seed: typeof body.seed === 'number' ? body.seed : 1,
        qualityScore: typeof body.qualityScore === 'number' ? body.qualityScore : 100,
        entries,
        createdBy: req.user!.id,
        created_at: new Date().toISOString(),
      };

      store.exam_schedules.unshift(schedule);

      if (isSupabaseActive() && isSupabaseConfigured() && supabaseAdmin) {
        try {
          await supabaseAdmin.from('exam_schedules').insert({
            id: schedule.id,
            departement_id: schedule.departement_id,
            title: schedule.title,
            semestre: schedule.semestre,
            start_date: schedule.startDate,
            include_saturday: schedule.includeSaturday,
            max_exams_per_class_per_day: schedule.maxExamsPerClassPerDay,
            keep_blocks_contiguous: schedule.keepBlocksContiguous,
            scheduling_mode: schedule.schedulingMode,
            pattern_weights: schedule.patternWeights ?? null,
            time_slots: schedule.timeSlots,
            seed: schedule.seed,
            quality_score: schedule.qualityScore,
            entries: schedule.entries,
            created_by: schedule.createdBy,
            created_at: schedule.created_at,
          });
        } catch (supaErr) {
          console.warn('[Schedules] Supabase insert fallback to memory:', supaErr);
        }
      }

      await logAudit({
        entiteType: 'EXAM_SCHEDULE',
        entiteId: schedule.id,
        action: 'SAVE_EXAM_SCHEDULE',
        acteurId: req.user!.id,
        details: {
          title: schedule.title,
          examsCount: entries.length,
          schedulingMode: schedule.schedulingMode,
          qualityScore: schedule.qualityScore,
        },
      });

      return res.status(201).json({ schedule });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
