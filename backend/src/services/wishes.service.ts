import crypto from 'node:crypto';
import PDFDocument from 'pdfkit';
import store, { ROLES } from '../data/store.js';
import type {
  AffectationCharge,
  BesoinMatiere,
  CampagneVoeux,
  Module,
  ParametreDepartement,
  Utilisateur,
  VoeuEnseignant,
} from '../types/domain.js';

export interface BesoinCoverageRow {
  module_id: string;
  module_code: string;
  module_nom: string;
  type: 'CM' | 'TD' | 'TP';
  needed: number;
  assigned: number;
  missing: number;
  excess: number;
  status: 'NON_COUVERT' | 'COUVERT' | 'SUR_COUVERTURE';
  assigned_targets: Array<{
    affectation_id: string;
    cible_label: string;
    enseignant_id: string;
    enseignant_nom: string;
    statut_enseignant: 'PERMANENT' | 'VACATAIRE';
    origine: AffectationCharge['origine'];
    statut: AffectationCharge['statut'];
    rang_voeu: number | null;
  }>;
}

export interface TeacherWorkloadRow {
  enseignant_id: string;
  enseignant_nom: string;
  statut_enseignant: 'PERMANENT' | 'VACATAIRE';
  grade: string;
  nb_cm: number;
  nb_td: number;
  nb_tp: number;
  ponderation_td: number;
  ponderation_tp: number;
  volume_hebdo_h: number;
  charge_reference_h: number;
  ecart_h: number;
  statut_charge: 'SOUS_CHARGE' | 'CONFORME' | 'SURCHARGE';
  modules_affectes: string[];
  affectations_count: number;
}

export function getDeptParams(departementId: string): ParametreDepartement {
  const found = store.parametres_departement.find((p) => p.departement_id === departementId);
  if (found) return found;
  return {
    id: `param-${departementId}`,
    departement_id: departementId,
    seuil_absences: 5,
    compter_absences_cm: false,
    ponderation_td: 1.0,
    ponderation_tp: 0.75,
    charges_reference: { PR: 6, MCA: 9, MCB: 9, MAA: 9, MAB: 9, VACATAIRE: 6 },
    delai_justification_jours: 3,
    fenetre_appel_min: 15,
    delai_detection_absent_min: 15,
  };
}

export function getDepartmentTeachers(departementId: string): {
  permanents: Utilisateur[];
  vacataires: Utilisateur[];
  all: Utilisateur[];
} {
  const all = store.utilisateurs.filter(
    (u) =>
      u.role === ROLES.A2_ENSEIGNANT &&
      (u.departement_id === departementId || u.departement_secondaire_id === departementId)
  );
  const permanents = all.filter((u) => (u.statut_enseignant ?? 'PERMANENT') !== 'VACATAIRE');
  const vacataires = all.filter((u) => u.statut_enseignant === 'VACATAIRE');
  return { permanents, vacataires, all };
}

export function computeTeacherHoursRG15(
  nbCm: number,
  nbTd: number,
  nbTp: number,
  params: ParametreDepartement
): number {
  const raw = (nbCm + nbTd * params.ponderation_td + nbTp * params.ponderation_tp) * 1.5;
  return Number(raw.toFixed(2));
}

