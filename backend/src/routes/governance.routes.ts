import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { parseSlotToMinutes } from '../config/timetable.constants.js';
import store, { ROLES } from '../data/store.js';
import {
  authenticateJWT,
  requireRole,
  requireRoleOrDelegated,
} from '../middleware/auth.middleware.js';
import { logAudit } from '../services/audit.service.js';
import { buildStudentLmdProgression, type LmdProgressionResult } from '../services/lmd-progression.service.js';
import { getDeptParams } from '../services/wishes.service.js';
import type { CreneauGrille, GrilleHoraire, ParametreDepartement } from '../types/domain.js';

const router = Router();

function timeToMinutes(hhmm: string): number | null {
  const m = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

/**
 * C-01 / RG-19: Read University Calendar (visible to all authenticated roles).
 */
router.get('/calendar', authenticateJWT, (_req: Request, res: Response) => {
  res.json({ calendar: store.calendrier_universitaire });
});

/**
 * C-01 / RG-19: Update University Calendar (N3_RECTORAT only).
 */
router.put(
  '/calendar',
  authenticateJWT,
  requireRole(ROLES.N3_RECTORAT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const avant = { ...store.calendrier_universitaire };
      const cal = store.calendrier_universitaire;

      if (typeof body.semestre_1_debut === 'string' && body.semestre_1_debut.trim()) {
        cal.semestre_1_debut = body.semestre_1_debut.trim().slice(0, 10);
      }
      if (typeof body.semestre_1_fin === 'string' && body.semestre_1_fin.trim()) {
        cal.semestre_1_fin = body.semestre_1_fin.trim().slice(0, 10);
      }
      if (typeof body.semestre_2_debut === 'string') {
        cal.semestre_2_debut = body.semestre_2_debut.trim().slice(0, 10) || null;
      }
      if (typeof body.semestre_2_fin === 'string') {
        cal.semestre_2_fin = body.semestre_2_fin.trim().slice(0, 10) || null;
      }
      if (typeof body.ramadan_debut === 'string') {
        cal.ramadan_debut = body.ramadan_debut.trim().slice(0, 10) || null;
      }
      if (typeof body.ramadan_fin === 'string') {
        cal.ramadan_fin = body.ramadan_fin.trim().slice(0, 10) || null;
      }
      if (typeof body.periode_emd_debut === 'string') {
        cal.periode_emd_debut = body.periode_emd_debut.trim().slice(0, 10) || null;
      }
      if (typeof body.periode_emd_fin === 'string') {
        cal.periode_emd_fin = body.periode_emd_fin.trim().slice(0, 10) || null;
      }
      if (Array.isArray(body.jours_feries)) {
        cal.jours_feries = body.jours_feries
          .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
          .map((x) => ({
            date: String(x.date ?? '').slice(0, 10),
            label: String(x.label ?? 'Jour férié').trim(),
          }))
          .filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.date));
      }
      if (Array.isArray(body.vacances)) {
        cal.vacances = body.vacances
          .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
          .map((x) => ({
            debut: String(x.debut ?? '').slice(0, 10),
            fin: String(x.fin ?? '').slice(0, 10),
            label: String(x.label ?? 'Vacances').trim(),
          }))
          .filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.debut) && /^\d{4}-\d{2}-\d{2}$/.test(x.fin));
      }

      cal.saisi_par = req.user!.id;
      cal.updated_at = new Date().toISOString();

      await logAudit({
        entiteType: 'CALENDRIER_UNIVERSITAIRE',
        entiteId: cal.id,
        action: 'UPDATE_CALENDAR',
        acteurId: req.user!.id,
        avant,
        apres: { ...cal },
        motif: typeof body.motif === 'string' ? body.motif.trim() : 'Mise à jour calendrier universitaire',
      });

      return res.json({ calendar: cal });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * C-02 / RG-05: List room allocations for faculty/department.
 */
