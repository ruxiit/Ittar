'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowUpRight,
  BookOpen,
  Calendar,
  CalendarDays,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  FileUp,
  Layers,
  Loader2,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { apiRequest, clearApiCache } from '@/lib/api';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { Lang } from '@/i18n/dictionaries';
import { M1_LABELS, formatTimetableError } from './labels';
import type {
  AcademicOverviewResponse,
  EdtItem,
  ImportedPdfRosterResponse,
  MetaModule,
  MetaSemestre,
  ParsedRosterResponse,
  TeacherRankKey,
} from './types';

export interface AcademicStructurePanelProps {
  onOpenEdt?: (edtId: string) => void;
  onDataChanged?: () => void;
}

const RANK_KEYS: TeacherRankKey[] = ['PR', 'MCA', 'MCB', 'MAA', 'MAB', 'VACATAIRE'];

const COMPACT_UI: Record<
  Lang,
  {
    semesters: string;
    modules: string;
    teachers: string;
    searchPlaceholder: string;
    newSemester: string;
    newModule: string;
    dropPdfHere: string;
    groupsUnit: string;
    studentsUnit: string;
    cmException: string;
    deanPending: string;
    sendToDean: string;
    newSecShort: string;
    pdfShort: string;
    existingShort: string;
  }
> = {
  ar: {
    semesters: 'السداسيات',
    modules: 'المقاييس',
    teachers: 'الأساتذة',
    searchPlaceholder: 'بحث...',
    newSemester: 'سداسي',
    newModule: 'مقياس',
    dropPdfHere: 'اختر أو أسقط ملف PDF هنا',
    groupsUnit: 'أفواج',
    studentsUnit: 'طالب',
    cmException: 'استثناء CM',
    deanPending: 'بانتظار العميد',
    sendToDean: 'إرسال للعميد',
    newSecShort: 'جديدة',
    pdfShort: 'PDF',
    existingShort: 'موجودة',
  },
  fr: {
    semesters: 'Semestres',
    modules: 'Modules',
    teachers: 'Enseignants',
    searchPlaceholder: 'Rechercher...',
    newSemester: 'Semestre',
    newModule: 'Module',
    dropPdfHere: 'Choisir ou déposer un PDF',
    groupsUnit: 'groupes',
    studentsUnit: 'étudiants',
    cmException: 'Exception CM',
    deanPending: 'En attente Doyen',
    sendToDean: 'Envoyer au Doyen',
    newSecShort: 'Nouvelle',
    pdfShort: 'PDF',
    existingShort: 'Existante',
  },
  en: {
    semesters: 'Semesters',
    modules: 'Modules',
    teachers: 'Teachers',
    searchPlaceholder: 'Search...',
    newSemester: 'Semester',
    newModule: 'Module',
    dropPdfHere: 'Choose or drop PDF',
    groupsUnit: 'groups',
    studentsUnit: 'students',
    cmException: 'CM Exception',
    deanPending: 'Pending Dean',
    sendToDean: 'Send to Dean',
    newSecShort: 'New',
    pdfShort: 'PDF',
    existingShort: 'Existing',
  },
};

function getTeacherAllowedTypes(t: {
  grade?: string | null;
  statut_enseignant?: string | null;
  peut_assurer_cm_exception?: boolean;
}): Array<'CM' | 'TD' | 'TP'> {
  const rank = (
    t.statut_enseignant === 'VACATAIRE' ? 'VACATAIRE' : t.grade ?? 'MAA'
  ).toUpperCase();
  if (rank === 'PR' || rank === 'MCA' || rank === 'MCB') {
    return ['CM', 'TD', 'TP'];
  }
  if (rank === 'MAA' && t.peut_assurer_cm_exception) {
    return ['CM', 'TD', 'TP'];
  }
  return ['TD', 'TP'];
}