export function computeCampaignCoverageAndWorkloads(campagne: CampagneVoeux): {
  coverage: BesoinCoverageRow[];
  workloads: TeacherWorkloadRow[];
  summary: {
    totalNeeded: number;
    totalCovered: number;
    uncoveredCount: number;
    overcoveredCount: number;
    sousChargeCount: number;
    surchargeCount: number;
  };
} {
  const params = getDeptParams(campagne.departement_id);
  const modMap = new Map<string, Module>(store.modules.map((m) => [m.id, m]));
  const userMap = new Map<string, Utilisateur>(store.utilisateurs.map((u) => [u.id, u]));
  const campAffectations = store.affectations.filter((a) => a.campagne_id === campagne.id);

  const coverage: BesoinCoverageRow[] = [];
  let totalNeeded = 0;
  let totalCovered = 0;
  let uncoveredCount = 0;
  let overcoveredCount = 0;

  for (const besoin of campagne.besoins) {
    const mod = modMap.get(besoin.module_id);
    if (!mod) continue;

    const typesSpec: Array<{ type: 'CM' | 'TD' | 'TP'; needed: number }> = [
      { type: 'CM', needed: Math.max(0, Math.floor(besoin.cm_sections || 0)) },
      { type: 'TD', needed: Math.max(0, Math.floor(besoin.td_groupes || 0)) },
      { type: 'TP', needed: Math.max(0, Math.floor(besoin.tp_groupes || 0)) },
    ];

    for (const item of typesSpec) {
      const matching = campAffectations.filter(
        (a) => a.module_id === besoin.module_id && a.type === item.type
      );
      if (item.needed === 0 && matching.length === 0) continue;

      const assigned = matching.length;
      const missing = Math.max(0, item.needed - assigned);
      const excess = Math.max(0, assigned - item.needed);
      const status: BesoinCoverageRow['status'] =
        missing > 0 ? 'NON_COUVERT' : excess > 0 ? 'SUR_COUVERTURE' : 'COUVERT';

      totalNeeded += item.needed;
      totalCovered += Math.min(item.needed, assigned);
      if (missing > 0) uncoveredCount += missing;
      if (excess > 0) overcoveredCount += excess;

      coverage.push({
        module_id: mod.id,
        module_code: mod.code,
        module_nom: mod.nom ?? mod.intitule ?? mod.code,
        type: item.type,
        needed: item.needed,
        assigned,
        missing,
        excess,
        status,
        assigned_targets: matching.map((a) => {
          const teacher = userMap.get(a.enseignant_id);
          return {
            affectation_id: a.id,
            cible_label: a.cible_label,
            enseignant_id: a.enseignant_id,
            enseignant_nom: teacher?.nom_complet ?? 'Enseignant',
            statut_enseignant: teacher?.statut_enseignant ?? 'PERMANENT',
            origine: a.origine,
            statut: a.statut,
            rang_voeu: a.rang_voeu ?? null,
          };
        }),
      });
    }
  }

  const { all: deptTeachers } = getDepartmentTeachers(campagne.departement_id);
  const teacherIdsInAllocations = new Set(campAffectations.map((a) => a.enseignant_id));
  const teacherPool = Array.from(
    new Map<string, Utilisateur>([
      ...deptTeachers.map((t) => [t.id, t] as const),
      ...Array.from(teacherIdsInAllocations)
        .map((id) => userMap.get(id))
        .filter((u): u is Utilisateur => Boolean(u))
        .map((t) => [t.id, t] as const),
    ]).values()
  );

  const workloads: TeacherWorkloadRow[] = teacherPool.map((t) => {
    const mine = campAffectations.filter((a) => a.enseignant_id === t.id);
    const nbCm = mine.filter((a) => a.type === 'CM').length;
    const nbTd = mine.filter((a) => a.type === 'TD').length;
    const nbTp = mine.filter((a) => a.type === 'TP').length;
    const volume = computeTeacherHoursRG15(nbCm, nbTd, nbTp, params);
    const grade = t.grade ?? (t.statut_enseignant === 'VACATAIRE' ? 'VACATAIRE' : 'MCB');
    const refLoad = params.charges_reference[grade] ?? 9;
    const ecart = Number((volume - refLoad).toFixed(2));
    const statutCharge: TeacherWorkloadRow['statut_charge'] =
      ecart < -0.01 ? 'SOUS_CHARGE' : ecart > 0.01 ? 'SURCHARGE' : 'CONFORME';

    const modCodes = Array.from(
      new Set(mine.map((a) => modMap.get(a.module_id)?.code ?? a.module_id))
    );

    return {
      enseignant_id: t.id,
      enseignant_nom: t.nom_complet,
      statut_enseignant: t.statut_enseignant ?? 'PERMANENT',
      grade,
      nb_cm: nbCm,
      nb_td: nbTd,
      nb_tp: nbTp,
      ponderation_td: params.ponderation_td,
      ponderation_tp: params.ponderation_tp,
      volume_hebdo_h: volume,
      charge_reference_h: refLoad,
      ecart_h: ecart,
      statut_charge: statutCharge,
      modules_affectes: modCodes,
      affectations_count: mine.length,
    };
  });

  const sousChargeCount = workloads.filter(
    (w) => w.statut_enseignant === 'PERMANENT' && w.statut_charge === 'SOUS_CHARGE'
  ).length;
  const surchargeCount = workloads.filter((w) => w.statut_charge === 'SURCHARGE').length;

  return {
    coverage,
    workloads,
    summary: {
      totalNeeded,
      totalCovered,
      uncoveredCount,
      overcoveredCount,
      sousChargeCount,
      surchargeCount,
    },
  };
}

