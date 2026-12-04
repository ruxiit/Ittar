import { Router, type NextFunction, type Request, type Response } from 'express';
import store from '../data/store.js';
import { authenticateJWT } from '../middleware/auth.middleware.js';
import {
  generateEdtEnseignantPdf,
  generateEdtSpecialitePdf,
  generateEmdSpecialitePdf,
  generateOccupationSallePdf,
  generateVolumeHoraireEnseignantPdf,
} from '../services/editions-pdf.service.js';

const router = Router();

/**
 * D-01: Emploi du temps par spécialité (PDF)
 */
router.get('/edt-specialite.pdf', authenticateJWT, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const specialite = typeof req.query.specialite === 'string' ? req.query.specialite.trim() : '';
    const deptId =
      (typeof req.query.departement_id === 'string' && req.query.departement_id.trim()) ||
      req.user!.departement_id ||
      store.departements[0]?.id;
    const buf = await generateEdtSpecialitePdf(specialite, deptId);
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
router.get('/emd-specialite.pdf', authenticateJWT, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const specialite = typeof req.query.specialite === 'string' ? req.query.specialite.trim() : '';
    const deptId =
      (typeof req.query.departement_id === 'string' && req.query.departement_id.trim()) ||
      req.user!.departement_id ||
      store.departements[0]?.id;
    const buf = await generateEmdSpecialitePdf(specialite, deptId);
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
router.get('/edt-enseignant.pdf', authenticateJWT, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const enseignantId =
      (typeof req.query.enseignant_id === 'string' && req.query.enseignant_id.trim()) ||
      req.user!.id;
    const buf = await generateEdtEnseignantPdf(enseignantId);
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
router.get('/occupation-salle.pdf', authenticateJWT, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const salleCode =
      (typeof req.query.salle_code === 'string' && req.query.salle_code.trim()) ||
      store.salles[0]?.code ||
      'AMPHI-A';
    const buf = await generateOccupationSallePdf(salleCode);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="occupation-${salleCode}.pdf"`);
    return res.send(buf);
  } catch (err) {
    return next(err);
  }
});

/**
 * D-05: Volume horaire hebdomadaire d'un enseignant (PDF)
 */
router.get('/volume-horaire.pdf', authenticateJWT, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const enseignantId =
      (typeof req.query.enseignant_id === 'string' && req.query.enseignant_id.trim()) ||
      req.user!.id;
    const buf = await generateVolumeHoraireEnseignantPdf(enseignantId);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="volume-horaire-enseignant.pdf"');
    return res.send(buf);
  } catch (err) {
    return next(err);
  }
});

export default router;
