import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

export interface ParsedRosterStudent {
  num: number;
  nom: string;
  prenom: string;
  nom_complet: string;
  section: string;
  groupe: string;
}

export interface ParsedRosterSection {
  code: string;
  nom: string;
  studentCount: number;
  groups: Array<{
    code: string;
    studentCount: number;
  }>;
}

export interface ParsedRosterResult {
  metadata: {
    offre_de_formation: string | null;
    semestre: string | null;
    annee_academique: string | null;
  };
  sections: ParsedRosterSection[];
  students: ParsedRosterStudent[];
  pagesCount: number;
  warnings: string[];
}

interface PositionedToken {
  str: string;
  x: number;
  y: number;
}

interface ColumnBounds {
  nomStart: number;
  prenomStart: number;
  sectionStart: number;
  groupeStart: number;
}

function normalizeHeaderToken(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function clusterLines(tokens: PositionedToken[]): PositionedToken[][] {
  const sorted = [...tokens].sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: PositionedToken[][] = [];
  for (const tok of sorted) {
    if (!tok.str.trim()) continue;
    const lastLine = lines[lines.length - 1];
    if (lastLine && Math.abs(lastLine[0].y - tok.y) <= 3.5) {
      lastLine.push(tok);
    } else {
      lines.push([tok]);
    }
  }
  for (const line of lines) {
    line.sort((a, b) => a.x - b.x);
  }
  return lines;
}

function detectColumnBounds(
  line: PositionedToken[],
  allLines: PositionedToken[][]
): ColumnBounds | null {
  let numX: number | null = null;
  let nomX: number | null = null;
  let prenomX: number | null = null;
  let sectionX: number | null = null;
  let groupeX: number | null = null;

  for (const tok of line) {
    const norm = normalizeHeaderToken(tok.str);
    if (!norm) continue;
    if (norm === 'n°' || norm === 'no' || norm === 'n' || norm === 'num') {
      numX = tok.x;
    } else if (norm === 'nom' || norm.startsWith('nom ')) {
      if (nomX === null) nomX = tok.x;
    } else if (norm.includes('prenom')) {
      prenomX = tok.x;
    } else if (norm.includes('section')) {
      sectionX = tok.x;
    } else if (norm.includes('groupe') || norm.includes('group')) {
      groupeX = tok.x;
    }
  }

  if (nomX !== null && prenomX !== null && sectionX !== null && groupeX !== null) {
    // Calibrate actual left-aligned cell X coordinates from data rows (handles centered headers cleanly)
    const rowStartCounts = new Map<number, number>();
    let detectedNomLeft: number | null = null;
    for (const r of allLines) {
      const first = r[0];
      if (!first || !/^\d{1,4}$/.test(first.str.trim())) continue;
      for (const t of r.slice(1)) {
        if (!t.str.trim()) continue;
        const rx = Math.round(t.x);
        if (rx > first.x + 8 && rx < prenomX - 15) {
          detectedNomLeft = detectedNomLeft === null ? rx : Math.min(detectedNomLeft, rx);
        }
        if (rx >= nomX && rx < sectionX - 20) {
          rowStartCounts.set(rx, (rowStartCounts.get(rx) ?? 0) + 1);
        }
      }
    }

    let calibratedPrenomLeft: number | null = null;
    let bestFreq = 0;
    for (const [rx, count] of rowStartCounts.entries()) {
      if (count > bestFreq && rx > (detectedNomLeft ?? nomX) + 25) {
        bestFreq = count;
        calibratedPrenomLeft = rx;
      }
    }

    const baseNumX = numX ?? nomX - 30;
    const nomStart =
      detectedNomLeft !== null
        ? Math.min(detectedNomLeft - 3, (baseNumX + nomX) / 2)
        : (baseNumX + nomX) / 2;
    const prenomStart =
      calibratedPrenomLeft !== null && bestFreq >= 3
        ? calibratedPrenomLeft - 3
        : (nomX + prenomX) / 2;
    const sectionStart = Math.min(sectionX - 12, (prenomX + sectionX) / 2);
    const groupeStart = Math.min(groupeX - 12, (sectionX + groupeX) / 2);

    return {
      nomStart,
      prenomStart,
      sectionStart,
      groupeStart,
    };
  }
  return null;
}

function isHeaderText(text: string): boolean {
  const norm = normalizeHeaderToken(text);
  return norm.includes('nom') && norm.includes('section') && norm.includes('group');
}

function parseRowWithBounds(
  line: PositionedToken[],
  bounds: ColumnBounds
): ParsedRosterStudent | null {
  const cols = ['', '', '', '', ''];
  for (const tok of line) {
    const piece = tok.str.trim();
    if (!piece) continue;
    let idx = 0;
    if (tok.x >= bounds.groupeStart) idx = 4;
    else if (tok.x >= bounds.sectionStart) idx = 3;
    else if (tok.x >= bounds.prenomStart) idx = 2;
    else if (tok.x >= bounds.nomStart) idx = 1;
    else idx = 0;
    cols[idx] = cols[idx] ? `${cols[idx]} ${piece}` : piece;
  }

  const num = Number(cols[0].replace(/[^\d]/g, ''));
  const nom = cols[1].trim();
  const prenom = cols[2].trim();
  const section = cols[3].trim().toUpperCase();
  const groupe = cols[4].trim().toUpperCase();

  if (!Number.isFinite(num) || num <= 0 || !nom || !section || !groupe) {
    return null;
  }
  const fullName = prenom ? `${prenom} ${nom}` : nom;
  return {
    num,
    nom,
    prenom,
    nom_complet: fullName.replace(/\s+/g, ' ').trim(),
    section,
    groupe,
  };
}

function parseRowFallbackRegex(lineText: string): ParsedRosterStudent | null {
  const trimmed = lineText.replace(/\s+/g, ' ').trim();
  const m = /^(\d{1,4})\s+(.+?)\s+([A-Za-z0-9_-]{1,16})\s+([A-Za-z0-9_-]{2,20})$/.exec(trimmed);
  if (!m) return null;
  const num = Number(m[1]);
  const fullNameRaw = m[2].trim();
  const section = m[3].trim().toUpperCase();
  const groupe = m[4].trim().toUpperCase();

  const words = fullNameRaw.split(/\s+/);
  let nom = words[0] ?? fullNameRaw;
  let prenom = words.slice(1).join(' ');
  // Heuristic: consecutive ALL-CAPS words followed by Mixed Case words -> split surname vs given name
  const firstMixedIdx = words.findIndex((w, i) => i > 0 && /[a-z]/.test(w));
  if (firstMixedIdx > 0) {
    nom = words.slice(0, firstMixedIdx).join(' ');
    prenom = words.slice(firstMixedIdx).join(' ');
  }

  const nomComplet = prenom ? `${prenom} ${nom}` : nom;
  return {
    num,
    nom,
    prenom,
    nom_complet: nomComplet.replace(/\s+/g, ' ').trim(),
    section,
    groupe,
  };
}

/**
 * Extracts student rows, sections, groups, and academic header metadata
 * from an Algerian university student roster PDF (e.g. "N° | Nom | Prénom | Section | Groupe").
 */
export async function parseStudentRosterPdf(buffer: Buffer): Promise<ParsedRosterResult> {
  const loadingTask = getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
    disableWorker: true,
    verbosity: 0,
  } as Parameters<typeof getDocument>[0]);

  const pdfDoc = await loadingTask.promise;
  const pagesCount = pdfDoc.numPages;

  let offreDeFormation: string | null = null;
  let semestre: string | null = null;
  let anneeAcademique: string | null = null;
  let activeBounds: ColumnBounds | null = null;

  const students: ParsedRosterStudent[] = [];
  const warnings: string[] = [];

  for (let p = 1; p <= pagesCount; p += 1) {
    const page = await pdfDoc.getPage(p);
    const textContent = await page.getTextContent();
    const tokens: PositionedToken[] = [];

    for (const item of textContent.items) {
      if ('str' in item && typeof item.str === 'string' && Array.isArray(item.transform)) {
        tokens.push({
          str: item.str,
          x: Number(item.transform[4] ?? 0),
          y: Number(item.transform[5] ?? 0),
        });
      }
    }

    const lines = clusterLines(tokens);

    for (const line of lines) {
      const fullText = line.map((t) => t.str).join(' ').replace(/\s+/g, ' ').trim();
      if (!fullText) continue;

      const offreMatch = /offre\s+de\s+formation\s*:\s*(.+)$/i.exec(fullText);
      if (offreMatch) {
        offreDeFormation = offreMatch[1].trim();
        continue;
      }
      const semMatch = /semestre\s*:\s*([A-Za-z0-9_-]+)/i.exec(fullText);
      if (semMatch) {
        semestre = semMatch[1].trim().toUpperCase();
        continue;
      }
      const anneeMatch = /ann[ée]e\s+(?:acad[ée]mique|universitaire)\s*:\s*([0-9/\-]+)/i.exec(
        fullText
      );
      if (anneeMatch) {
        anneeAcademique = anneeMatch[1].trim().replace('/', '-');
        continue;
      }

      if (isHeaderText(fullText)) {
        const detected = detectColumnBounds(line, lines);
        if (detected) activeBounds = detected;
        continue;
      }

      const parsed =
        (activeBounds ? parseRowWithBounds(line, activeBounds) : null) ??
        parseRowFallbackRegex(fullText);

      if (parsed) {
        students.push(parsed);
      }
    }
  }

  if (students.length === 0) {
    warnings.push(
      "Aucun étudiant détecté dans le PDF. Vérifiez que le fichier contient un tableau (N°, Nom, Prénom, Section, Groupe)."
    );
  }

  // Group extracted students by Section -> Group
  const sectionMap = new Map<string, Map<string, number>>();
  for (const st of students) {
    if (!sectionMap.has(st.section)) sectionMap.set(st.section, new Map());
    const grpMap = sectionMap.get(st.section)!;
    grpMap.set(st.groupe, (grpMap.get(st.groupe) ?? 0) + 1);
  }

  const sections: ParsedRosterSection[] = Array.from(sectionMap.entries()).map(
    ([secCode, grpMap]) => {
      const groups = Array.from(grpMap.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([code, studentCount]) => ({ code, studentCount }));
      const studentCount = groups.reduce((acc, g) => acc + g.studentCount, 0);
      return {
        code: secCode,
        nom: offreDeFormation ? `${secCode} — ${offreDeFormation}` : `Section ${secCode}`,
        studentCount,
        groups,
      };
    }
  );

  return {
    metadata: {
      offre_de_formation: offreDeFormation,
      semestre,
      annee_academique: anneeAcademique,
    },
    sections,
    students,
    pagesCount,
    warnings,
  };
}