function buildTargetSlotsForBesoin(
  besoin: BesoinMatiere,
  departementId: string
): Array<{
  type: 'CM' | 'TD' | 'TP';
  section_id: string | null;
  groupe_id: string | null;
  cible_label: string;
}> {
  const deptSections = store.sections.filter((s) => s.departement_id === departementId);
  const deptGroups = store.groupes.filter((g) => g.departement_id === departementId);
  const targets: Array<{
    type: 'CM' | 'TD' | 'TP';
    section_id: string | null;
    groupe_id: string | null;
    cible_label: string;
  }> = [];

  for (let i = 0; i < Math.max(0, besoin.cm_sections); i += 1) {
    const sec = deptSections[i] ?? deptSections[0] ?? null;
    targets.push({
      type: 'CM',
      section_id: sec?.id ?? null,
      groupe_id: null,
      cible_label: sec ? sec.code : `Section ${i + 1}`,
    });
  }

  for (let i = 0; i < Math.max(0, besoin.td_groupes); i += 1) {
    const grp = deptGroups[i] ?? null;
    targets.push({
      type: 'TD',
      section_id: grp?.section_id ?? deptSections[0]?.id ?? null,
      groupe_id: grp?.id ?? null,
      cible_label: grp ? `TD ${grp.code}` : `TD G${i + 1}`,
    });
  }

  for (let i = 0; i < Math.max(0, besoin.tp_groupes); i += 1) {
    const grp = deptGroups[i] ?? null;
    targets.push({
      type: 'TP',
      section_id: grp?.section_id ?? deptSections[0]?.id ?? null,
      groupe_id: grp?.id ?? null,
      cible_label: grp ? `TP ${grp.code}` : `TP G${i + 1}`,
    });
  }

  return targets;
}

/**
 * Proposes an automatic workload allocation for a campaign (V-04):
 * - Prioritizes teachers' ranked choices (rang 1 > rang 2 > rang 3...)
 * - Balances loads relative to each teacher's grade reference hours (RG-18)
 * - Leaves any need without matching wishes as NON_COUVERT so N1 can assign vacataires (V-05)
 */
