import { Router, type NextFunction, type Request, type Response } from 'express';
import store, { ROLES } from '../data/store.js';
import {
  authenticateJWT,
  requireRoleOrDelegated,
} from '../middleware/auth.middleware.js';
import { logAudit } from '../services/audit.service.js';
import {
  generateEdtEnseignantPdf,
  generateEdtSpecialitePdf,
  generateEmdSpecialitePdf,
  generateOccupationSallePdf,
  generateVolumeHoraireEnseignantPdf,
} from '../services/editions-pdf.service.js';

const router = Router();

function resolveScopedDept(
  req: Request,
  res: Response
): string | undefined | null {
  const user = req.user!;
  const requested =
    typeof req.query.departement_id === 'string' && req.query.departement_id.trim()
      ? req.query.departement_id.trim()
      : undefined;

  if (user.role === ROLES.N1_CHEF_DEPT || user.role === ROLES.A1_ETUDIANT) {
    if (requested && user.departement_id && requested !== user.departement_id) {
      res.status(403).json({ error: 'Accès refusé : autre département (CDC RBAC)' });
      return null;
    }
    return user.departement_id || store.departements[0]?.id;
  }

  return requested || user.departement_id || store.departements[0]?.id;
}

function resolveScopedTeacherId(
  req: Request,
  res: Response
): string | null {
  const user = req.user!;
  const requested =
    typeof req.query.enseignant_id === 'string' && req.query.enseignant_id.trim()
      ? req.query.enseignant_id.trim()
      : undefined;

  if (user.role === ROLES.A1_ETUDIANT || user.role === ROLES.A3_ATS) {
    res.status(403).json({
      error: 'Accès refusé : réservé aux enseignants et responsables pédagogiques (CDC RBAC)',
    });
    return null;
  }

  if (user.role === ROLES.A2_ENSEIGNANT) {
    if (requested && requested !== user.id) {
      res.status(403).json({
        error: 'Accès refusé : un enseignant ne peut éditer que son propre document (CDC RBAC ◎)',
      });
      return null;
    }
    return user.id;
  }

  const targetId = requested || user.id;
  if (user.role === ROLES.N1_CHEF_DEPT && user.departement_id) {
    const teacher = store.utilisateurs.find((u) => u.id === targetId);
    if (
      teacher &&
      teacher.departement_id !== user.departement_id &&
      teacher.departement_secondaire_id !== user.departement_id
    ) {
      res.status(403).json({ error: 'Accès refusé : enseignant hors département' });
      return null;
    }
  }
  return targetId;
}

/**
 * D-01: Emploi du temps par spécialité (PDF)
 */
router.get('/edt-specialite.pdf', authenticateJWT, requireRoleOrDelegated('VIEW_DASHBOARDS_PDF', ROLES.A1_ETUDIANT, ROLES.A2_ENSEIGNANT, ROLES.A3_ATS, ROLES.N1_CHEF_DEPT, ROLES.N2_DOYEN, ROLES.N3_RECTORAT), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const specialite = typeof req.query.specialite === 'string' ? req.query.specialite.trim() : '';
    const deptId = resolveScopedDept(req, res);
    if (deptId === null) return;
    const buf = await generateEdtSpecialitePdf(specialite, deptId);
    await logAudit({
      entiteType: 'EDITION_PDF',
      entiteId: 'D-01',
      action: 'EXPORT_EDT_SPECIALITE_PDF',
      acteurId: req.user!.id,
      details: { departement_id: deptId, specialite: specialite || null },
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="edt-specialite.pdf"');
    return res.send(buf);
  } catch (err) {
    return next(err);
  }
});

/**
 * D-02: Planning des EMD par spécialité (PDF)
 */
