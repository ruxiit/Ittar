import PDFDocument from 'pdfkit';
import { TIME_SLOTS, WORKING_DAYS } from '../config/timetable.constants.js';
import store from '../data/store.js';
import { computeTeacherHoursRG15, getDepartmentTeachers, getDeptParams } from './wishes.service.js';

function createPdfDoc(title: string, subtitle: string): {
  doc: PDFKit.PDFDocument;
  getBuffer: () => Promise<Buffer>;
  pageWidth: number;
} {
  const doc = new PDFDocument({ size: 'A4', margin: 36, layout: 'landscape' });
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const getBuffer = () =>
    new Promise<Buffer>((resolve, reject) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
    });

  const pageWidth = doc.page.width - 72;
  doc.rect(36, 28, pageWidth, 54).fillAndStroke('#FBFBFD', '#E5E5EA');
  doc
    .fillColor('#00752E')
    .font('Helvetica-Bold')
    .fontSize(10)
    .text('UNIVERSITE BADJI MOKHTAR - ANNABA (UBMA) · PUI R2 PEDAGOGIE · ITTAR', 48, 36, {
      width: pageWidth - 24,
      align: 'center',
    });
  doc
    .fillColor('#1D1D1F')
    .font('Helvetica-Bold')
    .fontSize(13)
    .text(title, 48, 50, { width: pageWidth - 24, align: 'center' });
  doc
    .fillColor('#6E6E73')
    .font('Helvetica')
    .fontSize(8.5)
    .text(subtitle, 48, 67, { width: pageWidth - 24, align: 'center' });

  return { doc, getBuffer, pageWidth };
}

function getActiveEdtIds(): Set<string> {
  return new Set(
    store.emplois_du_temps
      .filter((e) => e.statut !== 'ARCHIVE' && !(e.statut === 'BROUILLON' && e.replaces_edt_id))
      .map((e) => e.id)
  );
}

function getActiveEditionSeances() {
  const activeEdts = getActiveEdtIds();
  return store.seances.filter((s) => {
    if (s.archivee || s.statut === 'ANNULEE') return false;
    const edtId = s.emploi_du_temps_id ?? s.emploi_id;
    return !edtId || activeEdts.has(edtId);
  });
}

export function computeRoomOccupancyStats(salleCode: string) {
  const code = salleCode.trim().toUpperCase();
  const salle = store.salles.find((s) => s.code.toUpperCase() === code) ?? null;
  const gridSlots = TIME_SLOTS.slice(0, 6);
  const totalSlots = WORKING_DAYS.length * gridSlots.length;
  const active = getActiveEditionSeances().filter(
    (s) => s.salle_code.toUpperCase() === code
  );
  const uniqueSlots = new Set(
    active.map((s) => `${(s.jour_semaine ?? '').toUpperCase()}|${s.creneau_horaire ?? ''}`)
  );
  const occupiedCount = uniqueSlots.size;
  const occupancyPct = totalSlots > 0 ? Math.round((occupiedCount / totalSlots) * 100) : 0;
  return { code, salle, gridSlots, totalSlots, active, occupiedCount, occupancyPct };
}

/**
 * D-01: Emploi du temps par spécialité (PDF)
 */