export function autoProposeAllocations(campagne: CampagneVoeux): AffectationCharge[] {
  const params = getDeptParams(campagne.departement_id);
  const campWishes: VoeuEnseignant[] = store.voeux.filter((v) => v.campagne_id === campagne.id);
  const { permanents } = getDepartmentTeachers(campagne.departement_id);
  const permanentMap = new Map(permanents.map((t) => [t.id, t]));

  // Keep any direct vacataire assignments or manual assignments already saved? Replace auto proposals cleanly
  const existingDirect = store.affectations.filter(
    (a) => a.campagne_id === campagne.id && a.origine === 'DIRECTE_VACATAIRE'
  );

  const proposed: AffectationCharge[] = [...existingDirect];
  const hoursByTeacher = new Map<string, number>();

  for (const t of permanents) {
    hoursByTeacher.set(t.id, 0);
  }

  const nowIso = new Date().toISOString();

  // Build all demand units
  const units: Array<{
    module_id: string;
    type: 'CM' | 'TD' | 'TP';
    section_id: string | null;
    groupe_id: string | null;
    cible_label: string;
  }> = [];

  for (const besoin of campagne.besoins) {
    const slots = buildTargetSlotsForBesoin(besoin, campagne.departement_id);
    for (const slot of slots) {
      const alreadyCovered = proposed.some(
        (a) =>
          a.module_id === besoin.module_id &&
          a.type === slot.type &&
          a.cible_label === slot.cible_label
      );
      if (!alreadyCovered) {
        units.push({
          module_id: besoin.module_id,
          ...slot,
        });
      }
    }
  }

  // Sort CM first, then TD, then TP
  const typeWeight = { CM: 0, TD: 1, TP: 2 };
  units.sort((a, b) => typeWeight[a.type] - typeWeight[b.type]);

  for (const unit of units) {
    const unitHours =
      (unit.type === 'CM'
        ? 1
        : unit.type === 'TD'
          ? params.ponderation_td
          : params.ponderation_tp) * 1.5;

    // Find permanent teachers who explicitly wished for this (module_id, type)
    const candidates: Array<{
      teacher: Utilisateur;
      rang: number;
      currentHours: number;
      refHours: number;
      score: number;
    }> = [];

    for (const wish of campWishes) {
      const teacher = permanentMap.get(wish.enseignant_id);
      if (!teacher) continue;

      const matchingChoice = wish.choix.find((c) => {
        if (c.module_id !== unit.module_id) return false;
        const allowedTypes = c.types && c.types.length > 0 ? c.types : [c.type];
        return allowedTypes.includes(unit.type);
      });
      if (!matchingChoice) continue;

      const currentHours = hoursByTeacher.get(teacher.id) ?? 0;
      const grade = teacher.grade ?? 'MCB';
      const refHours = params.charges_reference[grade] ?? 9;
      // Lower score is better: prioritize rank (×10), then under-loaded teachers, then avoiding surcharge
      const wouldExceedPenalty = currentHours + unitHours > refHours ? 12 : 0;
      const loadRatio = currentHours / Math.max(1, refHours);
      const score = matchingChoice.rang * 10 + loadRatio * 5 + wouldExceedPenalty;

      candidates.push({
        teacher,
        rang: matchingChoice.rang,
        currentHours,
        refHours,
        score,
      });
    }

    if (candidates.length === 0) {
      // Leave uncovered (NON_COUVERT) so N1 clearly sees uncovered need and can assign a vacataire (V-05)!
      continue;
    }

    candidates.sort((a, b) => a.score - b.score);
    const chosen = candidates[0];

    hoursByTeacher.set(chosen.teacher.id, chosen.currentHours + unitHours);
    proposed.push({
      id: crypto.randomUUID(),
      campagne_id: campagne.id,
      enseignant_id: chosen.teacher.id,
      module_id: unit.module_id,
      type: unit.type,
      section_id: unit.section_id,
      groupe_id: unit.groupe_id,
      cible_label: unit.cible_label,
      origine: 'VOEU_AUTO',
      statut: 'PROPOSEE',
      rang_voeu: chosen.rang,
      created_at: nowIso,
      updated_at: nowIso,
    });
  }

  // Replace campaign allocations in store
  store.affectations = store.affectations
    .filter((a) => a.campagne_id !== campagne.id)
    .concat(proposed);

  return proposed;
}

