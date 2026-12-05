import { Router, type Request, type Response } from 'express';
import store, { ROLES } from '../data/store.js';
import {
  authenticateJWT,
  requireRoleOrDelegated,
} from '../middleware/auth.middleware.js';
import { computeRoomOccupancyStats } from '../services/editions-pdf.service.js';
import {
  computeCampaignCoverageAndWorkloads,
  getDepartmentTeachers,
  getDeptParams,
} from '../services/wishes.service.js';

const router = Router();

function computeDepartmentDashboard(departementId: string) {
  const dept = store.departements.find((d) => d.id === departementId);
  const params = getDeptParams(departementId);
  const deptModules = store.modules.filter((m) => m.departement_id === departementId);
  const deptGroups = store.groupes.filter((g) => g.departement_id === departementId);
  const modIds = new Set(deptModules.map((m) => m.id));
  const seanceById = new Map(store.seances.map((s) => [s.id, s]));

  // TB-01: Student absenteeism by module & group + students exceeding threshold
  const studentAbsenceCounts = new Map<string, {
    etudiant_id: string;
    module_id: string;
    unjustified_counted: number;
    justified: number;
  }>();

  for (const p of store.presences) {
    const s = seanceById.get(p.seance_id);
    if (!s || s.archivee || s.statut === 'ANNULEE' || !modIds.has(s.module_id)) continue;
    const mod = deptModules.find((m) => m.id === s.module_id);
    if (mod?.absences_comptees === false) continue;
    if (s.type === 'CM' && !params.compter_absences_cm) continue;

    const key = `${p.etudiant_id}:${s.module_id}`;
    const entry = studentAbsenceCounts.get(key) ?? {
      etudiant_id: p.etudiant_id,
      module_id: s.module_id,
      unjustified_counted: 0,
      justified: 0,
    };
    if (p.statut === 'ABSENT') entry.unjustified_counted += 1;
    if (p.statut === 'JUSTIFIE') entry.justified += 1;
    studentAbsenceCounts.set(key, entry);
  }

  const userMap = new Map(store.utilisateurs.map((u) => [u.id, u]));
  const modMap = new Map(deptModules.map((m) => [m.id, m]));

  const studentsOverThreshold = Array.from(studentAbsenceCounts.values())
    .filter((x) => x.unjustified_counted >= params.seuil_absences)
    .map((x) => ({
      etudiant_id: x.etudiant_id,
      etudiant_nom: userMap.get(x.etudiant_id)?.nom_complet ?? 'Étudiant',
      module_id: x.module_id,
      module_code: modMap.get(x.module_id)?.code ?? '',
      absences_comptees: x.unjustified_counted,
      seuil: params.seuil_absences,
    }));

  const absByModule = deptModules.map((m) => {
    const rows = Array.from(studentAbsenceCounts.values()).filter((x) => x.module_id === m.id);
    const totalAbs = rows.reduce((sum, r) => sum + r.unjustified_counted, 0);
    return {
      module_id: m.id,
      module_code: m.code,
      module_nom: m.nom ?? m.intitule ?? m.code,
      absences_comptees: m.absences_comptees !== false,
      total_absences: totalAbs,
      students_over_threshold: rows.filter((r) => r.unjustified_counted >= params.seuil_absences).length,
    };
  });

  const absByGroup = deptGroups.map((g) => {
    const groupStudentIds = new Set(
      store.etudiant_groupes.filter((eg) => eg.groupe_id === g.id).map((eg) => eg.etudiant_id)
    );
    const totalAbs = Array.from(studentAbsenceCounts.values())
      .filter((r) => groupStudentIds.has(r.etudiant_id))
      .reduce((sum, r) => sum + r.unjustified_counted, 0);
    return {
      groupe_id: g.id,
      groupe_code: g.code,
      total_absences: totalAbs,
      effectif: groupStudentIds.size,
    };
  });

  // TB-02: Teacher absences by teacher & module + sessions to replace/makeup
  const deptTeacherAbs = store.teacher_absences.filter((a) => a.departement_id === departementId);
  const deptExtraAbs = store.absences_enseignants.filter((a) => a.departement_id === departementId);
  const teacherAbsenceCount = deptTeacherAbs.length + deptExtraAbs.length;
  const toReplaceCount =
    deptTeacherAbs.filter((a) => a.statut === 'SIGNALE').length +
    deptExtraAbs.filter((a) => a.statut === 'CONFIRMEE' || a.statut === 'PRESUMEE').length;

  // TB-03: Wishes & workload metrics matching M0
  const campaign = store.campagnes_voeux.find((c) => c.departement_id === departementId);
  const { permanents } = getDepartmentTeachers(departementId);
  const campWishes = campaign
    ? store.voeux.filter((v) => v.campagne_id === campaign.id)
    : [];
  const submissionRatePct =
    permanents.length > 0
      ? Math.round((new Set(campWishes.map((w) => w.enseignant_id)).size / permanents.length) * 100)
      : 0;
  const m0Summary = campaign
    ? computeCampaignCoverageAndWorkloads(campaign).summary
    : {
        totalNeeded: 0,
        totalCovered: 0,
        uncoveredCount: 0,
        overcoveredCount: 0,
        sousChargeCount: 0,
        surchargeCount: 0,
      };

  // TB-04: Room occupancy for allocated rooms (identical calculation to D-04)
  const allocatedCodes = Array.from(
    new Set(
      store.attributions_salles
        .filter((a) => a.departement_id === departementId)
        .map((a) => a.salle_code)
    )
  );
  const roomOccupancy = allocatedCodes.map((code) => {
    const stats = computeRoomOccupancyStats(code);
    return {
      salle_code: stats.code,
      occupied_slots: stats.occupiedCount,
      total_slots: stats.totalSlots,
      occupancy_pct: stats.occupancyPct,
    };
  });

  return {
    departement_id: departementId,
    departement_code: dept?.code ?? departementId,
    departement_nom: dept?.nom ?? departementId,
    faculte_id: dept?.faculte_id ?? null,
    tb01: {
      seuil_absences: params.seuil_absences,
      compter_absences_cm: params.compter_absences_cm,
      byModule: absByModule,
      byGroup: absByGroup,
      studentsOverThreshold,
    },
    tb02: {
      totalTeacherAbsences: teacherAbsenceCount,
      sessionsToReplaceOrMakeup: toReplaceCount,
      pendingRattrapages: store.demandes_rattrapage.filter(
        (d) => d.departement_id === departementId && d.statut === 'EN_ATTENTE'
      ).length,
    },
    tb03: {
      submissionRatePct,
      ...m0Summary,
    },
    tb04: {
      rooms: roomOccupancy,
      avgOccupancyPct:
        roomOccupancy.length > 0
          ? Math.round(
              roomOccupancy.reduce((s, r) => s + r.occupancy_pct, 0) / roomOccupancy.length
            )
          : 0,
    },
  };
}