router.get(
  '/room-allocations',
  authenticateJWT,
  requireRoleOrDelegated(
    ['ALLOCATE_ROOMS', 'VIEW_DASHBOARDS_PDF'],
    ROLES.A3_ATS,
    ROLES.N1_CHEF_DEPT,
    ROLES.N2_DOYEN,
    ROLES.N3_RECTORAT
  ),
  (req: Request, res: Response) => {
    const deptFilter =
      typeof req.query.departement_id === 'string' && req.query.departement_id.trim()
        ? req.query.departement_id.trim()
        : null;

    const allocations = deptFilter
      ? store.attributions_salles.filter((a) => a.departement_id === deptFilter)
      : store.attributions_salles;

    return res.json({
      allocations,
      salles: store.salles,
      departements: store.departements,
    });
  }
);

/**
 * C-02 / RG-05: N1_CHEF_DEPT (own dept) & N2_DOYEN / delegated R2_ADJOINT allocate/unallocate rooms.
 */
router.put(
  '/room-allocations',
  authenticateJWT,
  requireRoleOrDelegated('ALLOCATE_ROOMS', ROLES.N1_CHEF_DEPT, ROLES.N2_DOYEN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = (req.body ?? {}) as {
        departement_id?: unknown;
        salle_codes?: unknown;
        semestre?: unknown;
        motif?: unknown;
      };
      const departementId = typeof body.departement_id === 'string' ? body.departement_id.trim() : '';
      const semestre = typeof body.semestre === 'string' && body.semestre.trim() ? body.semestre.trim() : 'S5';
      const salleCodes = Array.isArray(body.salle_codes)
        ? Array.from(new Set(body.salle_codes.map((x) => String(x).trim().toUpperCase()).filter(Boolean)))
        : [];

      const dept = store.departements.find((d) => d.id === departementId);
      if (!dept) return res.status(404).json({ error: 'Département introuvable' });
      if (req.user!.faculte_id && dept.faculte_id !== req.user!.faculte_id) {
        return res.status(403).json({ error: 'Accès refusé : autre faculté' });
      }
      if (
        req.user!.role === ROLES.N1_CHEF_DEPT &&
        req.user!.departement_id &&
        req.user!.departement_id !== departementId
      ) {
        return res.status(403).json({ error: 'Accès refusé : autre département' });
      }

      const avant = store.attributions_salles
        .filter((a) => a.departement_id === departementId && a.semestre === semestre)
        .map((a) => a.salle_code);

      store.attributions_salles = store.attributions_salles.filter(
        (a) => !(a.departement_id === departementId && a.semestre === semestre)
      );

      const nowIso = new Date().toISOString();
      const created = salleCodes.map((code) => ({
        id: crypto.randomUUID(),
        salle_code: code,
        departement_id: departementId,
        semestre,
        annee_universitaire: '2026-2027',
        attribuee_par: req.user!.id,
        created_at: nowIso,
      }));
      store.attributions_salles.push(...created);

      await logAudit({
        entiteType: 'ATTRIBUTION_SALLE',
        entiteId: departementId,
        action: 'UPDATE_ROOM_ALLOCATIONS',
        acteurId: req.user!.id,
        avant: { departement_id: departementId, semestre, salles: avant },
        apres: { departement_id: departementId, semestre, salles: salleCodes },
        motif: typeof body.motif === 'string' ? body.motif.trim() : 'Attribution facultaire des salles',
      });

      return res.json({ allocations: created });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * E-00 / RG-02: Get department time grids (NORMALE & RAMADAN).
 */
router.get('/grids', authenticateJWT, (req: Request, res: Response) => {
  const deptId =
    (typeof req.query.departement_id === 'string' && req.query.departement_id.trim()) ||
    req.user!.departement_id ||
    store.departements[0]?.id;

  const grids = store.grilles_horaires.filter((g) => g.departement_id === deptId);
  res.json({ departement_id: deptId, grids });
});

/**
 * E-00 / RG-02: Update NORMALE or RAMADAN time grid for N1's department.
 * Rejects any slot that overlaps the break or another slot!
 */
router.put(
  '/grids',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = (req.body ?? {}) as {
        type?: unknown;
        pause_debut?: unknown;
        pause_duree_min?: unknown;
        creneaux?: unknown;
        motif?: unknown;
      };
      const type = body.type === 'RAMADAN' ? 'RAMADAN' : 'NORMALE';
      const pauseDebut = typeof body.pause_debut === 'string' ? body.pause_debut.trim() : '12:50';
      const pauseDureeMin = Number(body.pause_duree_min ?? 10);
      const pauseStartMin = timeToMinutes(pauseDebut);
      if (pauseStartMin === null || !Number.isFinite(pauseDureeMin) || pauseDureeMin < 0) {
        return res.status(400).json({ error: 'Heure ou durée de pause invalide' });
      }
      const pauseEndMin = pauseStartMin + pauseDureeMin;

      const rawCreneaux = Array.isArray(body.creneaux) ? body.creneaux : [];
      const parsedCreneaux: CreneauGrille[] = [];
      const intervals: Array<{ start: number; end: number; label: string }> = [];

      for (let i = 0; i < rawCreneaux.length; i += 1) {
        const item = rawCreneaux[i] as Record<string, unknown>;
        const debut = String(item.debut ?? '').trim();
        const fin = String(item.fin ?? '').trim();
        const sMin = timeToMinutes(debut);
        const eMin = timeToMinutes(fin);
        if (sMin === null || eMin === null || sMin >= eMin) {
          return res.status(400).json({ error: `Créneau #${i + 1} invalide (${debut}-${fin})` });
        }

        // E-00 acceptance: reject slot overlapping the break!
        if (pauseDureeMin > 0 && sMin < pauseEndMin && pauseStartMin < eMin) {
          return res.status(400).json({
            error: `Le créneau ${debut}-${fin} chevauche la pause (${pauseDebut}, ${pauseDureeMin} min) — refusé (E-00 / RG-02)`,
          });
        }

        // E-00 acceptance: reject slot overlapping another slot!
        const dup = intervals.find((x) => sMin < x.end && x.start < eMin);
        if (dup) {
          return res.status(400).json({
            error: `Le créneau ${debut}-${fin} chevauche un autre créneau (${dup.label}) — refusé (E-00 / RG-02)`,
          });
        }

        const label = `${debut}-${fin}`;
        intervals.push({ start: sMin, end: eMin, label });
        parsedCreneaux.push({
          numero: i + 1,
          debut,
          fin,
          label,
        });
      }

      const deptId = req.user!.departement_id ?? store.departements[0]?.id ?? '';
      const existing = store.grilles_horaires.find(
        (g) => g.departement_id === deptId && g.type === type
      );
      const avant = existing ? { ...existing } : null;
      const nowIso = new Date().toISOString();

      let saved: GrilleHoraire;
      if (existing) {
        existing.creneaux = parsedCreneaux;
        existing.pause_debut = pauseDebut;
        existing.pause_duree_min = pauseDureeMin;
        existing.updated_by = req.user!.id;
        existing.updated_at = nowIso;
        saved = existing;
      } else {
        saved = {
          id: crypto.randomUUID(),
          departement_id: deptId,
          type,
          creneaux: parsedCreneaux,
          pause_debut: pauseDebut,
          pause_duree_min: pauseDureeMin,
          updated_by: req.user!.id,
          updated_at: nowIso,
        };
        store.grilles_horaires.push(saved);
      }

      await logAudit({
        entiteType: 'GRILLE_HORAIRE',
        entiteId: saved.id,
        action: 'UPDATE_TIME_GRID',
        acteurId: req.user!.id,
        avant,
        apres: { ...saved },
        motif: typeof body.motif === 'string' ? body.motif.trim() : `Grille ${type} mise à jour`,
      });

      return res.json({ grid: saved });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * P-00 / RG-11..RG-18: Read department settings & module absence counting flags.
 */
router.get(
  '/settings',
  authenticateJWT,
  requireRoleOrDelegated(
    ['VIEW_DASHBOARDS_PDF', 'ALLOCATE_ROOMS'],
    ROLES.N1_CHEF_DEPT,
    ROLES.N2_DOYEN,
    ROLES.N3_RECTORAT,
    ROLES.A2_ENSEIGNANT
  ),
  (req: Request, res: Response) => {
    const deptId =
      (typeof req.query.departement_id === 'string' && req.query.departement_id.trim()) ||
      req.user!.departement_id ||
      store.departements[0]?.id ||
      '';

    const params = getDeptParams(deptId);
    const modules = store.modules
      .filter((m) => m.departement_id === deptId)
      .map((m) => ({
        id: m.id,
        code: m.code,
        nom: m.nom ?? m.intitule ?? m.code,
        absences_comptees: m.absences_comptees !== false,
      }));

    return res.json({ params, modules });
  }
);

/**
 * P-00 / RG-11..RG-18: Update department settings (seuil, CM counting, TD/TP ponderations, grade ref loads, module toggles).
 */
router.patch(
  '/settings',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const deptId = req.user!.departement_id ?? store.departements[0]?.id ?? '';
      let params = store.parametres_departement.find((p) => p.departement_id === deptId);
      if (!params) {
        params = { ...getDeptParams(deptId) };
        store.parametres_departement.push(params);
      }

      const avant: ParametreDepartement = { ...params, charges_reference: { ...params.charges_reference } };
      const body = (req.body ?? {}) as Record<string, unknown>;

      if (typeof body.seuil_absences === 'number' && body.seuil_absences >= 1) {
        params.seuil_absences = Math.round(body.seuil_absences);
      }
      if (typeof body.compter_absences_cm === 'boolean') {
        params.compter_absences_cm = body.compter_absences_cm;
      }
      if (typeof body.ponderation_td === 'number' && body.ponderation_td > 0) {
        params.ponderation_td = Number(body.ponderation_td.toFixed(2));
      }
      if (typeof body.ponderation_tp === 'number' && body.ponderation_tp > 0) {
        params.ponderation_tp = Number(body.ponderation_tp.toFixed(2));
      }
      if (body.charges_reference && typeof body.charges_reference === 'object') {
        const nextRefs = { ...params.charges_reference };
        for (const [k, v] of Object.entries(body.charges_reference as Record<string, unknown>)) {
          if (typeof v === 'number' && v > 0) nextRefs[k] = Number(v);
        }
        params.charges_reference = nextRefs;
      }
      if (Array.isArray(body.module_toggles)) {
        for (const mt of body.module_toggles as Array<{ module_id?: unknown; absences_comptees?: unknown }>) {
          const mod = store.modules.find((m) => m.id === mt.module_id && m.departement_id === deptId);
          if (mod && typeof mt.absences_comptees === 'boolean') {
            mod.absences_comptees = mt.absences_comptees;
          }
        }
      }

      params.updated_by = req.user!.id;
      params.updated_at = new Date().toISOString();

      await logAudit({
        entiteType: 'PARAMETRE_DEPARTEMENT',
        entiteId: deptId,
        action: 'UPDATE_DEPT_SETTINGS',
        acteurId: req.user!.id,
        avant: avant as unknown as Record<string, unknown>,
        apres: { ...params } as unknown as Record<string, unknown>,
        motif: typeof body.motif === 'string' ? body.motif.trim() : 'Paramétrage département',
      });

      const modules = store.modules
        .filter((m) => m.departement_id === deptId)
        .map((m) => ({
          id: m.id,
          code: m.code,
          nom: m.nom ?? m.intitule ?? m.code,
          absences_comptees: m.absences_comptees !== false,
        }));

      return res.json({ params, modules });
    } catch (err) {
      return next(err);
    }
  }
);

function computeStudentLmdSummary(
  studentId: string,
  userMap: Map<string, (typeof store.utilisateurs)[number]>,
  modMap: Map<string, (typeof store.modules)[number]>
): LmdProgressionResult {
  const student = userMap.get(studentId);
  const deptId = student?.departement_id ?? store.departements[0]?.id;
  const deptModules = store.modules
    .filter((m) => !deptId || m.departement_id === deptId)
    .map((m) => ({
      code: m.code,
      name: m.nom ?? m.intitule ?? m.code,
      niveau: m.niveau,
      credits: m.credits,
    }));
  const studentDebts = store.inscriptions_dettes.filter((d) => d.etudiant_id === studentId);
  const debtModuleCodes = studentDebts.map((d) => modMap.get(d.module_id)?.code ?? d.module_id);
  const excludedModuleCodes = store.decisions_exclusion
    .filter((dec) => dec.etudiant_id === studentId && dec.statut === 'CONFIRMEE')
    .map((dec) => modMap.get(dec.module_id)?.code ?? dec.module_id);

  return buildStudentLmdProgression({
    studentId,
    hasActiveDebtRegistration: studentDebts.length > 0,
    debtModuleCodes,
    excludedModuleCodes,
    departmentModules: deptModules,
  });
}

/**
 * RG-21 / E-10: List indebted student records & detect overlaps with regular group sessions.
 */
router.get('/debts', authenticateJWT, (req: Request, res: Response) => {
  const user = req.user!;
  const modMap = new Map(store.modules.map((m) => [m.id, m]));
  const grpMap = new Map(store.groupes.map((g) => [g.id, g]));
  const userMap = new Map(store.utilisateurs.map((u) => [u.id, u]));
  const deptMap = new Map(store.departements.map((d) => [d.id, d]));

  const relevant = store.inscriptions_dettes.filter((d) => {
    if (user.role === ROLES.A1_ETUDIANT) return d.etudiant_id === user.id;
    const mod = modMap.get(d.module_id);
    const student = userMap.get(d.etudiant_id);
    const deptId = mod?.departement_id ?? student?.departement_id;
    if (user.role === ROLES.N1_CHEF_DEPT && user.departement_id) {
      return deptId === user.departement_id;
    }
    if (
      (user.role === ROLES.N2_DOYEN || user.role === ROLES.R2_ADJOINT) &&
      user.faculte_id &&
      deptId
    ) {
      return deptMap.get(deptId)?.faculte_id === user.faculte_id;
    }
    return true;
  });

  const enriched = relevant.map((debt) => {
    const student = userMap.get(debt.etudiant_id);
    const mod = modMap.get(debt.module_id);
    const debtGrp = grpMap.get(debt.groupe_dette_id);
    const studentLinks = store.etudiant_groupes.filter((eg) => eg.etudiant_id === debt.etudiant_id);
    const ownGroupIds = new Set(studentLinks.map((l) => l.groupe_id));

    const debtSeances = store.seances.filter(
      (s) =>
        s.statut !== 'ANNULEE' &&
        !s.archivee &&
        s.module_id === debt.module_id &&
        (s.groupe_id === debt.groupe_dette_id || (!s.groupe_id && s.section_id === debtGrp?.section_id))
    );

    const ownSeances = store.seances.filter(
      (s) =>
        s.statut !== 'ANNULEE' &&
        !s.archivee &&
        s.groupe_id &&
        ownGroupIds.has(s.groupe_id)
    );

    const overlaps: Array<{
      debt_seance_id: string;
      own_seance_id: string;
      jour_semaine: string;
      creneau_horaire: string;
      debt_label: string;
      own_label: string;
    }> = [];
    const overlappingOwnIds = new Set<string>();

    for (const ds of debtSeances) {
      for (const os of ownSeances) {
        if (
          ds.jour_semaine === os.jour_semaine &&
          ds.creneau_horaire &&
          os.creneau_horaire
        ) {
          const pA = parseSlotToMinutes(ds.creneau_horaire);
          const pB = parseSlotToMinutes(os.creneau_horaire);
          if (pA && pB && pA.start < pB.end && pB.start < pA.end) {
            const ownMod = modMap.get(os.module_id);
            overlappingOwnIds.add(os.id);
            overlaps.push({
              debt_seance_id: ds.id,
              own_seance_id: os.id,
              jour_semaine: ds.jour_semaine ?? '',
              creneau_horaire: ds.creneau_horaire,
              debt_label: `${mod?.code ?? 'MOD'} ${ds.type ?? 'TD'} (${debtGrp?.code ?? 'Dette'})`,
              own_label: `${ownMod?.code ?? 'MOD'} ${os.type ?? 'TD'}`,
            });
          }
        }
      }
    }

    const selectableSessions = [
      ...debtSeances.map((s) => ({
        id: s.id,
        kind: 'DEBT' as const,
        module_code: mod?.code ?? debt.module_id,
        group_code: debtGrp?.code ?? debt.groupe_dette_id,
        type: s.type,
        jour_semaine: s.jour_semaine ?? '',
        creneau_horaire: s.creneau_horaire ?? '',
        salle_code: s.salle_code,
      })),
      ...ownSeances
        .filter((s) => overlappingOwnIds.has(s.id))
        .map((s) => {
          const ownMod = modMap.get(s.module_id);
          const ownGrp = s.groupe_id ? grpMap.get(s.groupe_id) : undefined;
          return {
            id: s.id,
            kind: 'OWN' as const,
            module_code: ownMod?.code ?? s.module_id,
            group_code: ownGrp?.code ?? 'Groupe',
            type: s.type,
            jour_semaine: s.jour_semaine ?? '',
            creneau_horaire: s.creneau_horaire ?? '',
            salle_code: s.salle_code,
          };
        }),
    ];

    const lmdProg = computeStudentLmdSummary(debt.etudiant_id, userMap, modMap);

    return {
      ...debt,
      etudiant_nom: student?.nom_complet ?? 'Étudiant',
      module_code: mod?.code ?? debt.module_id,
      module_nom: mod?.nom ?? mod?.intitule ?? '',
      groupe_dette_code: debtGrp?.code ?? debt.groupe_dette_id,
      debt_seances: debtSeances.map((s) => ({
        id: s.id,
        type: s.type,
        jour_semaine: s.jour_semaine,
        creneau_horaire: s.creneau_horaire,
        salle_code: s.salle_code,
      })),
      selectable_sessions: selectableSessions,
      overlaps,
      lmd_summary: {
        level: lmdProg.level,
        decision: lmdProg.decision,
        yearEarnedCredits: lmdProg.yearEarnedCredits,
        cumulativeCredits: lmdProg.cumulativeCredits,
        requiredCumulativeCredits: lmdProg.requiredCumulativeCredits,
        unvalidatedCount: lmdProg.unvalidatedUnits.length,
        hasExclusionPenalty: lmdProg.hasExclusionPenalty,
      },
    };
  });

  const lmdProgression =
    user.role === ROLES.A1_ETUDIANT
      ? computeStudentLmdSummary(user.id, userMap, modMap)
      : null;

  res.json({ debts: enriched, lmdProgression });
});

/**
 * RG-21 / E-10: Indebted student chooses which overlapping session to attend.
 */
router.patch(
  '/debts/:id/choose',
  authenticateJWT,
  requireRole(ROLES.A1_ETUDIANT),
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const debt = store.inscriptions_dettes.find((d) => d.id === req.params.id);
      if (!debt) return res.status(404).json({ error: 'Inscription en dette introuvable' });
      if (debt.etudiant_id !== req.user!.id) {
        return res.status(403).json({ error: 'Accès refusé' });
      }
      const seanceId = typeof req.body?.seance_choisie_id === 'string' ? req.body.seance_choisie_id.trim() : '';
      if (!seanceId) {
        return res.status(400).json({ error: 'seance_choisie_id est requis' });
      }
      const ownGroupIds = new Set(
        store.etudiant_groupes.filter((eg) => eg.etudiant_id === req.user!.id).map((eg) => eg.groupe_id)
      );
      const debtGrp = store.groupes.find((g) => g.id === debt.groupe_dette_id);
      const validChoice = store.seances.some(
        (s) =>
          s.id === seanceId &&
          !s.archivee &&
          s.statut !== 'ANNULEE' &&
          ((s.module_id === debt.module_id &&
            (s.groupe_id === debt.groupe_dette_id ||
              (!s.groupe_id && s.section_id === debtGrp?.section_id))) ||
            (s.groupe_id && ownGroupIds.has(s.groupe_id)))
      );
      if (!validChoice) {
        return res.status(400).json({
          error: 'Séance invalide pour ce dossier de dette',
        });
      }
      debt.seance_choisie_id = seanceId;

      await logAudit({
        entiteType: 'INSCRIPTION_DETTE',
        entiteId: debt.id,
        action: 'CHOOSE_DEBT_SESSION',
        acteurId: req.user!.id,
        details: { seance_choisie_id: seanceId },
      });

      return res.json({ debt });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