export async function generateM0ChargesPdf(campagne: CampagneVoeux): Promise<Buffer> {
  const { coverage, workloads, summary } = computeCampaignCoverageAndWorkloads(campagne);
  const dept = store.departements.find((d) => d.id === campagne.departement_id);

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width - 80;
    doc.rect(40, 36, pageWidth, 64).fillAndStroke('#FBFBFD', '#E5E5EA');
    doc
      .fillColor('#00752E')
      .font('Helvetica-Bold')
      .fontSize(11)
      .text('UNIVERSITE BADJI MOKHTAR - ANNABA · PLATEFORME ITTAR', 52, 46, {
        width: pageWidth - 24,
        align: 'center',
      });
    doc
      .fillColor('#1D1D1F')
      .font('Helvetica-Bold')
      .fontSize(13)
      .text(`RECAPITULATIF DES CHARGES PEDAGOGIQUES (${campagne.semestre})`, 52, 63, {
        width: pageWidth - 24,
        align: 'center',
      });
    doc
      .fillColor('#6E6E73')
      .font('Helvetica')
      .fontSize(8.5)
      .text(
        `Departement ${dept?.nom ?? campagne.departement_id} · Besoins couverts: ${summary.totalCovered}/${summary.totalNeeded}`,
        52,
        82,
        { width: pageWidth - 24, align: 'center' }
      );

    let y = 114;
    doc
      .fillColor('#00752E')
      .font('Helvetica-Bold')
      .fontSize(10)
      .text('1. VOLUME HORAIRE PAR ENSEIGNANT (RG-15 & RG-18)', 40, y);
    y += 18;

    doc.rect(40, y, pageWidth, 20).fillAndStroke('#EAF6EE', '#E5E5EA');
    doc.fillColor('#00752E').font('Helvetica-Bold').fontSize(8);
    doc.text('Enseignant', 46, y + 6);
    doc.text('Statut/Grade', 200, y + 6);
    doc.text('CM / TD / TP', 280, y + 6);
    doc.text('Vol (h)', 365, y + 6);
    doc.text('Ref (h)', 415, y + 6);
    doc.text('Ecart', 465, y + 6);
    y += 20;

    for (const w of workloads) {
      if (y > doc.page.height - 90) {
        doc.addPage();
        y = 44;
      }
      doc.rect(40, y, pageWidth, 19).fillAndStroke('#FFFFFF', '#E5E5EA');
      doc.fillColor('#1D1D1F').font('Helvetica').fontSize(8);
      doc.text(w.enseignant_nom, 46, y + 5, { width: 150, ellipsis: true });
      doc.text(`${w.statut_enseignant === 'VACATAIRE' ? 'VAC' : 'PERM'} · ${w.grade}`, 200, y + 5);
      doc.text(`${w.nb_cm} / ${w.nb_td} / ${w.nb_tp}`, 280, y + 5);
      doc.text(`${w.volume_hebdo_h}h`, 365, y + 5);
      doc.text(`${w.charge_reference_h}h`, 415, y + 5);
      doc
        .fillColor(
          w.statut_charge === 'SURCHARGE'
            ? '#DC220B'
            : w.statut_charge === 'SOUS_CHARGE'
              ? '#D97706'
              : '#00752E'
        )
        .font('Helvetica-Bold')
        .text(`${w.ecart_h > 0 ? '+' : ''}${w.ecart_h}h (${w.statut_charge})`, 465, y + 5, {
          width: 85,
        });
      y += 19;
    }

    y += 16;
    if (y > doc.page.height - 120) {
      doc.addPage();
      y = 44;
    }
    doc
      .fillColor('#00752E')
      .font('Helvetica-Bold')
      .fontSize(10)
      .text('2. COUVERTURE DES BESOINS PAR MATIERE', 40, y);
    y += 18;

    for (const row of coverage) {
      if (y > doc.page.height - 70) {
        doc.addPage();
        y = 44;
      }
      doc.rect(40, y, pageWidth, 18).fillAndStroke('#FBFBFD', '#E5E5EA');
      doc.fillColor('#1D1D1F').font('Helvetica').fontSize(8);
      doc.text(`${row.module_code} — ${row.type}`, 46, y + 5);
      doc.text(`Besoin: ${row.needed} · Affecte: ${row.assigned}`, 220, y + 5);
      doc
        .fillColor(row.status === 'NON_COUVERT' ? '#DC220B' : row.status === 'SUR_COUVERTURE' ? '#D97706' : '#00752E')
        .font('Helvetica-Bold')
        .text(row.status, 420, y + 5);
      y += 18;
    }

    doc.end();
  });
}