export async function generateEdtSpecialitePdf(specialite: string, departementId?: string): Promise<Buffer> {
  const dept = store.departements.find((d) => d.id === departementId) ?? store.departements[0];
  const sections = store.sections.filter(
    (s) => (!departementId || s.departement_id === departementId) && (!specialite || s.filiere === specialite)
  );
  const sectionIds = new Set(sections.map((s) => s.id));
  const seances = getActiveEditionSeances().filter(
    (s) => s.type !== 'EMD' && sectionIds.has(s.section_id)
  );

  const { doc, getBuffer, pageWidth } = createPdfDoc(
    `EMPLOI DU TEMPS — SPECIALITE ${specialite || dept?.nom || 'INFO'}`,
    `Departement ${dept?.nom ?? ''} · Sections : ${sections.map((s) => s.code).join(', ')}`
  );

  const modMap = new Map(store.modules.map((m) => [m.id, m]));
  const grpMap = new Map(store.groupes.map((g) => [g.id, g]));
  const userMap = new Map(store.utilisateurs.map((u) => [u.id, u]));

  let y = 96;
  doc.rect(36, y, pageWidth, 20).fillAndStroke('#EAF6EE', '#E5E5EA');
  doc.fillColor('#00752E').font('Helvetica-Bold').fontSize(8);
  doc.text('Jour', 42, y + 6);
  doc.text('Creneau', 110, y + 6);
  doc.text('Section / Groupe', 195, y + 6);
  doc.text('Type', 310, y + 6);
  doc.text('Matiere', 355, y + 6);
  doc.text('Enseignant', 525, y + 6);
  doc.text('Salle', 690, y + 6);
  y += 20;

  for (const s of seances) {
    if (y > doc.page.height - 50) {
      doc.addPage();
      y = 36;
    }
    const mod = modMap.get(s.module_id);
    const grp = s.groupe_id ? grpMap.get(s.groupe_id) : null;
    const sec = sections.find((x) => x.id === s.section_id);
    const ens = userMap.get(s.enseignant_id);
    doc.rect(36, y, pageWidth, 18).fillAndStroke('#FFFFFF', '#E5E5EA');
    doc.fillColor('#1D1D1F').font('Helvetica').fontSize(8);
    doc.text(s.jour_semaine ?? '', 42, y + 5, { width: 65 });
    doc.text(s.creneau_horaire ?? '', 110, y + 5, { width: 80 });
    doc.text(`${sec?.code ?? ''} ${grp ? `/ ${grp.code}` : '(Section)'}`, 195, y + 5, { width: 110 });
    doc.text(s.type ?? 'CM', 310, y + 5, { width: 40 });
    doc.text(`${mod?.code ?? ''} - ${mod?.nom ?? ''}`, 355, y + 5, { width: 165, ellipsis: true });
    doc.text(ens?.nom_complet ?? '', 525, y + 5, { width: 160, ellipsis: true });
    doc.text(s.salle_code, 690, y + 5, { width: 80 });
    y += 18;
  }

  doc.end();
  return getBuffer();
}

/**
 * D-02: Planning des EMD par spécialité (PDF)
 */
export async function generateEmdSpecialitePdf(specialite: string, departementId?: string): Promise<Buffer> {
  const dept = store.departements.find((d) => d.id === departementId) ?? store.departements[0];
  const sections = store.sections.filter(
    (s) => (!departementId || s.departement_id === departementId) && (!specialite || s.filiere === specialite)
  );
  const sectionIds = new Set(sections.map((s) => s.id));
  const emdsFromSeances = getActiveEditionSeances().filter(
    (s) => s.type === 'EMD' && sectionIds.has(s.section_id)
  );
  const emdsFromSchedules = store.exam_schedules
    .filter((sch) => !departementId || sch.departement_id === departementId)
    .flatMap((sch) =>
      sch.entries
        .filter((entry) => sectionIds.has(entry.classId) || !specialite)
        .map((entry) => ({
          date_seance: entry.date,
          jour_semaine: entry.jourSemaine,
          creneau_horaire: entry.timeSlot,
          module_code: entry.moduleCode,
          module_nom: entry.moduleName,
          section_code: entry.className,
          salle_code: entry.amphiName,
          surveillants_label: entry.professorName,
        }))
    );

  const { doc, getBuffer, pageWidth } = createPdfDoc(
    `PLANNING DES EXAMENS (EMD) — ${specialite || dept?.nom || 'INFO'}`,
    `Departement ${dept?.nom ?? ''}`
  );

  const modMap = new Map(store.modules.map((m) => [m.id, m]));
  const userMap = new Map(store.utilisateurs.map((u) => [u.id, u]));

  let y = 96;
  doc.rect(36, y, pageWidth, 20).fillAndStroke('#EAF6EE', '#E5E5EA');
  doc.fillColor('#00752E').font('Helvetica-Bold').fontSize(8);
  doc.text('Date / Jour', 42, y + 6);
  doc.text('Creneau', 155, y + 6);
  doc.text('Matiere', 240, y + 6);
  doc.text('Section', 420, y + 6);
  doc.text('Salle', 515, y + 6);
  doc.text('Surveillant(s)', 590, y + 6);
  y += 20;

  const combinedRows = [
    ...emdsFromSeances.map((e) => {
      const mod = modMap.get(e.module_id);
      const sec = sections.find((x) => x.id === e.section_id);
      const survNames = (e.surveillants && e.surveillants.length > 0 ? e.surveillants : [e.enseignant_id])
        .map((id) => userMap.get(id)?.nom_complet ?? id)
        .join(', ');
      return {
        date_seance: e.date_seance ?? '',
        jour_semaine: e.jour_semaine ?? '',
        creneau_horaire: e.creneau_horaire ?? '',
        module_code: mod?.code ?? '',
        module_nom: mod?.nom ?? '',
        section_code: sec?.code ?? '',
        salle_code: e.salle_code,
        surveillants_label: survNames,
      };
    }),
    ...emdsFromSchedules,
  ];

  if (combinedRows.length === 0) {
    doc.fillColor('#6E6E73').font('Helvetica').fontSize(10).text('Aucun EMD publie pour cette specialite.', 42, y + 12);
  } else {
    for (const e of combinedRows) {
      if (y > doc.page.height - 50) {
        doc.addPage();
        y = 36;
      }
      doc.rect(36, y, pageWidth, 18).fillAndStroke('#FFFFFF', '#E5E5EA');
      doc.fillColor('#1D1D1F').font('Helvetica').fontSize(8);
      doc.text(`${e.date_seance} (${e.jour_semaine})`, 42, y + 5, { width: 110 });
      doc.text(e.creneau_horaire, 155, y + 5, { width: 80 });
      doc.text(`${e.module_code} - ${e.module_nom}`, 240, y + 5, { width: 175, ellipsis: true });
      doc.text(e.section_code, 420, y + 5, { width: 90 });
      doc.text(e.salle_code, 515, y + 5, { width: 70 });
      doc.text(e.surveillants_label, 590, y + 5, { width: 175, ellipsis: true });
      y += 18;
    }
  }

  doc.end();
  return getBuffer();
}

