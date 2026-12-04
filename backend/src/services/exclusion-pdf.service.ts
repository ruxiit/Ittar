import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import config from '../../config/index.js';
import type { DecisionExclusion } from '../types/domain.js';

export interface ExclusionPdfData {
  id: string;
  statut: DecisionExclusion['statut'];
  etudiant_nom: string;
  etudiant_matricule: string | null;
  module_code: string;
  module_nom: string;
  nb_absences_non_justifiees: number;
  nb_absences_justifiees: number;
  nb_absences_totales: number;
  max_absences_non_justifiees: number;
  max_absences_totales: number;
  nb_total_seances: number;
  motif: string | null;
  commentaire_decision: string | null;
  date_proposition: string;
  date_decision: string | null;
  pdf_verification_code: string;
  proposee_par_nom?: string | null;
  validee_par_nom?: string | null;
  departement_nom?: string | null;
  faculte_nom?: string | null;
  frontendBaseUrl?: string | null;
}

function formatDateFr(iso: string | null | undefined): string {
  if (!iso) return 'En attente';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('fr-FR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

function formatStatutLabel(statut: DecisionExclusion['statut']): string {
  switch (statut) {
    case 'CONFIRMEE':
      return 'CONFIRMEE (EXCLUSION EXECUTORIE)';
    case 'REFUSEE':
      return 'REFUSEE PAR LE DOYEN';
    case 'EXONERE':
      return 'JUSTIFICATIFS ACCEPTES (CHEF DEPT)';
    case 'EN_ATTENTE_CHEF':
      return 'EN ATTENTE EXAMEN CHEF DE DEPARTEMENT';
    default:
      return 'TRANSMISE AU DOYEN (N2)';
  }
}

/**
 * Generates an official UBMA Light-Mode PDF decision buffer with embedded verification QR code.
 */
export async function generateExclusionPdfBuffer(data: ExclusionPdfData): Promise<Buffer> {
  const baseFrontendUrl = (
    data.frontendBaseUrl ||
    config.app.corsOrigin ||
    'http://localhost:3000'
  ).replace(/\/+$/, '');
  const verifyUrl = `${baseFrontendUrl}/verify/${encodeURIComponent(data.pdf_verification_code)}`;
  const qrBuffer = await QRCode.toBuffer(verifyUrl, {
    type: 'png',
    width: 140,
    margin: 1,
    errorCorrectionLevel: 'M',
  });

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 48,
      info: {
        Title: `Decision Exclusion - ${data.etudiant_nom} - ${data.module_code}`,
        Author: 'Universite Badji Mokhtar - Annaba (UBMA) - Plateforme Ittar',
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', (err: Error) => reject(err));

    const pageWidth = doc.page.width - 96;
    const primaryBlue = '#1D4ED8';
    const darkSlate = '#0F172A';
    const mutedSlate = '#475569';
    const lightBg = '#F8FAFC';
    const borderGray = '#CBD5E1';
    const accentColor = data.statut === 'CONFIRMEE' ? '#B91C1C' : primaryBlue;

    // Light-mode clean background header band
    doc.rect(48, 42, pageWidth, 74).fillAndStroke(lightBg, borderGray);

    doc
      .fillColor(darkSlate)
      .font('Helvetica-Bold')
      .fontSize(11)
      .text('RÉPUBLIQUE ALGÉRIENNE DÉMOCRATIQUE ET POPULAIRE', 60, 54, {
        width: pageWidth - 24,
        align: 'center',
      });

    doc
      .fillColor(primaryBlue)
      .font('Helvetica-Bold')
      .fontSize(10)
      .text(
        'Université Badji Mokhtar - Annaba (UBMA) · Plateforme إطار (Ittar)',
        60,
        74,
        {
          width: pageWidth - 24,
          align: 'center',
        }
      );

    doc
      .fillColor(mutedSlate)
      .font('Helvetica')
      .fontSize(9)
      .text(
        `${data.faculte_nom ?? "Faculté des Sciences de l'Ingénieur"} · Département ${data.departement_nom ?? 'Informatique'}`,
        60,
        93,
        {
          width: pageWidth - 24,
          align: 'center',
        }
      );

    // Title Banner
    doc
      .fillColor(accentColor)
      .font('Helvetica-Bold')
      .fontSize(15)
      .text("DÉCISION OFFICIELLE D'EXCLUSION PÉDAGOGIQUE", 48, 136, {
        width: pageWidth,
        align: 'center',
      });

    doc
      .fillColor(mutedSlate)
      .font('Helvetica')
      .fontSize(9.5)
      .text(`Référence dossier : ${data.id}  |  Statut : ${formatStatutLabel(data.statut)}`, 48, 160, {
        width: pageWidth,
        align: 'center',
      });

    doc.moveTo(48, 180).lineTo(48 + pageWidth, 180).strokeColor(borderGray).stroke();

    // Section 1: Student & Module Info
    let y = 198;
    doc.rect(48, y, pageWidth, 118).fillAndStroke('#FFFFFF', borderGray);

    doc
      .fillColor(primaryBlue)
      .font('Helvetica-Bold')
      .fontSize(10.5)
      .text('1. INFORMATIONS ÉTUDIANT & MODULE', 62, y + 12);

    const col1X = 62;
    const col2X = 310;
    doc.fillColor(mutedSlate).font('Helvetica').fontSize(9.5);
    doc.text('Nom complet :', col1X, y + 34);
    doc.text('Matricule :', col1X, y + 54);
    doc.text('Module :', col1X, y + 74);
    doc.text('Date de proposition :', col1X, y + 94);

    doc.fillColor(darkSlate).font('Helvetica-Bold').fontSize(9.5);
    doc.text(data.etudiant_nom, col1X + 95, y + 34, { width: 145 });
    doc.text(data.etudiant_matricule ?? 'N/A', col1X + 95, y + 54, { width: 145 });
    doc.text(`${data.module_code} — ${data.module_nom}`, col1X + 95, y + 74, { width: 350 });
    doc.text(formatDateFr(data.date_proposition), col1X + 110, y + 94, { width: 135 });

    doc.fillColor(mutedSlate).font('Helvetica').fontSize(9.5);
    doc.text('Abs. non justifiées :', col2X, y + 34);
    doc.text('Total absences :', col2X, y + 54);
    doc.text('Date de décision :', col2X, y + 94);

    doc.fillColor(accentColor).font('Helvetica-Bold').fontSize(9.5);
    doc.text(
      `${data.nb_absences_non_justifiees} / ${data.max_absences_non_justifiees} max`,
      col2X + 100,
      y + 34,
      { width: 140 }
    );
    doc.fillColor(darkSlate);
    doc.text(
      `${data.nb_absences_totales} / ${data.max_absences_totales} (${data.nb_absences_justifiees} justifiées)`,
      col2X + 100,
      y + 54,
      { width: 140 }
    );
    doc.text(formatDateFr(data.date_decision), col2X + 100, y + 94, { width: 140 });

    // Section 2: N1 Avis Motivé & N2 Décision
    y = 334;
    doc.rect(48, y, pageWidth, 165).fillAndStroke('#FFFFFF', borderGray);

    doc
      .fillColor(primaryBlue)
      .font('Helvetica-Bold')
      .fontSize(10.5)
      .text('2. MOTIVATION ET DÉCISION ADMINISTRATIVE', 62, y + 12);

    doc
      .fillColor(mutedSlate)
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .text(
        `Avis motivé du Chef de Département (N1)${data.proposee_par_nom ? ` — ${data.proposee_par_nom}` : ''} :`,
        62,
        y + 34
      );
    doc
      .fillColor(darkSlate)
      .font('Helvetica')
      .fontSize(9.5)
      .text(data.motif || 'Dépassement du seuil réglementaire d’absences non justifiées.', 62, y + 50, {
        width: pageWidth - 28,
        height: 40,
      });

    doc
      .fillColor(mutedSlate)
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .text(
        `Décision & commentaire du Doyen (N2)${data.validee_par_nom ? ` — ${data.validee_par_nom}` : ''} :`,
        62,
        y + 100
      );
    doc
      .fillColor(darkSlate)
      .font('Helvetica')
      .fontSize(9.5)
      .text(
        data.commentaire_decision ||
          (data.statut === 'CONFIRMEE'
            ? "Exclusion pédagogique confirmée conformément au règlement intérieur de l'UBMA."
            : 'En attente de décision finale du Doyen.'),
        62,
        y + 116,
        {
          width: pageWidth - 28,
          height: 40,
        }
      );

    // Section 3: Authenticity & QR Verification Box
    y = 520;
    doc.rect(48, y, pageWidth, 170).fillAndStroke(lightBg, borderGray);

    doc
      .fillColor(primaryBlue)
      .font('Helvetica-Bold')
      .fontSize(10.5)
      .text('3. AUTHENTIFICATION & VÉRIFICATION OFFICIELLE', 62, y + 14);

    doc.image(qrBuffer, 62, y + 36, { width: 116, height: 116 });

    const qrTextX = 194;
    doc
      .fillColor(darkSlate)
      .font('Helvetica-Bold')
      .fontSize(10)
      .text(`Code de vérification : ${data.pdf_verification_code}`, qrTextX, y + 42);

    doc
      .fillColor(mutedSlate)
      .font('Helvetica')
      .fontSize(9)
      .text(
        "Scannez ce QR code ou consultez l'URL officielle ci-dessous pour vérifier l'authenticité et le statut de cette décision :",
        qrTextX,
        y + 64,
        { width: pageWidth - 165 }
      );

    doc
      .fillColor(primaryBlue)
      .font('Helvetica')
      .fontSize(8.5)
      .text(verifyUrl, qrTextX, y + 98, { width: pageWidth - 165 });

    doc
      .fillColor(mutedSlate)
      .font('Helvetica')
      .fontSize(8.5)
      .text(
        `Document généré électroniquement le ${formatDateFr(new Date().toISOString())} par la plateforme Ittar (UBMA).`,
        qrTextX,
        y + 128,
        { width: pageWidth - 165 }
      );

    // Signature footer
    doc
      .fillColor(darkSlate)
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .text('Le Doyen de la Faculté (N2)', 360, 718, { width: 185, align: 'center' });
    doc
      .fillColor(mutedSlate)
      .font('Helvetica')
      .fontSize(8.5)
      .text(data.validee_par_nom ?? 'Signature numérique certifiée', 360, 734, {
        width: 185,
        align: 'center',
      });

    doc.end();
  });
}