/**
 * M6 — TB-01 to TB-06: Department (N1), Faculty comparative (N2), and Rectorate (N3) dashboards.
 */
router.get(
  '/overview',
  authenticateJWT,
  requireRoleOrDelegated(
    ['VIEW_DASHBOARDS_PDF', 'ALLOCATE_ROOMS'],
    ROLES.N1_CHEF_DEPT,
    ROLES.N2_DOYEN,
    ROLES.N3_RECTORAT
  ),
  (req: Request, res: Response) => {
    const user = req.user!;

    if (user.role === ROLES.N1_CHEF_DEPT) {
      const deptId = user.departement_id ?? store.departements[0]?.id ?? '';
      const deptDashboard = computeDepartmentDashboard(deptId);
      return res.json({
        scope: 'DEPARTEMENT',
        departments: [deptDashboard],
      });
    }

    if (user.role === ROLES.N2_DOYEN || user.role === ROLES.R2_ADJOINT) {
      const facultyDepts = store.departements.filter(
        (d) => !user.faculte_id || d.faculte_id === user.faculte_id
      );
      const fac = store.facultes.find((f) => f.id === user.faculte_id);
      const departments = facultyDepts.map((d) => computeDepartmentDashboard(d.id));
      return res.json({
        scope: 'FACULTE',
        faculte_id: user.faculte_id,
        faculte_code: fac?.code ?? null,
        faculte_nom: fac?.nom ?? null,
        departments,
      });
    }

    // N3_RECTORAT (TB-06)
    const departments = store.departements.map((d) => computeDepartmentDashboard(d.id));
    const facultiesSummary = store.facultes.map((f) => {
      const fDepts = departments.filter((dd) => {
        const raw = store.departements.find((x) => x.id === dd.departement_id);
        return raw?.faculte_id === f.id;
      });
      return {
        faculte_id: f.id,
        faculte_code: f.code,
        faculte_nom: f.nom,
        departmentsCount: fDepts.length,
        studentsOverThreshold: fDepts.reduce(
          (s, d) => s + d.tb01.studentsOverThreshold.length,
          0
        ),
        teacherAbsences: fDepts.reduce((s, d) => s + d.tb02.totalTeacherAbsences, 0),
      };
    });

    return res.json({
      scope: 'RECTORAT',
      departments,
      faculties: facultiesSummary,
    });
  }
);

export default router;