/**
 * D-03: Emploi du temps par enseignant (PDF)
 */
export async function generateEdtEnseignantPdf(enseignantId: string): Promise<Buffer> {
  const teacher = store.utilisateurs.find((u) => u.id === enseignantId);
  const dept = store.departements.find((d) => d.id === teacher?.departement_id);
  const seances = getActiveEditionSeances().filter(
    (s) => s.enseignant_id === enseignantId
  );

  const { doc, getBuffer, pageWidth } = createPdfDoc(
    `EMPLOI DU TEMPS ENSEIGNANT — ${teacher?.nom_complet ?? enseignantId}`,
    `Departement ${dept?.nom ?? ''} · Grade : ${teacher?.grade ?? 'MCB'}`
  );

  const modMap = new Map(store.modules.map((m) => [m.id, m]));
  const grpMap = new Map(store.groupes.map((g) => [g.id, g]));
  const secMap = new Map(store.sections.map((s) => [s.id, s]));

  let y = 96;
  doc.rect(36, y, pageWidth, 20).fillAndStroke('#EAF6EE', '#E5E5EA');
  doc.fillColor('#00752E').font('Helvetica-Bold').fontSize(8);
  doc.text('Jour', 42, y + 6);
  doc.text('Creneau', 120, y + 6);
  doc.text('Matiere', 210, y + 6);
  doc.text('Type', 420, y + 6);
  doc.text('Section / Groupe', 475, y + 6);
  doc.text('Salle', 630, y + 6);
  y += 20;

  for (const s of seances) {
    if (y > doc.page.height - 50) {
      doc.addPage();
      y = 36;
    }
    const mod = modMap.get(s.module_id);
    const grp = s.groupe_id ? grpMap.get(s.groupe_id) : null;
    const sec = secMap.get(s.section_id);
    doc.rect(36, y, pageWidth, 18).fillAndStroke('#FFFFFF', '#E5E5EA');
    doc.fillColor('#1D1D1F').font('Helvetica').fontSize(8);
    doc.text(s.jour_semaine ?? '', 42, y + 5);
    doc.text(s.creneau_horaire ?? '', 120, y + 5);
    doc.text(`${mod?.code ?? ''} - ${mod?.nom ?? ''}`, 210, y + 5, { width: 200, ellipsis: true });
    doc.text(s.type ?? 'CM', 420, y + 5);
    doc.text(grp ? `${sec?.code ?? ''} / ${grp.code}` : `${sec?.code ?? ''} (Section)`, 475, y + 5);
    doc.text(s.salle_code, 630, y + 5);
    y += 18;
  }

  doc.end();
  return getBuffer();
}

/**
 * D-04: Plan d'occupation d'une salle (PDF)
 */