function getInitials(name: string): string {
  const parts = name
    .replace(/^(Dr\.|Pr\.|د\.|أ\.)\s*/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function AcademicStructurePanel({
  onOpenEdt,
  onDataChanged,
}: AcademicStructurePanelProps) {
  const { lang } = useLanguage();
  const labels = M1_LABELS[lang];
  const ui = COMPACT_UI[lang];

  const [tab, setTab] = useState<'semesters' | 'modules' | 'teachers'>('semesters');
  const [search, setSearch] = useState('');
  const [overview, setOverview] = useState<AcademicOverviewResponse | null>(null);
  const [edts, setEdts] = useState<EdtItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [toast, setToast] = useState<{ variant: 'success' | 'error'; message: string } | null>(null);
  const [hoverPdfSemId, setHoverPdfSemId] = useState<string | null>(null);

  // Modal Sheets
  const [createSemOpen, setCreateSemOpen] = useState(false);
  const [createModOpen, setCreateModOpen] = useState(false);

  // Create Semester Form
  const [semCode, setSemCode] = useState('');
  const [semNom, setSemNom] = useState('');
  const [semNiveau, setSemNiveau] = useState('L3');
  const [semPeriode, setSemPeriode] = useState('S5');
  const [semAnnee, setSemAnnee] = useState('2025-2026');
  const [semStart, setSemStart] = useState('2026-09-12');
  const [semEnd, setSemEnd] = useState('2027-01-21');
  const [semModuleIds, setSemModuleIds] = useState<string[]>([]);
  const [semSectionIds, setSemSectionIds] = useState<string[]>([]);

  // Per-semester Add Section / PDF Drawer
  const [addingSectionSemId, setAddingSectionSemId] = useState<string | null>(null);
  const [sectionMode, setSectionMode] = useState<'new' | 'pdf' | 'existing'>('new');
  const [pdfParsing, setPdfParsing] = useState(false);
  const [pdfPreview, setPdfPreview] = useState<ParsedRosterResponse | null>(null);
  const [pdfFileName, setPdfFileName] = useState('');
  const [existingSectionPick, setExistingSectionPick] = useState('');
  const [newSecCode, setNewSecCode] = useState('');
  const [newSecNom, setNewSecNom] = useState('');
  const newSecFiliere = 'Informatique';
  const [newSecGroupCount, setNewSecGroupCount] = useState(3);
  const [newSecCapacity, setNewSecCapacity] = useState(30);

  // Quick "+" add popovers on cards
  const [quickPickSemModId, setQuickPickSemModId] = useState<string | null>(null);
  const [quickPickModTeacherId, setQuickPickModTeacherId] = useState<string | null>(null);
  const [quickPickTeacherModId, setQuickPickTeacherModId] = useState<string | null>(null);

  // Create Module Form
  const [modCode, setModCode] = useState('');
  const [modNom, setModNom] = useState('');
  const [modSpecialite, setModSpecialite] = useState('Informatique');
  const [modHasCm, setModHasCm] = useState(true);
  const [modHasTd, setModHasTd] = useState(true);
  const [modHasTp, setModHasTp] = useState(false);
  const [modVolCm, setModVolCm] = useState(21);
  const [modVolTd, setModVolTd] = useState(21);
  const [modVolTp, setModVolTp] = useState(0);
  const [modTeacherIds, setModTeacherIds] = useState<string[]>([]);

  // Per-teacher staged module changes (N1 -> N2 Dean approval)
  const [stagedTeacherMods, setStagedTeacherMods] = useState<Record<string, string[]>>({});
  const [teacherMotifs, setTeacherMotifs] = useState<Record<string, string>>({});

  const showSuccess = useCallback((message: string) => {
    setToast({ variant: 'success', message });
  }, []);

  const showError = useCallback(
    (err: unknown) => {
      setToast({ variant: 'error', message: formatTimetableError(err, lang) });
    },
    [lang]
  );

  useEffect(() => {
    if (!toast || toast.variant !== 'success') return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const loadAll = useCallback(async () => {
    try {
      clearApiCache();
      const [ov, edtRes] = await Promise.all([
        apiRequest<AcademicOverviewResponse>('/academic/overview', { skipCache: true }),
        apiRequest<{ emplois_du_temps: EdtItem[] }>('/edt', { skipCache: true }),
      ]);
      setOverview(ov);
      setEdts(
        (Array.isArray(edtRes.emplois_du_temps) ? edtRes.emplois_du_temps : []).filter(
          (e) => e.statut.toUpperCase() !== 'ARCHIVE'
        )
      );
    } catch (err) {
      showError(err);
    } finally {
      setLoading(false);
    }
  }, [showError]);

  useEffect(() => {
    let active = true;
    clearApiCache();
    Promise.all([
      apiRequest<AcademicOverviewResponse>('/academic/overview', { skipCache: true }),
      apiRequest<{ emplois_du_temps: EdtItem[] }>('/edt', { skipCache: true }),
    ])
      .then(([ov, edtRes]) => {
        if (!active) return;
        setOverview(ov);
        setEdts(
          (Array.isArray(edtRes.emplois_du_temps) ? edtRes.emplois_du_temps : []).filter(
            (e) => e.statut.toUpperCase() !== 'ARCHIVE'
          )
        );
      })
      .catch((err) => {
        if (active) showError(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [showError]);

  const switchTab = (nextTab: 'semesters' | 'modules' | 'teachers') => {
    setTab(nextTab);
    setHoverPdfSemId(null);
    setQuickPickSemModId(null);
    setQuickPickModTeacherId(null);
    setQuickPickTeacherModId(null);
  };

  const moduleTeachersMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const link of overview?.module_enseignants ?? []) {
      const arr = map.get(link.module_id) ?? [];
      arr.push(link.enseignant_id);
      map.set(link.module_id, arr);
    }
    return map;
  }, [overview]);

  const semModulesMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const link of overview?.semestre_modules ?? []) {
      const arr = map.get(link.semestre_id) ?? [];
      arr.push(link.module_id);
      map.set(link.semestre_id, arr);
    }
    return map;
  }, [overview]);

  const semSectionsMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const link of overview?.semestre_sections ?? []) {
      const arr = map.get(link.semestre_id) ?? [];
      arr.push(link.section_id);
      map.set(link.semestre_id, arr);
    }
    return map;
  }, [overview]);

  const updateSemesterModules = async (semestreId: string, nextIds: string[]) => {
    if (nextIds.length === 0) {
      showError(new Error(labels.semesterModulesRequiredError));
      return;
    }
    setBusyKey(`sem-mod-${semestreId}`);
    try {
      await apiRequest(`/academic/semestres/${encodeURIComponent(semestreId)}/modules`, {
        method: 'PUT',
        body: JSON.stringify({ module_ids: nextIds }),
      });
      showSuccess(labels.semesterUpdatedSuccess);
      await loadAll();
      onDataChanged?.();
    } catch (err) {
      showError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const attachModuleToSemester = async (semestreId: string, moduleId: string) => {
    const current = semModulesMap.get(semestreId) ?? [];
    if (current.includes(moduleId)) return;
    await updateSemesterModules(semestreId, [...current, moduleId]);
  };

  const updateModuleTeachers = async (modId: string, nextTeacherIds: string[]) => {
    setBusyKey(`mod-teach-${modId}`);
    try {
      await apiRequest(`/academic/modules/${encodeURIComponent(modId)}/enseignants`, {
        method: 'PUT',
        body: JSON.stringify({ enseignant_ids: nextTeacherIds }),
      });
      showSuccess(labels.moduleTeachersSavedSuccess);
      await loadAll();
      onDataChanged?.();
    } catch (err) {
      showError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const assignTeacherToModule = async (modId: string, teacherId: string) => {
    const current = moduleTeachersMap.get(modId) ?? [];
    if (current.includes(teacherId)) return;
    await updateModuleTeachers(modId, [...current, teacherId]);
  };

  const handleCreateSemester = async (e: React.FormEvent) => {
    e.preventDefault();
    if (semModuleIds.length === 0) {
      showError(new Error(labels.semesterModulesRequiredError));
      return;
    }
    setBusyKey('create-sem');
    try {
      await apiRequest('/academic/semestres', {
        method: 'POST',
        body: JSON.stringify({
          code: semCode.trim(),
          nom: semNom.trim(),
          niveau: semNiveau,
          periode: semPeriode,
          annee_universitaire: semAnnee.trim(),
          date_debut: semStart,
          date_fin: semEnd,
          module_ids: semModuleIds,
          section_ids: semSectionIds,
        }),
      });
      setSemCode('');
      setSemNom('');
      setSemModuleIds([]);
      setSemSectionIds([]);
      setCreateSemOpen(false);
      showSuccess(labels.semesterCreatedSuccess);
      await loadAll();
      onDataChanged?.();
    } catch (err) {
      showError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleParsePdfRoster = async (file: File | null, targetSemId?: string) => {
    if (!file) return;
    if (targetSemId) {
      setAddingSectionSemId(targetSemId);
      setSectionMode('pdf');
    }
    setPdfParsing(true);
    setPdfFileName(file.name);
    setPdfPreview(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const parsed = await apiRequest<ParsedRosterResponse>('/academic/parse-roster-pdf', {
        method: 'POST',
        body: fd,
      });
      setPdfPreview(parsed);
    } catch (err) {
      showError(err);
      setPdfFileName('');
    } finally {
      setPdfParsing(false);
    }
  };

  const handleAddSectionToSemester = async (sem: MetaSemestre) => {
    setBusyKey(`add-sec-${sem.id}`);
    try {
      if (sectionMode === 'pdf') {
        if (!pdfPreview || pdfPreview.students.length === 0) return;
        await apiRequest<ImportedPdfRosterResponse>(
          `/academic/semestres/${encodeURIComponent(sem.id)}/import-pdf`,
          {
            method: 'POST',
            body: JSON.stringify({
              students: pdfPreview.students,
              offre_de_formation: pdfPreview.metadata.offre_de_formation,
              filiere:
                pdfPreview.metadata.offre_de_formation ||
                newSecFiliere.trim() ||
                'Informatique',
              niveau: sem.niveau,
            }),
          }
        );
        setAddingSectionSemId(null);
        setPdfPreview(null);
        setPdfFileName('');
        showSuccess(labels.pdfImportSuccess);
        await loadAll();
        onDataChanged?.();
        return;
      }

      const payload =
        sectionMode === 'existing'
          ? { section_id: existingSectionPick }
          : {
              code: newSecCode.trim(),
              nom: newSecNom.trim(),
              filiere: newSecFiliere.trim() || 'Informatique',
              niveau: sem.niveau,
              group_count: newSecGroupCount,
              effectif_max: newSecCapacity,
            };

      await apiRequest(`/academic/semestres/${encodeURIComponent(sem.id)}/sections`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setAddingSectionSemId(null);
      setNewSecCode('');
      setNewSecNom('');
      setExistingSectionPick('');
      showSuccess(labels.sectionAddedSuccess);
      await loadAll();
      onDataChanged?.();
    } catch (err) {
      showError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateEdtForSemesterSection = async (
    sem: MetaSemestre,
    sectionId: string,
    sectionCode: string
  ) => {
    setBusyKey(`edt-${sem.id}-${sectionId}`);
    try {
      const created = await apiRequest<{ id: string }>('/edt', {
        method: 'POST',
        body: JSON.stringify({
          code: `EDT-${sem.periode}-${sectionCode}-${new Date().getFullYear().toString().slice(-2)}`,
          semestre_id: sem.id,
          semestre: sem.periode,
          section_id: sectionId,
          niveau: sem.niveau,
          annee_universitaire: sem.annee_universitaire,
          date_debut: sem.date_debut,
          date_fin: sem.date_fin,
        }),
      });
      await loadAll();
      onDataChanged?.();
      if (created?.id) {
        onOpenEdt?.(created.id);
      }
    } catch (err) {
      showError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateModule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modHasCm && !modHasTd && !modHasTp) {
      showError(new Error(labels.moduleTypesRequiredError));
      return;
    }
    setBusyKey('create-mod');
    try {
      await apiRequest('/academic/modules', {
        method: 'POST',
        body: JSON.stringify({
          code: modCode.trim(),
          nom: modNom.trim(),
          specialite: modSpecialite.trim(),
          has_cm: modHasCm,
          has_td: modHasTd,
          has_tp: modHasTp,
          volume_cm: modHasCm ? modVolCm : 0,
          volume_td: modHasTd ? modVolTd : 0,
          volume_tp: modHasTp ? modVolTp : 0,
          enseignant_ids: modTeacherIds,
        }),
      });
      setModCode('');
      setModNom('');
      setModTeacherIds([]);
      setCreateModOpen(false);
      showSuccess(labels.moduleSavedSuccess);
      await loadAll();
      onDataChanged?.();
    } catch (err) {
      showError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleModuleType = async (
    mod: MetaModule,
    field: 'has_cm' | 'has_td' | 'has_tp'
  ) => {
    const nextCm = field === 'has_cm' ? !(mod.has_cm ?? true) : Boolean(mod.has_cm ?? true);
    const nextTd = field === 'has_td' ? !(mod.has_td ?? true) : Boolean(mod.has_td ?? true);
    const nextTp = field === 'has_tp' ? !(mod.has_tp ?? false) : Boolean(mod.has_tp ?? false);
    if (!nextCm && !nextTd && !nextTp) {
      showError(new Error(labels.moduleTypesRequiredError));
      return;
    }
    setBusyKey(`mod-type-${mod.id}`);
    try {
      await apiRequest(`/academic/modules/${encodeURIComponent(mod.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ has_cm: nextCm, has_td: nextTd, has_tp: nextTp }),
      });
      showSuccess(labels.moduleSavedSuccess);
      await loadAll();
      onDataChanged?.();
    } catch (err) {
      showError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleUpdateTeacherRank = async (
    teacherId: string,
    grade: TeacherRankKey,
    cmException: boolean
  ) => {
    setBusyKey(`rank-${teacherId}`);
    try {
      await apiRequest(`/academic/teachers/${encodeURIComponent(teacherId)}/rank`, {
        method: 'PATCH',
        body: JSON.stringify({
          grade,
          statut_enseignant: grade === 'VACATAIRE' ? 'VACATAIRE' : 'PERMANENT',
          peut_assurer_cm_exception: grade === 'MAA' ? cmException : false,
        }),
      });
      showSuccess(labels.teacherRankSavedSuccess);
      await loadAll();
      onDataChanged?.();
    } catch (err) {
      showError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const stageTeacherModuleToggle = (teacherId: string, modId: string, currentIds: string[]) => {
    setStagedTeacherMods((prev) => {
      const base = prev[teacherId] ?? currentIds;
      const next = base.includes(modId)
        ? base.filter((id) => id !== modId)
        : [...base, modId];
      return { ...prev, [teacherId]: next };
    });
  };

  const handleSubmitTeacherModulesForDean = async (teacherId: string) => {
    const proposed = stagedTeacherMods[teacherId];
    if (!proposed) return;
    setBusyKey(`tmod-${teacherId}`);
    try {
      const motif = (teacherMotifs[teacherId] ?? '').trim();
      await apiRequest(`/academic/teachers/${encodeURIComponent(teacherId)}/modules-request`, {
        method: 'POST',
        body: JSON.stringify({
          module_ids: proposed,
          ...(motif ? { motif } : {}),
        }),
      });
      setStagedTeacherMods((prev) => {
        const copy = { ...prev };
        delete copy[teacherId];
        return copy;
      });
      setTeacherMotifs((prev) => {
        const copy = { ...prev };
        delete copy[teacherId];
        return copy;
      });
      showSuccess(labels.teacherModulesProposedSuccess);
      await loadAll();
      onDataChanged?.();
    } catch (err) {
      showError(err);
    } finally {
      setBusyKey(null);
    }
  };

  if (loading && !overview) {
    return (
      <div className="flex items-center justify-center rounded-3xl border border-[#E5E5EA] bg-white p-14">
        <Loader2 className="h-6 w-6 animate-spin text-[#00752E]" />
      </div>
    );
  }

  const modules = overview?.modules ?? [];
  const teachers = overview?.teachers ?? [];
  const sections = overview?.sections ?? [];
  const groupes = overview?.groupes ?? [];
  const semestres = overview?.semestres ?? [];

  const q = search.trim().toLowerCase();
  const filteredSemestres = q
    ? semestres.filter(
        (s) =>
          s.code.toLowerCase().includes(q) ||
          s.nom.toLowerCase().includes(q) ||
          s.niveau.toLowerCase().includes(q) ||
          s.periode.toLowerCase().includes(q)
      )
    : semestres;

  const filteredModules = q
    ? modules.filter(
        (m) =>
          m.code.toLowerCase().includes(q) ||
          (m.nom ?? m.intitule ?? '').toLowerCase().includes(q) ||
          (m.specialite ?? '').toLowerCase().includes(q)
      )
    : modules;

  const filteredTeachers = q
    ? teachers.filter(
        (t) =>
          t.nom_complet.toLowerCase().includes(q) ||
          (t.grade ?? '').toLowerCase().includes(q) ||
          (t.specialite ?? '').toLowerCase().includes(q)
      )
    : teachers;

  const tabsMeta = [
    { id: 'semesters', label: ui.semesters, count: semestres.length, Icon: CalendarDays },
    { id: 'modules', label: ui.modules, count: modules.length, Icon: BookOpen },
    { id: 'teachers', label: ui.teachers, count: teachers.length, Icon: Users },
  ] as const;

  const cycleTabBySwipe = (offsetX: number) => {
    const order: Array<'semesters' | 'modules' | 'teachers'> = [
      'semesters',
      'modules',
      'teachers',
    ];
    const idx = order.indexOf(tab);
    if (offsetX < -60 && idx < order.length - 1) switchTab(order[idx + 1]);
    if (offsetX > 60 && idx > 0) switchTab(order[idx - 1]);
  };

  return (
    <div className="space-y-4">
      {/* Apple Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.96 }}
            className={`sticky top-3 z-40 flex items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-xs font-semibold shadow-sm backdrop-blur-md ${
              toast.variant === 'error'
                ? 'border-[#DC220B]/20 bg-[#FDECEB]/95 text-[#AC1300]'
                : 'border-[#00752E]/20 bg-[#EAF6EE]/95 text-[#005C24]'
            }`}
          >
            <div className="flex items-center gap-2">
              {toast.variant === 'error' ? (
                <AlertCircle className="h-4 w-4 shrink-0" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              )}
              <span>{toast.message}</span>
            </div>
            <button type="button" onClick={() => setToast(null)} className="opacity-70 hover:opacity-100">
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Apple Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#E5E5EA] bg-white p-3 sm:px-4">
        {/* Segmented Control */}
        <div className="relative inline-flex rounded-full bg-[#F5F5F7] p-1">
          {tabsMeta.map(({ id, label, count, Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => switchTab(id)}
                className={`relative z-10 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  active ? 'text-[#1D1D1F]' : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="structure-seg-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 -z-10 rounded-full bg-white shadow-xs"
                  />
                )}
                <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#00752E]' : ''}`} />
                <span>{label}</span>
                <span className="rounded-full bg-[#F5F5F7] px-1.5 py-0.2 font-mono text-[10px] text-[#6E6E73]">
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search + Primary Action */}
        <div className="flex flex-1 items-center justify-end gap-2 sm:flex-initial">
          <div className="relative w-full max-w-[200px]">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#8E8E93] rtl:right-3 rtl:left-auto" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={ui.searchPlaceholder}
              className="w-full rounded-full border border-[#E5E5EA] bg-[#F5F5F7] py-1.5 pr-3 pl-8 text-xs text-[#1D1D1F] outline-none transition focus:border-[#00752E] focus:bg-white rtl:pr-8 rtl:pl-3"
            />
          </div>

          {tab === 'semesters' && (
            <motion.button
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={() => setCreateSemOpen(true)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#00752E] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#005C24]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{ui.newSemester}</span>
            </motion.button>
          )}

          {tab === 'modules' && (
            <motion.button
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={() => setCreateModOpen(true)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#00752E] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#005C24]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{ui.newModule}</span>
            </motion.button>
          )}
        </div>
      </div>

      {/* Swipeable Workspace */}
      <motion.div
        key={tab}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18 }}
        onPanEnd={(_e, info) => {
          if (Math.abs(info.offset.x) > 85 && Math.abs(info.offset.y) < 40) {
            cycleTabBySwipe(info.offset.x);
          }
        }}
        className="space-y-4"
      >
        {/* TAB 1: SEMESTERS */}
        {tab === 'semesters' && (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {filteredSemestres.map((sem) => {
              const attachedModIds = semModulesMap.get(sem.id) ?? [];
              const attachedSecIds = semSectionsMap.get(sem.id) ?? [];
              const attachedMods = modules.filter((m) => attachedModIds.includes(m.id));
              const unattachedMods = modules.filter((m) => !attachedModIds.includes(m.id));
              const attachedSecs = sections.filter((s) => attachedSecIds.includes(s.id));
              const unattachedSecs = sections.filter((s) => !attachedSecIds.includes(s.id));
              const isDroppingPdf = hoverPdfSemId === sem.id;
              const isAddingSec = addingSectionSemId === sem.id;
              const isPickingMod = quickPickSemModId === sem.id;

              return (
                <motion.div
                  layout
                  key={sem.id}
                  className="space-y-3 rounded-3xl border border-[#E5E5EA] bg-white p-4"
                >
                  {/* Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-[#EAF6EE] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#00752E]">
                          {sem.niveau} · {sem.periode}
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-[#6E6E73]">
                          {sem.code}
                        </span>
                      </div>
                      <h3 className="mt-1 truncate text-sm font-bold text-[#1D1D1F]">{sem.nom}</h3>
                    </div>

                    <div className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#F5F5F7] px-2.5 py-1 font-mono text-[10px] text-[#6E6E73]">
                      <Calendar className="h-3 w-3" />
                      <span>
                        {sem.date_debut.slice(5)} → {sem.date_fin.slice(5)}
                      </span>
                    </div>
                  </div>

                  {/* Modules Zone with inline "+" right next to the modules */}
                  <div className="space-y-2 rounded-2xl bg-[#F5F5F7]/70 p-2.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#1D1D1F]">
                      <BookOpen className="h-3.5 w-3.5 text-[#00752E]" />
                      <span>{ui.modules}</span>
                      <span className="font-mono text-[#6E6E73]">({attachedMods.length})</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <AnimatePresence>
                        {attachedMods.map((m) => (
                          <motion.span
                            layout
                            initial={{ opacity: 0, scale: 0.85 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.85 }}
                            key={m.id}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1D1D1F]"
                          >
                            <span className="font-mono text-[#00752E]">{m.code}</span>
                            <span className="max-w-[130px] truncate">{m.nom ?? m.intitule}</span>
                            {attachedMods.length > 1 && (
                              <button
                                type="button"
                                disabled={busyKey === `sem-mod-${sem.id}`}
                                onClick={() =>
                                  void updateSemesterModules(
                                    sem.id,
                                    attachedModIds.filter((id) => id !== m.id)
                                  )
                                }
                                className="rounded-full p-0.5 text-[#8E8E93] transition hover:bg-[#FDECEB] hover:text-[#DC220B]"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            )}
                          </motion.span>
                        ))}
                      </AnimatePresence>

                      {/* "+" Button right next to semester's modules */}
                      {unattachedMods.length > 0 && (
                        <motion.button
                          whileTap={{ scale: 0.92 }}
                          type="button"
                          onClick={() =>
                            setQuickPickSemModId((prev) => (prev === sem.id ? null : sem.id))
                          }
                          aria-label={ui.newModule}
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-full border transition ${
                            isPickingMod
                              ? 'border-[#00752E] bg-[#00752E] text-white'
                              : 'border-dashed border-[#00752E]/50 bg-white text-[#00752E] hover:bg-[#EAF6EE]'
                          }`}
                        >
                          {isPickingMod ? (
                            <X className="h-3.5 w-3.5" />
                          ) : (
                            <Plus className="h-3.5 w-3.5" />
                          )}
                        </motion.button>
                      )}
                    </div>

                    {/* Quick Tap Module Picker */}
                    <AnimatePresence>
                      {isPickingMod && unattachedMods.length > 0 && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          className="overflow-hidden pt-1"
                        >
                          <div className="flex flex-wrap gap-1.5 rounded-xl border border-[#E5E5EA] bg-white p-2">
                            {unattachedMods.map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                disabled={busyKey === `sem-mod-${sem.id}`}
                                onClick={() => void attachModuleToSemester(sem.id, m.id)}
                                className="inline-flex items-center gap-1 rounded-full bg-[#F5F5F7] px-2.5 py-1 text-[11px] font-semibold text-[#1D1D1F] transition hover:bg-[#EAF6EE] hover:text-[#00752E]"
                              >
                                <Plus className="h-3 w-3 text-[#00752E]" />
                                <span className="font-mono font-bold">{m.code}</span>
                                <span className="max-w-[110px] truncate opacity-75">
                                  {m.nom ?? m.intitule}
                                </span>
                              </button>
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Sections + PDF */}
                  <div
                    onDragOver={(e) => {
                      if (e.dataTransfer.types.includes('Files')) {
                        e.preventDefault();
                        setHoverPdfSemId(sem.id);
                      }
                    }}
                    onDragLeave={() => {
                      if (hoverPdfSemId === sem.id) setHoverPdfSemId(null);
                    }}
                    onDrop={(e) => {
                      const file = e.dataTransfer.files?.[0];
                      if (file && file.name.toLowerCase().endsWith('.pdf')) {
                        e.preventDefault();
                        setHoverPdfSemId(null);
                        void handleParsePdfRoster(file, sem.id);
                      }
                    }}
                    className={`space-y-2 rounded-2xl border p-2.5 transition ${
                      isDroppingPdf
                        ? 'border-dashed border-[#00752E] bg-[#EAF6EE]/50'
                        : 'border-transparent bg-[#F5F5F7]/70'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#1D1D1F]">
                        <Layers className="h-3.5 w-3.5 text-[#00752E]" />
                        <span>{attachedSecs.length}</span>
                      </span>

                      <div className="flex items-center gap-1">
                        <label
                          title={ui.dropPdfHere}
                          className="flex h-6 cursor-pointer items-center gap-1 rounded-full bg-white px-2 text-[10px] font-semibold text-[#6E6E73] shadow-2xs transition hover:text-[#00752E]"
                        >
                          <FileUp className="h-3 w-3" />
                          <span>PDF</span>
                          <input
                            type="file"
                            accept="application/pdf,.pdf"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0] ?? null;
                              void handleParsePdfRoster(f, sem.id);
                              e.target.value = '';
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setAddingSectionSemId(isAddingSec ? null : sem.id);
                            setSectionMode('new');
                            setPdfPreview(null);
                            setPdfFileName('');
                            setExistingSectionPick(unattachedSecs[0]?.id ?? '');
                          }}
                          className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-[#00752E] shadow-2xs transition hover:bg-[#EAF6EE]"
                        >
                          {isAddingSec ? (
                            <X className="h-3.5 w-3.5" />
                          ) : (
                            <Plus className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Inline Add Section / PDF Preview */}
                    <AnimatePresence>
                      {isAddingSec && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          className="space-y-2 overflow-hidden rounded-2xl border border-[#E5E5EA] bg-white p-3"
                        >
                          <div className="inline-flex rounded-full bg-[#F5F5F7] p-0.5">
                            {(
                              [
                                { id: 'new', label: ui.newSecShort },
                                { id: 'pdf', label: ui.pdfShort },
                                ...(unattachedSecs.length > 0
                                  ? [{ id: 'existing' as const, label: ui.existingShort }]
                                  : []),
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setSectionMode(opt.id)}
                                className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                                  sectionMode === opt.id
                                    ? 'bg-white text-[#1D1D1F] shadow-2xs'
                                    : 'text-[#6E6E73]'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>

                          {sectionMode === 'pdf' ? (
                            <div className="space-y-2">
                              <label className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-[#00752E]/40 bg-[#FBFBFD] py-4 text-center hover:bg-[#EAF6EE]/40">
                                {pdfParsing ? (
                                  <Loader2 className="h-5 w-5 animate-spin text-[#00752E]" />
                                ) : (
                                  <FileText className="h-5 w-5 text-[#00752E]" />
                                )}
                                <span className="text-xs font-semibold text-[#1D1D1F]">
                                  {pdfFileName || ui.dropPdfHere}
                                </span>
                                <input
                                  type="file"
                                  accept="application/pdf,.pdf"
                                  className="hidden"
                                  onChange={(e) => {
                                    const f = e.target.files?.[0] ?? null;
                                    void handleParsePdfRoster(f, sem.id);
                                    e.target.value = '';
                                  }}
                                />
                              </label>
                              {pdfPreview && (
                                <div className="flex flex-wrap gap-1.5 rounded-xl bg-[#F5F5F7] p-2">
                                  {pdfPreview.sections.map((sec) => (
                                    <div
                                      key={sec.code}
                                      className="rounded-lg bg-white px-2.5 py-1 text-[11px]"
                                    >
                                      <span className="font-mono font-bold text-[#00752E]">
                                        {sec.code}
                                      </span>{' '}
                                      <span className="text-[#6E6E73]">
                                        ({sec.studentCount} {ui.studentsUnit})
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          ) : sectionMode === 'existing' ? (
                            <select
                              value={existingSectionPick}
                              onChange={(e) => setExistingSectionPick(e.target.value)}
                              className="w-full rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1.5 text-xs"
                            >
                              {unattachedSecs.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.code} — {s.nom}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <div className="grid grid-cols-2 gap-2">
                              <input
                                type="text"
                                value={newSecCode}
                                onChange={(e) => setNewSecCode(e.target.value)}
                                placeholder="SEC-B"
                                className="rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] px-2.5 py-1.5 font-mono text-xs"
                              />
                              <input
                                type="text"
                                value={newSecNom}
                                onChange={(e) => setNewSecNom(e.target.value)}
                                placeholder="Section B"
                                className="rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] px-2.5 py-1.5 text-xs"
                              />
                              <input
                                type="number"
                                min={1}
                                max={12}
                                value={newSecGroupCount}
                                onChange={(e) => setNewSecGroupCount(Number(e.target.value) || 1)}
                                title={labels.sectionGroupCountLabel}
                                className="rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] px-2.5 py-1.5 font-mono text-xs"
                              />
                              <input
                                type="number"
                                min={10}
                                max={200}
                                value={newSecCapacity}
                                onChange={(e) => setNewSecCapacity(Number(e.target.value) || 30)}
                                title={labels.sectionCapacityLabel}
                                className="rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] px-2.5 py-1.5 font-mono text-xs"
                              />
                            </div>
                          )}

                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={
                                busyKey === `add-sec-${sem.id}` ||
                                pdfParsing ||
                                (sectionMode === 'existing' && !existingSectionPick) ||
                                (sectionMode === 'new' &&
                                  (!newSecCode.trim() || !newSecNom.trim())) ||
                                (sectionMode === 'pdf' &&
                                  (!pdfPreview || pdfPreview.students.length === 0))
                              }
                              onClick={() => void handleAddSectionToSemester(sem)}
                              className="inline-flex items-center gap-1 rounded-full bg-[#00752E] px-3.5 py-1 text-[11px] font-semibold text-white disabled:opacity-40"
                            >
                              <Check className="h-3 w-3" />
                              <span>{labels.save}</span>
                            </button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Section Pills */}
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {attachedSecs.map((sec) => {
                        const secGroups = groupes.filter((g) => g.section_id === sec.id);
                        const matchingEdt = edts.find(
                          (e) =>
                            e.section_id === sec.id &&
                            (e.semestre_id === sem.id || e.semestre === sem.periode)
                        );
                        return (
                          <div
                            key={sec.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-[#E5E5EA] bg-white px-3 py-2"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 text-xs font-bold text-[#1D1D1F]">
                                <span className="font-mono text-[#00752E]">{sec.code}</span>
                                <span className="truncate font-medium">{sec.nom}</span>
                              </div>
                              <div className="mt-0.5 inline-flex items-center gap-1 font-mono text-[10px] text-[#6E6E73]">
                                <Users className="h-2.5 w-2.5" />
                                <span>
                                  {secGroups.length} {ui.groupsUnit}
                                </span>
                              </div>
                            </div>

                            {matchingEdt ? (
                              <motion.button
                                whileTap={{ scale: 0.94 }}
                                type="button"
                                onClick={() => onOpenEdt?.(matchingEdt.id)}
                                title={labels.openTimetableBtn}
                                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#F5F5F7] px-2.5 py-1 text-[11px] font-semibold text-[#1D1D1F] transition hover:bg-[#EAF6EE] hover:text-[#00752E]"
                              >
                                <span>{labels.openTimetableBtn}</span>
                                <ArrowUpRight className="h-3 w-3" />
                              </motion.button>
                            ) : (
                              <motion.button
                                whileTap={{ scale: 0.94 }}
                                type="button"
                                disabled={busyKey === `edt-${sem.id}-${sec.id}`}
                                onClick={() =>
                                  void handleCreateEdtForSemesterSection(sem, sec.id, sec.code)
                                }
                                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#00752E] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#005C24] disabled:opacity-50"
                              >
                                <CalendarPlus className="h-3 w-3" />
                                <span>{labels.createTimetableForSectionBtn}</span>
                              </motion.button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}

        {/* TAB 2: MODULES */}
        {tab === 'modules' && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredModules.map((mod) => {
              const assignedIds = moduleTeachersMap.get(mod.id) ?? [];
              const assignedTeachers = teachers.filter((t) => assignedIds.includes(t.id));
              const unassignedTeachers = teachers.filter((t) => !assignedIds.includes(t.id));
              const isPickingTeacher = quickPickModTeacherId === mod.id;

              return (
                <motion.div
                  layout
                  key={mod.id}
                  className="space-y-3 rounded-3xl border border-[#E5E5EA] bg-white p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono text-xs font-bold text-[#00752E]">{mod.code}</span>
                      <h3 className="truncate text-sm font-bold text-[#1D1D1F]">
                        {mod.nom ?? mod.intitule}
                      </h3>
                    </div>

                    {/* CM / TD / TP Pills */}
                    <div className="flex shrink-0 items-center gap-1">
                      {(
                        [
                          { field: 'has_cm', label: 'CM', active: mod.has_cm !== false },
                          { field: 'has_td', label: 'TD', active: mod.has_td !== false },
                          { field: 'has_tp', label: 'TP', active: Boolean(mod.has_tp) },
                        ] as const
                      ).map((item) => (
                        <motion.button
                          whileTap={{ scale: 0.92 }}
                          key={item.field}
                          type="button"
                          disabled={busyKey === `mod-type-${mod.id}`}
                          onClick={() => void handleToggleModuleType(mod, item.field)}
                          className={`rounded-full px-2.5 py-1 font-mono text-[10px] font-bold transition ${
                            item.active
                              ? 'bg-[#00752E] text-white'
                              : 'bg-[#F5F5F7] text-[#8E8E93] hover:text-[#1D1D1F]'
                          }`}
                        >
                          {item.label}
                        </motion.button>
                      ))}
                    </div>
                  </div>

                  {/* Assigned Teachers with inline "+" next to teacher chips */}
                  <div className="space-y-2 rounded-2xl bg-[#F5F5F7]/70 p-2.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#1D1D1F]">
                      <Users className="h-3.5 w-3.5 text-[#00752E]" />
                      <span>{assignedTeachers.length}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <AnimatePresence>
                        {assignedTeachers.map((t) => {
                          const allowed = getTeacherAllowedTypes(t);
                          return (
                            <motion.span
                              layout
                              initial={{ opacity: 0, scale: 0.85 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={{ opacity: 0, scale: 0.85 }}
                              key={t.id}
                              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-white px-2.5 py-1 text-[11px]"
                            >
                              <span className="font-semibold text-[#1D1D1F]">{t.nom_complet}</span>
                              <span className="rounded bg-[#EAF6EE] px-1.5 font-mono text-[9px] font-bold text-[#00752E]">
                                {allowed.join('/')}
                              </span>
                              <button
                                type="button"
                                disabled={busyKey === `mod-teach-${mod.id}`}
                                onClick={() =>
                                  void updateModuleTeachers(
                                    mod.id,
                                    assignedIds.filter((id) => id !== t.id)
                                  )
                                }
                                className="rounded-full p-0.5 text-[#8E8E93] transition hover:bg-[#FDECEB] hover:text-[#DC220B]"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </motion.span>
                          );
                        })}
                      </AnimatePresence>

                      {unassignedTeachers.length > 0 && (
                        <motion.button
                          whileTap={{ scale: 0.92 }}
                          type="button"
                          onClick={() =>
                            setQuickPickModTeacherId((prev) => (prev === mod.id ? null : mod.id))
                          }
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-full border transition ${
                            isPickingTeacher
                              ? 'border-[#00752E] bg-[#00752E] text-white'
                              : 'border-dashed border-[#00752E]/50 bg-white text-[#00752E] hover:bg-[#EAF6EE]'
                          }`}
                        >
                          {isPickingTeacher ? (
                            <X className="h-3.5 w-3.5" />
                          ) : (
                            <Plus className="h-3.5 w-3.5" />
                          )}
                        </motion.button>
                      )}
                    </div>

                    <AnimatePresence>
                      {isPickingTeacher && unassignedTeachers.length > 0 && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          className="overflow-hidden pt-1"
                        >
                          <div className="flex flex-wrap gap-1.5 rounded-xl border border-[#E5E5EA] bg-white p-2">
                            {unassignedTeachers.map((t) => (
                              <button
                                key={t.id}
                                type="button"
                                disabled={busyKey === `mod-teach-${mod.id}`}
                                onClick={() => void assignTeacherToModule(mod.id, t.id)}
                                className="inline-flex items-center gap-1 rounded-full bg-[#F5F5F7] px-2.5 py-1 text-[11px] font-semibold text-[#1D1D1F] transition hover:bg-[#EAF6EE] hover:text-[#00752E]"
                              >
                                <Plus className="h-3 w-3 text-[#00752E]" />
                                <span>{t.nom_complet}</span>
                              </button>
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}

        {/* TAB 3: TEACHERS & RANKS */}
        {tab === 'teachers' && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredTeachers.map((t) => {
              const rank = ((t.statut_enseignant === 'VACATAIRE' ? 'VACATAIRE' : t.grade) ??
                'MAA') as TeacherRankKey;
              const cmException = Boolean(t.peut_assurer_cm_exception);
              const allowed = getTeacherAllowedTypes(t);
              const isRankBusy = busyKey === `rank-${t.id}`;
              const isModBusy = busyKey === `tmod-${t.id}`;

              const currentModIds = (overview?.module_enseignants ?? [])
                .filter((me) => me.enseignant_id === t.id)
                .map((me) => me.module_id);
              const stagedIds = stagedTeacherMods[t.id];
              const effectiveModIds = stagedIds ?? currentModIds;
              const hasStagedChanges =
                Boolean(stagedIds) &&
                (stagedIds.length !== currentModIds.length ||
                  stagedIds.some((id) => !currentModIds.includes(id)));

              const unassignedTeacherMods = modules.filter((m) => !effectiveModIds.includes(m.id));
              const isPickingMod = quickPickTeacherModId === t.id;

              const pendingReq = (overview?.teacher_module_requests ?? []).find(
                (r) => r.enseignant_id === t.id && r.statut === 'EN_ATTENTE_DOYEN'
              );

              return (
                <motion.div
                  layout
                  key={t.id}
                  className="flex flex-col justify-between gap-3 rounded-3xl border border-[#E5E5EA] bg-white p-4"
                >
                  {/* Header */}
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EAF6EE] font-mono text-xs font-bold text-[#00752E]">
                        {getInitials(t.nom_complet)}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-[#1D1D1F]">
                          {t.nom_complet}
                        </div>
                        {t.specialite && (
                          <div className="truncate text-[11px] text-[#6E6E73]">{t.specialite}</div>
                        )}
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold ${
                        allowed.includes('CM')
                          ? 'bg-[#EAF6EE] text-[#00752E]'
                          : 'bg-[#FEF3C7] text-[#92400E]'
                      }`}
                    >
                      {allowed.join('/')}
                    </span>
                  </div>

                  {/* Rank Segmented Pills */}
                  <div className="space-y-2">
                    <div className="grid grid-cols-6 gap-1 rounded-2xl bg-[#F5F5F7] p-1">
                      {RANK_KEYS.map((rk) => {
                        const active = rank === rk;
                        return (
                          <button
                            key={rk}
                            type="button"
                            disabled={isRankBusy}
                            onClick={() =>
                              void handleUpdateTeacherRank(
                                t.id,
                                rk,
                                rk === 'MAA' ? cmException : false
                              )
                            }
                            className={`rounded-xl py-1 font-mono text-[10px] font-bold transition ${
                              active
                                ? 'bg-white text-[#00752E] shadow-2xs'
                                : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                            }`}
                          >
                            {rk === 'VACATAIRE' ? 'VAC' : rk}
                          </button>
                        );
                      })}
                    </div>

                    {/* iOS Switch for MAA CM Exception */}
                    <AnimatePresence>
                      {rank === 'MAA' && (
                        <motion.label
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          className="flex cursor-pointer items-center justify-between overflow-hidden rounded-2xl bg-[#EAF6EE]/60 px-3 py-2"
                        >
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#005C24]">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            <span>{ui.cmException}</span>
                          </span>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={cmException}
                            disabled={isRankBusy}
                            onClick={() =>
                              void handleUpdateTeacherRank(t.id, 'MAA', !cmException)
                            }
                            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                              cmException ? 'bg-[#00752E]' : 'bg-[#D1D1D6]'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                                cmException
                                  ? 'translate-x-4 rtl:-translate-x-4'
                                  : 'translate-x-0.5 rtl:-translate-x-0.5'
                              }`}
                            />
                          </button>
                        </motion.label>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Assigned Modules + inline "+" + Dean Staging */}
                  <div className="space-y-2 rounded-2xl bg-[#F5F5F7]/70 p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#1D1D1F]">
                        <BookOpen className="h-3.5 w-3.5 text-[#00752E]" />
                        <span>{effectiveModIds.length}</span>
                      </span>

                      {pendingReq && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-semibold text-[#92400E]">
                          <Clock className="h-3 w-3" />
                          <span>
                            {ui.deanPending}:{' '}
                            {pendingReq.modules_proposes.map((m) => m.code).join(', ')}
                          </span>
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {modules
                        .filter((m) => effectiveModIds.includes(m.id))
                        .map((m) => (
                          <span
                            key={m.id}
                            className="inline-flex items-center gap-1 rounded-full border border-[#E5E5EA] bg-white px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#1D1D1F]"
                          >
                            <span>{m.code}</span>
                            <button
                              type="button"
                              onClick={() =>
                                stageTeacherModuleToggle(t.id, m.id, currentModIds)
                              }
                              className="rounded-full p-0.5 text-[#8E8E93] hover:bg-[#FDECEB] hover:text-[#DC220B]"
                            >
                              <X className="h-2.5 w-2.5" />
                            </button>
                          </span>
                        ))}

                      {unassignedTeacherMods.length > 0 && (
                        <motion.button
                          whileTap={{ scale: 0.92 }}
                          type="button"
                          onClick={() =>
                            setQuickPickTeacherModId((prev) => (prev === t.id ? null : t.id))
                          }
                          className={`inline-flex h-6 w-6 items-center justify-center rounded-full border transition ${
                            isPickingMod
                              ? 'border-[#00752E] bg-[#00752E] text-white'
                              : 'border-dashed border-[#00752E]/50 bg-white text-[#00752E] hover:bg-[#EAF6EE]'
                          }`}
                        >
                          {isPickingMod ? (
                            <X className="h-3 w-3" />
                          ) : (
                            <Plus className="h-3 w-3" />
                          )}
                        </motion.button>
                      )}
                    </div>

                    <AnimatePresence>
                      {isPickingMod && unassignedTeacherMods.length > 0 && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          className="overflow-hidden pt-1"
                        >
                          <div className="flex flex-wrap gap-1.5 rounded-xl border border-[#E5E5EA] bg-white p-2">
                            {unassignedTeacherMods.map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() =>
                                  stageTeacherModuleToggle(t.id, m.id, currentModIds)
                                }
                                className="inline-flex items-center gap-1 rounded-full bg-[#F5F5F7] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#1D1D1F] transition hover:bg-[#EAF6EE] hover:text-[#00752E]"
                              >
                                <Plus className="h-2.5 w-2.5 text-[#00752E]" />
                                <span>{m.code}</span>
                              </button>
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    <AnimatePresence>
                      {hasStagedChanges && (
                        <motion.div
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 4 }}
                          className="flex items-center gap-2 pt-1"
                        >
                          <input
                            type="text"
                            value={teacherMotifs[t.id] ?? ''}
                            onChange={(e) =>
                              setTeacherMotifs((prev) => ({ ...prev, [t.id]: e.target.value }))
                            }
                            placeholder={labels.motifOptionalLabel}
                            className="min-w-0 flex-1 rounded-full border border-[#E5E5EA] bg-white px-3 py-1 text-[11px] outline-none focus:border-[#00752E]"
                          />
                          <button
                            type="button"
                            disabled={isModBusy}
                            onClick={() => void handleSubmitTeacherModulesForDean(t.id)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#00752E] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#005C24] disabled:opacity-50"
                          >
                            <Send className="h-3 w-3" />
                            <span>{ui.sendToDean}</span>
                          </button>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </motion.div>

      {/* Create Semester Modal Sheet */}
      <AnimatePresence>
        {createSemOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/25 p-3 backdrop-blur-xs sm:items-center"
            onClick={() => setCreateSemOpen(false)}
          >
            <motion.form
              initial={{ opacity: 0, y: 24, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 24, scale: 0.98 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => void handleCreateSemester(e)}
              className="w-full max-w-lg space-y-3 rounded-3xl border border-[#E5E5EA] bg-white p-5 shadow-xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-bold text-[#1D1D1F]">
                  <CalendarPlus className="h-4 w-4 text-[#00752E]" />
                  <span>{labels.createSemesterBtn}</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setCreateSemOpen(false)}
                  className="rounded-full bg-[#F5F5F7] p-1.5 text-[#6E6E73]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={semCode}
                  onChange={(e) => setSemCode(e.target.value)}
                  placeholder="S5-L3-26"
                  className="rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] px-3 py-2 font-mono text-xs outline-none focus:border-[#00752E]"
                />
                <input
                  type="text"
                  required
                  value={semNom}
                  onChange={(e) => setSemNom(e.target.value)}
                  placeholder={labels.semesterNameLabel}
                  className="rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] px-3 py-2 text-xs outline-none focus:border-[#00752E]"
                />
                <select
                  value={semNiveau}
                  onChange={(e) => setSemNiveau(e.target.value)}
                  className="rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 text-xs font-semibold"
                >
                  {['L1', 'L2', 'L3', 'M1', 'M2'].map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
                <select
                  value={semPeriode}
                  onChange={(e) => setSemPeriode(e.target.value)}
                  className="rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 text-xs font-semibold"
                >
                  {['S1', 'S2', 'S3', 'S4', 'S5', 'S6'].map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  required
                  value={semStart}
                  onChange={(e) => setSemStart(e.target.value)}
                  className="rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 font-mono text-xs"
                />
                <input
                  type="date"
                  required
                  value={semEnd}
                  onChange={(e) => setSemEnd(e.target.value)}
                  className="rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 font-mono text-xs"
                />
                <input
                  type="text"
                  required
                  value={semAnnee}
                  onChange={(e) => setSemAnnee(e.target.value)}
                  placeholder="2025-2026"
                  className="col-span-2 rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] px-3 py-2 font-mono text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-[#1D1D1F]">
                  <span>{ui.modules} *</span>
                  <span className="font-mono text-[#00752E]">{semModuleIds.length}</span>
                </div>
                <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto rounded-2xl bg-[#F5F5F7] p-2.5">
                  {modules.map((m) => {
                    const selected = semModuleIds.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() =>
                          setSemModuleIds((prev) =>
                            selected ? prev.filter((id) => id !== m.id) : [...prev, m.id]
                          )
                        }
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                          selected
                            ? 'border-[#00752E] bg-[#00752E] text-white'
                            : 'border-[#E5E5EA] bg-white text-[#1D1D1F]'
                        }`}
                      >
                        <span className="font-mono">{m.code}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {sections.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {sections.map((sec) => {
                    const checked = semSectionIds.includes(sec.id);
                    return (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() =>
                          setSemSectionIds((prev) =>
                            checked ? prev.filter((id) => id !== sec.id) : [...prev, sec.id]
                          )
                        }
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                          checked
                            ? 'border-[#00752E] bg-[#EAF6EE] text-[#00752E]'
                            : 'border-[#E5E5EA] bg-[#F5F5F7] text-[#6E6E73]'
                        }`}
                      >
                        {sec.code}
                      </button>
                    );
                  })}
                </div>
              )}

              <button
                type="submit"
                disabled={busyKey === 'create-sem' || semModuleIds.length === 0}
                className="w-full rounded-full bg-[#00752E] py-2.5 text-xs font-semibold text-white transition hover:bg-[#005C24] disabled:opacity-40"
              >
                {busyKey === 'create-sem' ? labels.saving : labels.save}
              </button>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Create Module Modal Sheet */}
      <AnimatePresence>
        {createModOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/25 p-3 backdrop-blur-xs sm:items-center"
            onClick={() => setCreateModOpen(false)}
          >
            <motion.form
              initial={{ opacity: 0, y: 24, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 24, scale: 0.98 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => void handleCreateModule(e)}
              className="w-full max-w-lg space-y-3 rounded-3xl border border-[#E5E5EA] bg-white p-5 shadow-xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-bold text-[#1D1D1F]">
                  <BookOpen className="h-4 w-4 text-[#00752E]" />
                  <span>{labels.createModuleBtn}</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setCreateModOpen(false)}
                  className="rounded-full bg-[#F5F5F7] p-1.5 text-[#6E6E73]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={modCode}
                  onChange={(e) => setModCode(e.target.value)}
                  placeholder={labels.moduleCodeLabel}
                  className="rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] px-3 py-2 font-mono text-xs"
                />
                <input
                  type="text"
                  value={modSpecialite}
                  onChange={(e) => setModSpecialite(e.target.value)}
                  placeholder={labels.moduleSpecialiteLabel}
                  className="rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  required
                  value={modNom}
                  onChange={(e) => setModNom(e.target.value)}
                  placeholder={labels.moduleNameLabel}
                  className="col-span-2 rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] px-3 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    {
                      label: 'CM',
                      checked: modHasCm,
                      setChecked: setModHasCm,
                      vol: modVolCm,
                      setVol: setModVolCm,
                    },
                    {
                      label: 'TD',
                      checked: modHasTd,
                      setChecked: setModHasTd,
                      vol: modVolTd,
                      setVol: setModVolTd,
                    },
                    {
                      label: 'TP',
                      checked: modHasTp,
                      setChecked: setModHasTp,
                      vol: modVolTp,
                      setVol: setModVolTp,
                    },
                  ] as const
                ).map((item) => (
                  <div
                    key={item.label}
                    className={`rounded-2xl border p-2.5 ${
                      item.checked ? 'border-[#00752E] bg-[#EAF6EE]/50' : 'border-[#E5E5EA]'
                    }`}
                  >
                    <label className="flex cursor-pointer items-center gap-1.5 font-mono text-xs font-bold">
                      <input
                        type="checkbox"
                        checked={item.checked}
                        onChange={(e) => item.setChecked(e.target.checked)}
                        className="accent-[#00752E]"
                      />
                      <span>{item.label}</span>
                    </label>
                    {item.checked && (
                      <input
                        type="number"
                        min={0}
                        value={item.vol}
                        onChange={(e) => item.setVol(Number(e.target.value) || 0)}
                        className="mt-1.5 w-full rounded-lg border border-[#E5E5EA] bg-white px-2 py-1 font-mono text-[11px]"
                      />
                    )}
                  </div>
                ))}
              </div>

              <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto rounded-2xl bg-[#F5F5F7] p-2.5">
                {teachers.map((t) => {
                  const selected = modTeacherIds.includes(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() =>
                        setModTeacherIds((prev) =>
                          selected ? prev.filter((id) => id !== t.id) : [...prev, t.id]
                        )
                      }
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                        selected
                          ? 'border-[#00752E] bg-[#00752E] text-white'
                          : 'border-[#E5E5EA] bg-white text-[#1D1D1F]'
                      }`}
                    >
                      {t.nom_complet}
                    </button>
                  );
                })}
              </div>

              <button
                type="submit"
                disabled={busyKey === 'create-mod' || (!modHasCm && !modHasTd && !modHasTp)}
                className="w-full rounded-full bg-[#00752E] py-2.5 text-xs font-semibold text-white transition hover:bg-[#005C24] disabled:opacity-40"
              >
                {busyKey === 'create-mod' ? labels.saving : labels.save}
              </button>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
