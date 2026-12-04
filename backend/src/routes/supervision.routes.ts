import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import store, { ROLES } from '../data/store.js';
import { authenticateJWT, requireRole } from '../middleware/auth.middleware.js';

const router = Router();

export type MemoireStage =
  | 'SUJET'
  | 'VALIDATION'
  | 'REDACTION'
  | 'PRE_SOUTENANCE'
  | 'DEPOT_FINAL';

const VALID_STAGES: MemoireStage[] = [
  'SUJET',
  'VALIDATION',
  'REDACTION',
  'PRE_SOUTENANCE',
  'DEPOT_FINAL',
];

interface MemoireSupervision {
  id: string;
  enseignant_id: string;
  etudiant_nom: string;
  niveau: 'Master 2' | 'Doctorat' | 'Licence';
  titre_sujet: string;
  etape: MemoireStage;
  progression_pct: number;
  updated_at: string;
}

const stageToPct: Record<MemoireStage, number> = {
  SUJET: 20,
  VALIDATION: 40,
  REDACTION: 65,
  PRE_SOUTENANCE: 85,
  DEPOT_FINAL: 100,
};

const supervisions: MemoireSupervision[] = [
  {
    id: 'sup-demo-1',
    enseignant_id: store.utilisateurs.find((u) => u.role === ROLES.A2_ENSEIGNANT)?.id ?? '',
    etudiant_nom: 'Sara Mansouri',
    niveau: 'Master 2',
    titre_sujet: 'Optimisation des emplois du temps universitaires par contraintes',
    etape: 'REDACTION',
    progression_pct: 65,
    updated_at: new Date().toISOString(),
  },
];

router.get(
  '/',
  authenticateJWT,
  requireRole(ROLES.A2_ENSEIGNANT, ROLES.N1_CHEF_DEPT, ROLES.N2_DOYEN, ROLES.N3_RECTORAT),
  (req: Request, res: Response) => {
    const list =
      req.user!.role === ROLES.A2_ENSEIGNANT
        ? supervisions.filter((s) => s.enseignant_id === req.user!.id)
        : supervisions;

    const enriched = list.map((s) => ({
      ...s,
      enseignant_nom:
        store.utilisateurs.find((u) => u.id === s.enseignant_id)?.nom_complet ?? 'Enseignant',
    }));
    res.json({ count: enriched.length, supervisions: enriched });
  }
);

router.post(
  '/',
  authenticateJWT,
  requireRole(ROLES.A2_ENSEIGNANT),
  (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = (req.body ?? {}) as {
        etudiant_nom?: unknown;
        niveau?: unknown;
        titre_sujet?: unknown;
      };
      const etudiantNom = typeof body.etudiant_nom === 'string' ? body.etudiant_nom.trim() : '';
      const titreSujet = typeof body.titre_sujet === 'string' ? body.titre_sujet.trim() : '';
      const niveau =
        body.niveau === 'Doctorat' || body.niveau === 'Licence' ? body.niveau : 'Master 2';

      if (!etudiantNom || !titreSujet) {
        return res.status(400).json({ error: 'etudiant_nom et titre_sujet sont requis' });
      }

      const item: MemoireSupervision = {
        id: crypto.randomUUID(),
        enseignant_id: req.user!.id,
        etudiant_nom: etudiantNom,
        niveau,
        titre_sujet: titreSujet,
        etape: 'SUJET',
        progression_pct: 20,
        updated_at: new Date().toISOString(),
      };
      supervisions.unshift(item);
      return res.status(201).json({ supervision: item });
    } catch (err) {
      return next(err);
    }
  }
);

router.patch(
  '/:id/stage',
  authenticateJWT,
  requireRole(ROLES.A2_ENSEIGNANT),
  (req: Request<{ id: string }>, res: Response) => {
    const item = supervisions.find((s) => s.id === req.params.id);
    if (!item) return res.status(404).json({ error: 'Encadrement introuvable' });
    if (item.enseignant_id !== req.user!.id) {
      return res.status(403).json({ error: 'Accès refusé' });
    }
    const raw = typeof req.body?.etape === 'string' ? req.body.etape.trim().toUpperCase() : '';
    if (!VALID_STAGES.includes(raw as MemoireStage)) {
      return res.status(400).json({ error: 'Étape invalide' });
    }
    item.etape = raw as MemoireStage;
    item.progression_pct = stageToPct[item.etape];
    item.updated_at = new Date().toISOString();
    return res.json({ supervision: item });
  }
);

export default router;