export async function generateOccupationSallePdf(salleCode: string): Promise<Buffer> {
  const { code, salle, gridSlots, totalSlots, active, occupiedCount, occupancyPct } =
    computeRoomOccupancyStats(salleCode);

  const { doc, getBuffer, pageWidth } = createPdfDoc(
    `PLAN D'OCCUPATION DE SALLE — ${code}`,
    `${salle?.nom ?? code} (${salle?.type ?? 'TD'}, ${salle?.capacite ?? 40} places) · Taux d'occupation : ${occupiedCount}/${totalSlots} creneaux (${occupancyPct}%)`
  );

  const modMap = new Map(store.modules.map((m) => [m.id, m]));
  const colW = (pageWidth - 90) / WORKING_DAYS.length;

  let y = 96;
  doc.rect(36, y, 90, 22).fillAndStroke('#EAF6EE', '#E5E5EA');
  doc.fillColor('#00752E').font('Helvetica-Bold').fontSize(8).text('Creneau', 42, y + 7);
  WORKING_DAYS.forEach((d, idx) => {
    const x = 36 + 90 + idx * colW;
    doc.rect(x, y, colW, 22).fillAndStroke('#EAF6EE', '#E5E5EA');
    doc.fillColor('#00752E').font('Helvetica-Bold').fontSize(8).text(d, x + 6, y + 7, { width: colW - 12 });
  });
  y += 22;

  for (const slot of gridSlots) {
    doc.rect(36, y, 90, 32).fillAndStroke('#F5F5F7', '#E5E5EA');
    doc.fillColor('#1D1D1F').font('Helvetica-Bold').fontSize(7.5).text(slot, 42, y + 11);
    WORKING_DAYS.forEach((d, idx) => {
      const x = 36 + 90 + idx * colW;
      const hit = active.find((s) => s.jour_semaine === d && s.creneau_horaire === slot);
      doc.rect(x, y, colW, 32).fillAndStroke(hit ? '#EAF6EE' : '#FFFFFF', '#E5E5EA');
      if (hit) {
        const mod = modMap.get(hit.module_id);
        doc.fillColor('#00752E').font('Helvetica-Bold').fontSize(7.5).text(`${mod?.code ?? ''} (${hit.type ?? 'CM'})`, x + 5, y + 11, { width: colW - 10 });
      } else {
        doc.fillColor('#9CA3AF').font('Helvetica').fontSize(7).text('Libre', x + 5, y + 11);
      }
    });
    y += 32;
  }

  doc.end();
  return getBuffer();
}

/**
 * D-05: Volume horaire hebdomadaire d'un enseignant (RG-15 & RG-18)
 */
export async function generateVolumeHoraireEnseignantPdf(enseignantId: string): Promise<Buffer> {
  const teacher = store.utilisateurs.find((u) => u.id === enseignantId);
  const deptId = teacher?.departement_id ?? store.departements[0]?.id ?? '';
  const dept = store.departements.find((d) => d.id === deptId);
  const params = getDeptParams(deptId);

  const seances = getActiveEditionSeances().filter(
    (s) => s.type !== 'EMD' && s.enseignant_id === enseignantId
  );
  const nbCm = seances.filter((s) => s.type === 'CM').length;
  const nbTd = seances.filter((s) => s.type === 'TD').length;
  const nbTp = seances.filter((s) => s.type === 'TP').length;
  const volume = computeTeacherHoursRG15(nbCm, nbTd, nbTp, params);
  const grade = teacher?.grade ?? 'MCB';
  const refLoad = params.charges_reference[grade] ?? 9;
  const ecart = Number((volume - refLoad).toFixed(2));

  const { doc, getBuffer, pageWidth } = createPdfDoc(
    `VOLUME HORAIRE HEBDOMADAIRE (RG-15) — ${teacher?.nom_complet ?? enseignantId}`,
    `Departement ${dept?.nom ?? ''} · Grade : ${grade} · Charge de reference : ${refLoad}h`
  );

  let y = 104;
  doc.rect(36, y, pageWidth, 64).fillAndStroke('#F5F5F7', '#E5E5EA');
  doc.fillColor('#1D1D1F').font('Helvetica-Bold').fontSize(10);
  doc.text(`Seances CM : ${nbCm} (coef 1.0)   |   Seances TD : ${nbTd} (ponderation ${params.ponderation_td})   |   Seances TP : ${nbTp} (ponderation ${params.ponderation_tp})`, 50, y + 14);
  doc.fillColor('#00752E').fontSize(12).text(`Total hebdomadaire = (${nbCm} + ${nbTd} x ${params.ponderation_td} + ${nbTp} x ${params.ponderation_tp}) x 1.5h = ${volume} h`, 50, y + 36);
  y += 80;

  doc.rect(36, y, pageWidth, 34).fillAndStroke('#FFFFFF', '#E5E5EA');
  doc.fillColor(ecart > 0 ? '#DC220B' : ecart < 0 ? '#D97706' : '#00752E').font('Helvetica-Bold').fontSize(11).text(
    `Ecart a la charge de reference (${refLoad}h) : ${ecart > 0 ? '+' : ''}${ecart}h (${ecart > 0 ? 'SURCHARGE' : ecart < 0 ? 'SOUS-CHARGE' : 'CONFORME'})`,
    50,
    y + 11
  );

  doc.end();
  return getBuffer();
}

export function listAllDepartmentTeachers(): Array<{ id: string; nom_complet: string }> {
  const { all } = getDepartmentTeachers(store.departements[0]?.id ?? '');
  return all.map((u) => ({ id: u.id, nom_complet: u.nom_complet }));
}
