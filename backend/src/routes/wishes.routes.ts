import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import store, { ROLES } from '../data/store.js';
import { authenticateJWT, requireRole } from '../middleware/auth.middleware.js';

const router = Router();

interface WishCampaign {
  id: string;
  titre: string;
  semestre: string;
  ouverte: boolean;
  date_limite: string;
  created_at: string;
}

interface TeacherWish {
  id: string;
  enseignant_id: string;
  module_ids: string[];
  types_preferes: Array<'CM' | 'TD' | 'TP'>;
  creneaux_preferes: string[];
  contraintes: string;
  soumis_a: string;
}

interface WorkloadAllocation {
  enseignant_id: string;
  enseignant_nom: string;
  modules_affectes: string[];
  heures_cm: number;
  heures_td: number;
  heures_tp: number;
  total_heures_eq_td: number;
  charge_statutaire: number;
  heures_complementaires: number;
}

let campaign: WishCampaign = {
  id: 'camp-2026-s5',
  titre: 'Campagne de vœux pédagogiques — Semestre S5',
  semestre: 'S5',
  ouverte: true,
  date_limite: '2026-12-20',
  created_at: new Date().toISOString(),
};

const wishes: TeacherWish[] = [];
let allocations: WorkloadAllocation[] = [];

router.get(
  '/',
  authenticateJWT,
  requireRole(ROLES.A2_ENSEIGNANT, ROLES.N1_CHEF_DEPT, ROLES.N2_DOYEN, ROLES.N3_RECTORAT),
  (req: Request, res: Response) => {
    const teachers = store.utilisateurs.filter((u) => u.role === ROLES.A2_ENSEIGNANT);
    const submittedCount = new Set(wishes.map((w) => w.enseignant_id)).size;
    const submissionRatePct =
      teachers.length > 0 ? Math.round((submittedCount / teachers.length) * 100) : 0;

    const visibleWishes =
      req.user!.role === ROLES.A2_ENSEIGNANT
        ? wishes.filter((w) => w.enseignant_id === req.user!.id)
        : wishes;

    const enrichedWishes = visibleWishes.map((w) => {
      const t = store.utilisateurs.find((u) => u.id === w.enseignant_id);
      return {
        ...w,
        enseignant_nom: t?.nom_complet ?? 'Enseignant',
        modules_codes: w.module_ids.map(
          (id) => store.modules.find((m) => m.id === id)?.code ?? id
        ),
      };
    });

    res.json({
      campaign,
      stats: {
        totalTeachers: teachers.length,
        submittedCount,
        submissionRatePct,
      },
      wishes: enrichedWishes,
      allocations,
    });
  }
);

router.post(
  '/campaign',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT, ROLES.N2_DOYEN),
  (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      titre?: unknown;
      semestre?: unknown;
      ouverte?: unknown;
      date_limite?: unknown;
    };
    campaign = {
      id: campaign.id,
      titre: typeof body.titre === 'string' && body.titre.trim() ? body.titre.trim() : campaign.titre,
      semestre:
        typeof body.semestre === 'string' && body.semestre.trim()
          ? body.semestre.trim()
          : campaign.semestre,
      ouverte: typeof body.ouverte === 'boolean' ? body.ouverte : !campaign.ouverte,
      date_limite:
        typeof body.date_limite === 'string' && body.date_limite.trim()
          ? body.date_limite.trim()
          : campaign.date_limite,
      created_at: campaign.created_at,
    };
    res.json({ campaign });
  }
);

router.post(
  '/',
  authenticateJWT,
  requireRole(ROLES.A2_ENSEIGNANT),
  (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!campaign.ouverte) {
        return res.status(403).json({ error: 'La campagne de vœux est actuellement fermée' });
      }
      const body = (req.body ?? {}) as {
        module_ids?: unknown;
        types_preferes?: unknown;
        creneaux_preferes?: unknown;
        contraintes?: unknown;
      };
      const moduleIds = Array.isArray(body.module_ids)
        ? body.module_ids.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        : [];
      if (moduleIds.length === 0) {
        return res.status(400).json({ error: 'Sélectionnez au moins un module' });
      }

      const types: Array<'CM' | 'TD' | 'TP'> = Array.isArray(body.types_preferes)
        ? body.types_preferes.filter(
            (x): x is 'CM' | 'TD' | 'TP' => x === 'CM' || x === 'TD' || x === 'TP'
          )
        : ['CM', 'TD'];
      const creneaux = Array.isArray(body.creneaux_preferes)
        ? body.creneaux_preferes.filter((x): x is string => typeof x === 'string')
        : [];
      const contraintes = typeof body.contraintes === 'string' ? body.contraintes.trim() : '';

      const existingIdx = wishes.findIndex((w) => w.enseignant_id === req.user!.id);
      const entry: TeacherWish = {
        id: existingIdx >= 0 ? wishes[existingIdx].id : crypto.randomUUID(),
        enseignant_id: req.user!.id,
        module_ids: moduleIds,
        types_preferes: types.length > 0 ? types : ['CM', 'TD'],
        creneaux_preferes: creneaux,
        contraintes,
        soumis_a: new Date().toISOString(),
      };
      if (existingIdx >= 0) wishes[existingIdx] = entry;
      else wishes.push(entry);

      return res.status(201).json({ wish: entry });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/allocate',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  (_req: Request, res: Response) => {
    const teachers = store.utilisateurs.filter((u) => u.role === ROLES.A2_ENSEIGNANT);
    const STATUTORY_HOURS = 192;

    allocations = teachers.map((t) => {
      const wish = wishes.find((w) => w.enseignant_id === t.id);
      const teacherSeances = store.seances.filter((s) => s.enseignant_id === t.id);
      const cmCount = teacherSeances.filter((s) => s.type === 'CM').length;
      const tdCount = teacherSeances.filter((s) => s.type === 'TD').length;
      const tpCount = teacherSeances.filter((s) => s.type === 'TP').length;

      const heuresCm = cmCount * 21;
      const heuresTd = tdCount * 21;
      const heuresTp = tpCount * 21;
      const eqTd = Math.round(heuresCm * 1.5 + heuresTd + heuresTp * 0.75);
      const extra = Math.max(0, eqTd - STATUTORY_HOURS);

      const modCodes = Array.from(
        new Set(
          (wish?.module_ids ?? teacherSeances.map((s) => s.module_id)).map(
            (id) => store.modules.find((m) => m.id === id)?.code ?? id
          )
        )
      );

      return {
        enseignant_id: t.id,
        enseignant_nom: t.nom_complet,
        modules_affectes: modCodes,
        heures_cm: heuresCm,
        heures_td: heuresTd,
        heures_tp: heuresTp,
        total_heures_eq_td: eqTd,
        charge_statutaire: STATUTORY_HOURS,
        heures_complementaires: extra,
      };
    });

    res.json({ allocations });
  }
);

export default router;