router.get('/emd-specialite.pdf', authenticateJWT, requireRoleOrDelegated(['VIEW_DASHBOARDS_PDF', 'MANAGE_EXAM_SCHEDULES'], ROLES.A1_ETUDIANT, ROLES.A2_ENSEIGNANT, ROLES.A3_ATS, ROLES.N1_CHEF_DEPT, ROLES.N2_DOYEN, ROLES.N3_RECTORAT), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const specialite = typeof req.query.specialite === 'string' ? req.query.specialite.trim() : '';
    const deptId = resolveScopedDept(req, res);
    if (deptId === null) return;
    const buf = await generateEmdSpecialitePdf(specialite, deptId);
    await logAudit({
      entiteType: 'EDITION_PDF',
      entiteId: 'D-02',
      action: 'EXPORT_EMD_SPECIALITE_PDF',
      acteurId: req.user!.id,
      details: { departement_id: deptId, specialite: specialite || null },
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="planning-emd-specialite.pdf"');
    return res.send(buf);
  } catch (err) {
    return next(err);
  }
});

/**
 * D-03: Emploi du temps par enseignant (PDF)
 */
router.get('/edt-enseignant.pdf', authenticateJWT, requireRoleOrDelegated('VIEW_DASHBOARDS_PDF', ROLES.A2_ENSEIGNANT, ROLES.N1_CHEF_DEPT, ROLES.N2_DOYEN, ROLES.N3_RECTORAT), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const enseignantId = resolveScopedTeacherId(req, res);
    if (!enseignantId) return;
    const buf = await generateEdtEnseignantPdf(enseignantId);
    await logAudit({
      entiteType: 'EDITION_PDF',
      entiteId: 'D-03',
      action: 'EXPORT_EDT_ENSEIGNANT_PDF',
      acteurId: req.user!.id,
      details: { enseignant_id: enseignantId },
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="edt-enseignant.pdf"');
    return res.send(buf);
  } catch (err) {
    return next(err);
  }
});

/**
 * D-04: Plan d'occupation d'une salle (PDF)
 */
router.get(
  '/occupation-salle.pdf',
  authenticateJWT,
  requireRoleOrDelegated(['VIEW_DASHBOARDS_PDF', 'ALLOCATE_ROOMS'], ROLES.A3_ATS, ROLES.N1_CHEF_DEPT, ROLES.N2_DOYEN, ROLES.N3_RECTORAT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const salleCode =
        (typeof req.query.salle_code === 'string' && req.query.salle_code.trim().toUpperCase()) ||
        store.salles[0]?.code ||
        'AMPHI-A';

      if (req.user!.role === ROLES.N1_CHEF_DEPT && req.user!.departement_id) {
        const deptRooms = store.attributions_salles.filter(
          (a) => a.departement_id === req.user!.departement_id
        );
        if (
          deptRooms.length > 0 &&
          !deptRooms.some((a) => a.salle_code.toUpperCase() === salleCode)
        ) {
          return res.status(403).json({
            error: `Accès refusé : la salle ${salleCode} n'est pas attribuée à votre département`,
          });
        }
      }

      const buf = await generateOccupationSallePdf(salleCode);
      await logAudit({
        entiteType: 'EDITION_PDF',
        entiteId: 'D-04',
        action: 'EXPORT_OCCUPATION_SALLE_PDF',
        acteurId: req.user!.id,
        details: { salle_code: salleCode },
      });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="occupation-${salleCode}.pdf"`);
      return res.send(buf);
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * D-05: Volume horaire hebdomadaire d'un enseignant (PDF)
 */
router.get('/volume-horaire.pdf', authenticateJWT, requireRoleOrDelegated('VIEW_DASHBOARDS_PDF', ROLES.A2_ENSEIGNANT, ROLES.N1_CHEF_DEPT, ROLES.N2_DOYEN, ROLES.N3_RECTORAT), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const enseignantId = resolveScopedTeacherId(req, res);
    if (!enseignantId) return;
    const buf = await generateVolumeHoraireEnseignantPdf(enseignantId);
    await logAudit({
      entiteType: 'EDITION_PDF',
      entiteId: 'D-05',
      action: 'EXPORT_VOLUME_HORAIRE_PDF',
      acteurId: req.user!.id,
      details: { enseignant_id: enseignantId },
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="volume-horaire-enseignant.pdf"');
    return res.send(buf);
  } catch (err) {
    return next(err);
  }
});

export default router;
