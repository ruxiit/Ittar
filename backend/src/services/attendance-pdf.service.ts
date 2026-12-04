import PDFDocument from 'pdfkit';

export interface GroupAttendanceReportRow {
  matricule: string;
  nom_complet: string;
  module_code: string;
  total_seances: number;
  present_count: number;
  justified_count: number;
  absent_count: number;
  total_absences_count: number;
  max_unjustified: number;
  max_total_absences: number;
  threshold_exceeded: boolean;
}

export interface GroupAttendanceReportData {
  faculte_nom: string;
  departement_nom: string;
  groupe_code: string;
  groupe_nom: string;
  module_label: string;
  generated_by: string;
  generated_at: string;
  rows: GroupAttendanceReportRow[];
}

/**
 * Generates an official Light-Mode UBMA attendance deliberation report PDF (P-06).
 */
export async function generateGroupAttendanceReportPdf(
  data: GroupAttendanceReportData
): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 40,
      info: {
        Title: `Rapport Assiduite - ${data.groupe_code}`,
        Author: 'Universite Badji Mokhtar - Annaba (UBMA) - Plateforme Ittar',
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', (err: Error) => reject(err));

    const pageWidth = doc.page.width - 80;
    const green = '#00752E';
    const red = '#DC220B';
    const dark = '#1D1D1F';
    const muted = '#6E6E73';
    const border = '#E5E5EA';
    const bgTint = '#F5F5F7';

    // Header band
    doc.rect(40, 36, pageWidth, 68).fillAndStroke('#FBFBFD', border);
    doc
      .fillColor(green)
      .font('Helvetica-Bold')
      .fontSize(11)
      .text('UNIVERSITE BADJI MOKHTAR - ANNABA (UBMA) · PLATEFORME ITTAR', 52, 46, {
        width: pageWidth - 24,
        align: 'center',
      });
    doc
      .fillColor(dark)
      .font('Helvetica-Bold')
      .fontSize(13)
      .text("RAPPORT D'ASSIDUITE POUR LE JURY DE DELIBERATION", 52, 64, {
        width: pageWidth - 24,
        align: 'center',
      });
    doc
      .fillColor(muted)
      .font('Helvetica')
      .fontSize(8.5)
      .text(`${data.faculte_nom} · Departement ${data.departement_nom}`, 52, 84, {
        width: pageWidth - 24,
        align: 'center',
      });

    // Metadata box
    doc.rect(40, 114, pageWidth, 44).fillAndStroke(bgTint, border);
    doc
      .fillColor(dark)
      .font('Helvetica-Bold')
      .fontSize(9)
      .text(`Groupe : ${data.groupe_code} (${data.groupe_nom})`, 52, 123);
    doc
      .font('Helvetica')
      .fontSize(8.5)
      .fillColor(muted)
      .text(`Module : ${data.module_label}`, 52, 138);
    doc
      .text(`Genere par : ${data.generated_by}`, 310, 123, { width: 225, align: 'right' })
      .text(`Date : ${new Date(data.generated_at).toLocaleString('fr-FR')}`, 310, 138, {
        width: 225,
        align: 'right',
      });

    // Table header
    let y = 172;
    const cols = {
      matricule: 44,
      nom: 118,
      mod: 256,
      pres: 312,
      just: 348,
      abs: 384,
      tot: 426,
      statut: 472,
    };

    const drawTableHeader = (topY: number) => {
      doc.rect(40, topY, pageWidth, 22).fillAndStroke('#EAF6EE', border);
      doc.fillColor(green).font('Helvetica-Bold').fontSize(8);
      doc.text('Matricule', cols.matricule, topY + 7);
      doc.text('Etudiant', cols.nom, topY + 7);
      doc.text('Module', cols.mod, topY + 7);
      doc.text('Pres.', cols.pres, topY + 7);
      doc.text('Just.', cols.just, topY + 7);
      doc.text('NJ /3', cols.abs, topY + 7);
      doc.text('Tot /5', cols.tot, topY + 7);
      doc.text('Statut Jury', cols.statut, topY + 7);
    };

    drawTableHeader(y);
    y += 22;

    for (let i = 0; i < data.rows.length; i += 1) {
      if (y > doc.page.height - 80) {
        doc.addPage();
        y = 44;
        drawTableHeader(y);
        y += 22;
      }

      const row = data.rows[i];
      const rowFill = row.threshold_exceeded
        ? '#FDECEB'
        : i % 2 === 1
          ? '#FBFBFD'
          : '#FFFFFF';

      doc.rect(40, y, pageWidth, 20).fillAndStroke(rowFill, border);
      doc.fillColor(dark).font('Helvetica').fontSize(8);
      doc.text(row.matricule || '-', cols.matricule, y + 6, { width: 70 });
      doc.text(row.nom_complet, cols.nom, y + 6, { width: 132, ellipsis: true });
      doc.text(row.module_code, cols.mod, y + 6, { width: 52 });
      doc.text(String(row.present_count), cols.pres, y + 6, { width: 32 });
      doc.text(String(row.justified_count), cols.just, y + 6, { width: 32 });
      doc.text(`${row.absent_count}/${row.max_unjustified}`, cols.abs, y + 6, { width: 38 });

      doc
        .fillColor(row.threshold_exceeded ? red : green)
        .font('Helvetica-Bold')
        .text(`${row.total_absences_count}/${row.max_total_absences}`, cols.tot, y + 6, {
          width: 40,
        });

      doc
        .fillColor(row.threshold_exceeded ? red : green)
        .font('Helvetica-Bold')
        .text(row.threshold_exceeded ? 'CHEF DEPT' : 'CONFORME', cols.statut, y + 6, {
          width: 80,
        });

      y += 20;
    }

    // Summary footer
    const flaggedCount = data.rows.filter((r) => r.threshold_exceeded).length;
    const summaryY = Math.min(y + 14, doc.page.height - 60);
    doc.rect(40, summaryY, pageWidth, 28).fillAndStroke(bgTint, border);
    doc
      .fillColor(dark)
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .text(
        `Total lignes : ${data.rows.length}   |   Cas atteignant le seuil (3 NJ ou 5 total) : ${flaggedCount}`,
        52,
        summaryY + 9
      );

    doc.end();
  });
}
