'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarPlus,
  Check,
  FileText,
  FileUp,
  GraduationCap,
  Layers,
  Loader2,
  Plus,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { apiRequest } from '@/lib/api';
import type { M1Labels } from './labels';
import type {
  AcademicOverviewResponse,
  EdtItem,
  ImportedPdfRosterResponse,
  MetaModule,
  MetaSemestre,
  ParsedRosterResponse,
  TeacherRankKey,
} from './types';

interface AcademicStructurePanelProps {
  labels: M1Labels;
  edts: EdtItem[];
  onRefreshAll: () => void;
  onOpenEdt: (edtId: string) => void;
  onSuccess: (msg: string) => void;
  onError: (err: unknown) => void;
}

const RANK_KEYS: TeacherRankKey[] = ['PR', 'MCA', 'MCB', 'MAA', 'MAB', 'VACATAIRE'];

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

export function AcademicStructurePanel({
  labels,
  edts,
  onRefreshAll,
  onOpenEdt,
  onSuccess,
  onError,
}: AcademicStructurePanelProps) {
  const [tab, setTab] = useState<'semesters' | 'modules' | 'teachers'>('semesters');
  const [overview, setOverview] = useState<AcademicOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Create Semester state
  const [semCode, setSemCode] = useState('');
  const [semNom, setSemNom] = useState('');
  const [semNiveau, setSemNiveau] = useState('L3');
  const [semPeriode, setSemPeriode] = useState('S5');
  const [semAnnee, setSemAnnee] = useState('2025-2026');
  const [semStart, setSemStart] = useState('2026-09-12');
  const [semEnd, setSemEnd] = useState('2027-01-21');
  const [semModuleIds, setSemModuleIds] = useState<string[]>([]);
  const [semSectionIds, setSemSectionIds] = useState<string[]>([]);

  // Per-semester editing & add-section states
  const [editingSemModulesId, setEditingSemModulesId] = useState<string | null>(null);
  const [editingSemModuleDraft, setEditingSemModuleDraft] = useState<string[]>([]);
  const [addingSectionSemId, setAddingSectionSemId] = useState<string | null>(null);
  const [sectionMode, setSectionMode] = useState<'existing' | 'new' | 'pdf'>('new');
  const [pdfParsing, setPdfParsing] = useState(false);
  const [pdfPreview, setPdfPreview] = useState<ParsedRosterResponse | null>(null);
  const [pdfFileName, setPdfFileName] = useState('');
  const [existingSectionPick, setExistingSectionPick] = useState('');
  const [newSecCode, setNewSecCode] = useState('');
  const [newSecNom, setNewSecNom] = useState('');
  const [newSecFiliere, setNewSecFiliere] = useState('Informatique');
  const [newSecGroupCount, setNewSecGroupCount] = useState(3);
  const [newSecCapacity, setNewSecCapacity] = useState(30);

  // Create Module state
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

  // Module inline editing state
  const [editingModTeachersId, setEditingModTeachersId] = useState<string | null>(null);
  const [editingModTeachersDraft, setEditingModTeachersDraft] = useState<string[]>([]);

  // Per-teacher module change request (N1 -> N2 Dean approval)
  const [editingTeacherModsId, setEditingTeacherModsId] = useState<string | null>(null);
  const [editingTeacherModsDraft, setEditingTeacherModsDraft] = useState<string[]>([]);
  const [teacherModsMotif, setTeacherModsMotif] = useState('');

  const loadOverview = useCallback(async () => {
    try {
      const data = await apiRequest<AcademicOverviewResponse>('/academic/overview');
      setOverview(data);
    } catch (err) {
      onError(err);
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    let active = true;
    apiRequest<AcademicOverviewResponse>('/academic/overview')
      .then((data) => {
        if (active) setOverview(data);
      })
      .catch((err) => {
        if (active) onError(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [onError]);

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

  const handleCreateSemester = async (e: React.FormEvent) => {
    e.preventDefault();
    if (semModuleIds.length === 0) {
      onError(new Error(labels.semesterModulesRequiredError));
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
      onSuccess(labels.semesterCreatedSuccess);
      await loadOverview();
      onRefreshAll();
    } catch (err) {
      onError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveSemesterModules = async (semestreId: string) => {
    if (editingSemModuleDraft.length === 0) {
      onError(new Error(labels.semesterModulesRequiredError));
      return;
    }
    setBusyKey(`sem-mod-${semestreId}`);
    try {
      await apiRequest(`/academic/semestres/${encodeURIComponent(semestreId)}/modules`, {
        method: 'PUT',
        body: JSON.stringify({ module_ids: editingSemModuleDraft }),
      });
      setEditingSemModulesId(null);
      onSuccess(labels.semesterUpdatedSuccess);
      await loadOverview();
      onRefreshAll();
    } catch (err) {
      onError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleParsePdfRoster = async (file: File | null) => {
    if (!file) return;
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
      onError(err);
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
        onSuccess(labels.pdfImportSuccess);
        await loadOverview();
        onRefreshAll();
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
      onSuccess(labels.sectionAddedSuccess);
      await loadOverview();
      onRefreshAll();
    } catch (err) {
      onError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateEdtForSemesterSection = async (sem: MetaSemestre, sectionId: string, sectionCode: string) => {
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
      onRefreshAll();
      if (created?.id) {
        onOpenEdt(created.id);
      }
    } catch (err) {
      onError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateModule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modHasCm && !modHasTd && !modHasTp) {
      onError(new Error(labels.moduleTypesRequiredError));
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
      onSuccess(labels.moduleSavedSuccess);
      await loadOverview();
      onRefreshAll();
    } catch (err) {
      onError(err);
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
      onError(new Error(labels.moduleTypesRequiredError));
      return;
    }
    setBusyKey(`mod-type-${mod.id}`);
    try {
      await apiRequest(`/academic/modules/${encodeURIComponent(mod.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          has_cm: nextCm,
          has_td: nextTd,
          has_tp: nextTp,
        }),
      });
      onSuccess(labels.moduleSavedSuccess);
      await loadOverview();
      onRefreshAll();
    } catch (err) {
      onError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveModuleTeachers = async (modId: string) => {
    setBusyKey(`mod-teach-${modId}`);
    try {
      await apiRequest(`/academic/modules/${encodeURIComponent(modId)}/enseignants`, {
        method: 'PUT',
        body: JSON.stringify({ enseignant_ids: editingModTeachersDraft }),
      });
      setEditingModTeachersId(null);
      onSuccess(labels.moduleTeachersSavedSuccess);
      await loadOverview();
      onRefreshAll();
    } catch (err) {
      onError(err);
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
      onSuccess(labels.teacherRankSavedSuccess);
      await loadOverview();
      onRefreshAll();
    } catch (err) {
      onError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleSubmitTeacherModulesForDean = async (teacherId: string) => {
    setBusyKey(`tmod-${teacherId}`);
    try {
      await apiRequest(`/academic/teachers/${encodeURIComponent(teacherId)}/modules-request`, {
        method: 'POST',
        body: JSON.stringify({
          module_ids: editingTeacherModsDraft,
          ...(teacherModsMotif.trim() ? { motif: teacherModsMotif.trim() } : {}),
        }),
      });
      setEditingTeacherModsId(null);
      setTeacherModsMotif('');
      onSuccess(labels.teacherModulesProposedSuccess);
      await loadOverview();
      onRefreshAll();
    } catch (err) {
      onError(err);
    } finally {
      setBusyKey(null);
    }
  };

  if (loading && !overview) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-3xl border border-[#E5E5EA] bg-white p-10 text-xs text-[#6E6E73]">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>{labels.availabilityChecking}</span>
      </div>
    );
  }

  const modules = overview?.modules ?? [];
  const teachers = overview?.teachers ?? [];
  const sections = overview?.sections ?? [];
  const groupes = overview?.groupes ?? [];
  const semestres = overview?.semestres ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#E5E5EA] bg-white p-4">
        <div className="flex items-center gap-2">
          <GraduationCap className="h-5 w-5 text-[#00752E]" />
          <h3 className="text-sm font-bold text-[#1D1D1F]">{labels.structureTitle}</h3>
        </div>
        <div className="inline-flex rounded-2xl bg-[#F5F5F7] p-1">
          {(
            [
              { id: 'semesters', label: labels.semestersTab, Icon: CalendarPlus },
              { id: 'modules', label: labels.modulesTab, Icon: BookOpen },
              { id: 'teachers', label: labels.teachersTab, Icon: Users },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all ${
                tab === id
                  ? 'bg-white text-[#1D1D1F] shadow-2xs'
                  : 'text-[#6E6E73] hover:text-[#1D1D1F]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {tab === 'semesters' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <form
            onSubmit={(e) => void handleCreateSemester(e)}
            className="space-y-3 rounded-3xl border border-[#E5E5EA] bg-white p-4 lg:col-span-5"
          >
            <div className="flex items-center gap-2">
              <Plus className="h-4 w-4 text-[#00752E]" />
              <h4 className="text-xs font-bold text-[#1D1D1F]">{labels.createSemesterBtn}</h4>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={semCode}
                onChange={(e) => setSemCode(e.target.value)}
                placeholder={`${labels.semesterCodeLabel} (ex: S5-L3-26)`}
                className="rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] px-3 py-2 text-xs text-[#1D1D1F] outline-none focus:border-[#00752E]"
              />
              <input
                type="text"
                required
                value={semNom}
                onChange={(e) => setSemNom(e.target.value)}
                placeholder={labels.semesterNameLabel}
                className="rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] px-3 py-2 text-xs text-[#1D1D1F] outline-none focus:border-[#00752E]"
              />
              <select
                value={semNiveau}
                onChange={(e) => setSemNiveau(e.target.value)}
                aria-label={labels.semesterLevelLabel}
                className="rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 text-xs font-semibold text-[#1D1D1F]"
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
                aria-label={labels.semesterPeriodLabel}
                className="rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 text-xs font-semibold text-[#1D1D1F]"
              >
                {['S1', 'S2', 'S3', 'S4', 'S5', 'S6'].map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <div>
                <label className="mb-1 block text-[10px] text-[#6E6E73]">
                  {labels.semesterStartLabel}
                </label>
                <input
                  type="date"
                  required
                  value={semStart}
                  onChange={(e) => setSemStart(e.target.value)}
                  className="w-full rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-2.5 py-1.5 font-mono text-xs text-[#1D1D1F]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] text-[#6E6E73]">
                  {labels.semesterEndLabel}
                </label>
                <input
                  type="date"
                  required
                  value={semEnd}
                  onChange={(e) => setSemEnd(e.target.value)}
                  className="w-full rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-2.5 py-1.5 font-mono text-xs text-[#1D1D1F]"
                />
              </div>
              <input
                type="text"
                required
                value={semAnnee}
                onChange={(e) => setSemAnnee(e.target.value)}
                placeholder={labels.printYearLabel}
                className="col-span-2 rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] px-3 py-1.5 font-mono text-xs text-[#1D1D1F]"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#1D1D1F]">
                <span>{labels.semesterModulesLabel} *</span>
                <span className="font-mono text-[#00752E]">{semModuleIds.length}</span>
              </div>
              <p className="text-[10px] text-[#B45309]">{labels.semesterModulesRequiredHint}</p>
              <div className="max-h-44 space-y-1 overflow-y-auto rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-2">
                {modules.map((m) => {
                  const checked = semModuleIds.includes(m.id);
                  return (
                    <label
                      key={m.id}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-xs ${
                        checked ? 'bg-[#EAF6EE] text-[#005C24]' : 'hover:bg-white'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSemModuleIds((prev) =>
                              checked ? prev.filter((id) => id !== m.id) : [...prev, m.id]
                            )
                          }
                          className="accent-[#00752E]"
                        />
                        <span className="font-mono font-bold">{m.code}</span>
                        <span className="truncate">{m.nom ?? m.intitule}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-[#6E6E73]">
                        {[
                          m.has_cm !== false ? 'CM' : null,
                          m.has_td !== false ? 'TD' : null,
                          m.has_tp ? 'TP' : null,
                        ]
                          .filter(Boolean)
                          .join('/')}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {sections.length > 0 && (
              <div className="space-y-1">
                <div className="text-[11px] font-semibold text-[#1D1D1F]">
                  {labels.semesterSectionsLabel}
                </div>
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
                        {sec.code} ({sec.niveau})
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={busyKey === 'create-sem' || semModuleIds.length === 0}
              className="w-full rounded-full bg-[#00752E] py-2 text-xs font-semibold text-white hover:bg-[#005C24] disabled:opacity-50"
            >
              {busyKey === 'create-sem' ? labels.saving : labels.createSemesterBtn}
            </button>
          </form>

          <div className="space-y-3 lg:col-span-7">
            {semestres.map((sem) => {
              const attachedModIds = semModulesMap.get(sem.id) ?? [];
              const attachedSecIds = semSectionsMap.get(sem.id) ?? [];
              const attachedMods = modules.filter((m) => attachedModIds.includes(m.id));
              const attachedSecs = sections.filter((s) => attachedSecIds.includes(s.id));
              const unattachedSecs = sections.filter((s) => !attachedSecIds.includes(s.id));
              const isEditingMods = editingSemModulesId === sem.id;
              const isAddingSec = addingSectionSemId === sem.id;

              return (
                <div
                  key={sem.id}
                  className="space-y-3 rounded-3xl border border-[#E5E5EA] bg-white p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-[#EAF6EE] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#00752E]">
                          {sem.code}
                        </span>
                        <span className="rounded-full bg-[#F5F5F7] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#6E6E73]">
                          {sem.niveau} · {sem.periode}
                        </span>
                      </div>
                      <h4 className="mt-1 text-sm font-bold text-[#1D1D1F]">{sem.nom}</h4>
                      <div className="mt-0.5 font-mono text-[11px] text-[#6E6E73]">
                        {sem.date_debut} → {sem.date_fin} · {sem.annee_universitaire}
                      </div>
                    </div>
                  </div>

                  {/* Modules section */}
                  <div className="space-y-2 rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-[#1D1D1F]">
                        {labels.semesterModulesLabel} ({attachedMods.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (isEditingMods) {
                            setEditingSemModulesId(null);
                          } else {
                            setEditingSemModulesId(sem.id);
                            setEditingSemModuleDraft(attachedModIds);
                          }
                        }}
                        className="text-[11px] font-semibold text-[#00752E] hover:underline"
                      >
                        {isEditingMods ? labels.close : labels.editAsDraftBtn.split(' ')[0]}
                      </button>
                    </div>

                    {isEditingMods ? (
                      <div className="space-y-2">
                        <div className="flex flex-wrap gap-1.5">
                          {modules.map((m) => {
                            const selected = editingSemModuleDraft.includes(m.id);
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() =>
                                  setEditingSemModuleDraft((prev) =>
                                    selected ? prev.filter((x) => x !== m.id) : [...prev, m.id]
                                  )
                                }
                                className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                                  selected
                                    ? 'border-[#00752E] bg-[#EAF6EE] text-[#00752E]'
                                    : 'border-[#E5E5EA] bg-white text-[#6E6E73]'
                                }`}
                              >
                                {m.code}
                              </button>
                            );
                          })}
                        </div>
                        <button
                          type="button"
                          disabled={
                            busyKey === `sem-mod-${sem.id}` || editingSemModuleDraft.length === 0
                          }
                          onClick={() => void handleSaveSemesterModules(sem.id)}
                          className="rounded-full bg-[#00752E] px-3 py-1 text-[11px] font-semibold text-white disabled:opacity-50"
                        >
                          {labels.save}
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {attachedMods.map((m) => (
                          <span
                            key={m.id}
                            className="inline-flex items-center gap-1 rounded-full border border-[#E5E5EA] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#1D1D1F]"
                          >
                            <span className="font-mono text-[#00752E]">{m.code}</span>
                            <span>{m.nom ?? m.intitule}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Sections & groups */}
                  <div className="space-y-2 rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-3">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#1D1D1F]">
                        <Layers className="h-3.5 w-3.5 text-[#00752E]" />
                        {labels.semesterSectionsLabel} ({attachedSecs.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setAddingSectionSemId(isAddingSec ? null : sem.id);
                          setSectionMode('new');
                          setPdfPreview(null);
                          setPdfFileName('');
                          setExistingSectionPick(unattachedSecs[0]?.id ?? '');
                        }}
                        className="inline-flex items-center gap-1 rounded-full bg-[#EAF6EE] px-2.5 py-1 text-[11px] font-semibold text-[#00752E]"
                      >
                        <Plus className="h-3 w-3" />
                        <span>{labels.addSectionToSemesterBtn}</span>
                      </button>
                    </div>

                    {isAddingSec && (
                      <div className="space-y-2 rounded-2xl border border-[#00752E]/20 bg-white p-3">
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => setSectionMode('new')}
                            className={`rounded-xl px-2.5 py-1 text-[11px] font-semibold ${
                              sectionMode === 'new'
                                ? 'bg-[#00752E] text-white'
                                : 'bg-[#F5F5F7] text-[#6E6E73]'
                            }`}
                          >
                            {labels.newSectionOption}
                          </button>
                          <button
                            type="button"
                            onClick={() => setSectionMode('pdf')}
                            className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-semibold ${
                              sectionMode === 'pdf'
                                ? 'bg-[#00752E] text-white'
                                : 'bg-[#F5F5F7] text-[#6E6E73]'
                            }`}
                          >
                            <FileUp className="h-3 w-3" />
                            <span>{labels.pdfSectionOption}</span>
                          </button>
                          {unattachedSecs.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setSectionMode('existing')}
                              className={`rounded-xl px-2.5 py-1 text-[11px] font-semibold ${
                                sectionMode === 'existing'
                                  ? 'bg-[#00752E] text-white'
                                  : 'bg-[#F5F5F7] text-[#6E6E73]'
                              }`}
                            >
                              {labels.existingSectionOption}
                            </button>
                          )}
                        </div>

                        {sectionMode === 'pdf' ? (
                          <div className="space-y-2.5">
                            <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-[#00752E]/40 bg-[#FBFBFD] px-3 py-4 text-center transition hover:bg-[#EAF6EE]/40">
                              {pdfParsing ? (
                                <Loader2 className="h-5 w-5 animate-spin text-[#00752E]" />
                              ) : (
                                <FileText className="h-5 w-5 text-[#00752E]" />
                              )}
                              <span className="text-xs font-bold text-[#1D1D1F]">
                                {pdfParsing
                                  ? labels.pdfParsingLabel
                                  : pdfFileName || labels.uploadPdfTitle}
                              </span>
                              <span className="text-[11px] text-[#8E8E93]">
                                {labels.uploadPdfHint}
                              </span>
                              <input
                                type="file"
                                accept="application/pdf,.pdf"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0] ?? null;
                                  void handleParsePdfRoster(f);
                                  e.target.value = '';
                                }}
                              />
                            </label>

                            {pdfPreview && (
                              <div className="space-y-2 rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-2.5">
                                {pdfPreview.metadata.offre_de_formation && (
                                  <div className="text-[11px] font-semibold text-[#1D1D1F]">
                                    <span className="text-[#8E8E93]">
                                      {labels.pdfDetectedMetadata}:{' '}
                                    </span>
                                    {pdfPreview.metadata.offre_de_formation}
                                    {pdfPreview.metadata.semestre
                                      ? ` · ${pdfPreview.metadata.semestre}`
                                      : ''}
                                    {pdfPreview.metadata.annee_academique
                                      ? ` · ${pdfPreview.metadata.annee_academique}`
                                      : ''}
                                  </div>
                                )}
                                <div className="flex flex-wrap gap-1.5">
                                  {pdfPreview.sections.map((sec) => (
                                    <div
                                      key={sec.code}
                                      className="rounded-xl border border-[#E5E5EA] bg-white px-2.5 py-1.5 text-[11px]"
                                    >
                                      <span className="font-mono font-bold text-[#00752E]">
                                        {sec.code}
                                      </span>{' '}
                                      <span className="text-[#6E6E73]">
                                        ({sec.studentCount} {labels.pdfStudentsCountLabel})
                                      </span>
                                      <div className="mt-1 flex flex-wrap gap-1">
                                        {sec.groups.map((g) => (
                                          <span
                                            key={g.code}
                                            className="rounded-full bg-[#EAF6EE] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#00752E]"
                                          >
                                            {g.code}: {g.studentCount}
                                          </span>
                                        ))}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                                {pdfPreview.warnings.length > 0 && (
                                  <p className="text-[10px] text-[#B45309]">
                                    {pdfPreview.warnings.join(' · ')}
                                  </p>
                                )}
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
                              className="rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] px-2.5 py-1.5 text-xs"
                            />
                            <input
                              type="text"
                              value={newSecNom}
                              onChange={(e) => setNewSecNom(e.target.value)}
                              placeholder="Section B"
                              className="rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] px-2.5 py-1.5 text-xs"
                            />
                            <input
                              type="text"
                              value={newSecFiliere}
                              onChange={(e) => setNewSecFiliere(e.target.value)}
                              placeholder="Informatique"
                              className="col-span-2 rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] px-2.5 py-1.5 text-xs"
                            />
                            <input
                              type="number"
                              min={1}
                              max={12}
                              value={newSecGroupCount}
                              onChange={(e) => setNewSecGroupCount(Number(e.target.value) || 1)}
                              title={labels.sectionGroupCountLabel}
                              placeholder={labels.sectionGroupCountLabel}
                              className="rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] px-2.5 py-1.5 font-mono text-xs"
                            />
                            <input
                              type="number"
                              min={10}
                              max={200}
                              value={newSecCapacity}
                              onChange={(e) => setNewSecCapacity(Number(e.target.value) || 30)}
                              title={labels.sectionCapacityLabel}
                              placeholder={labels.sectionCapacityLabel}
                              className="rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] px-2.5 py-1.5 font-mono text-xs"
                            />
                          </div>
                        )}

                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setAddingSectionSemId(null)}
                            className="rounded-full bg-[#F5F5F7] px-3 py-1 text-[11px] font-semibold text-[#6E6E73]"
                          >
                            {labels.cancel}
                          </button>
                          <button
                            type="button"
                            disabled={
                              busyKey === `add-sec-${sem.id}` ||
                              pdfParsing ||
                              (sectionMode === 'existing' && !existingSectionPick) ||
                              (sectionMode === 'new' && (!newSecCode.trim() || !newSecNom.trim())) ||
                              (sectionMode === 'pdf' &&
                                (!pdfPreview || pdfPreview.students.length === 0))
                            }
                            onClick={() => void handleAddSectionToSemester(sem)}
                            className="rounded-full bg-[#00752E] px-3 py-1 text-[11px] font-semibold text-white disabled:opacity-50"
                          >
                            {sectionMode === 'pdf' ? labels.pdfImportConfirmBtn : labels.save}
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="space-y-1.5">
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
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E5EA] bg-white px-3 py-2"
                          >
                            <div>
                              <div className="flex items-center gap-2 text-xs font-bold text-[#1D1D1F]">
                                <span className="font-mono text-[#00752E]">{sec.code}</span>
                                <span>{sec.nom}</span>
                              </div>
                              <div className="mt-0.5 font-mono text-[10px] text-[#6E6E73]">
                                {secGroups.map((g) => g.code).join(', ') || '—'}
                              </div>
                            </div>
                            {matchingEdt ? (
                              <button
                                type="button"
                                onClick={() => onOpenEdt(matchingEdt.id)}
                                className="rounded-full bg-[#F5F5F7] px-3 py-1 text-[11px] font-semibold text-[#1D1D1F] hover:bg-[#E5E5EA]"
                              >
                                {labels.openTimetableBtn}
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={busyKey === `edt-${sem.id}-${sec.id}`}
                                onClick={() =>
                                  void handleCreateEdtForSemesterSection(sem, sec.id, sec.code)
                                }
                                className="rounded-full bg-[#00752E] px-3 py-1 text-[11px] font-semibold text-white disabled:opacity-50"
                              >
                                {labels.createTimetableForSectionBtn}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'modules' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <form
            onSubmit={(e) => void handleCreateModule(e)}
            className="space-y-3 rounded-3xl border border-[#E5E5EA] bg-white p-4 lg:col-span-4"
          >
            <h4 className="text-xs font-bold text-[#1D1D1F]">{labels.createModuleBtn}</h4>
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

            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-[#1D1D1F]">
                {labels.moduleTypesLabel} *
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    {
                      label: 'Cour (CM)',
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
                    className={`rounded-2xl border p-2 ${
                      item.checked ? 'border-[#00752E] bg-[#EAF6EE]/50' : 'border-[#E5E5EA]'
                    }`}
                  >
                    <label className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold">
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
            </div>

            <div className="space-y-1">
              <div className="text-[11px] font-semibold text-[#1D1D1F]">
                {labels.moduleTeachersLabel}
              </div>
              <div className="max-h-40 space-y-1 overflow-y-auto rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-2">
                {teachers.map((t) => {
                  const checked = modTeacherIds.includes(t.id);
                  const allowed = getTeacherAllowedTypes(t);
                  return (
                    <label
                      key={t.id}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2 py-1 text-xs hover:bg-white"
                    >
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setModTeacherIds((prev) =>
                              checked ? prev.filter((x) => x !== t.id) : [...prev, t.id]
                            )
                          }
                          className="accent-[#00752E]"
                        />
                        <span>{t.nom_complet}</span>
                      </span>
                      <span className="font-mono text-[10px] text-[#6E6E73]">
                        {t.grade ?? 'MAA'} ({allowed.join('/')})
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={busyKey === 'create-mod' || (!modHasCm && !modHasTd && !modHasTp)}
              className="w-full rounded-full bg-[#00752E] py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              {labels.createModuleBtn}
            </button>
          </form>

          <div className="space-y-3 lg:col-span-8">
            {modules.map((mod) => {
              const assignedIds = moduleTeachersMap.get(mod.id) ?? [];
              const assignedTeachers = teachers.filter((t) => assignedIds.includes(t.id));
              const isEditingTeach = editingModTeachersId === mod.id;

              return (
                <div
                  key={mod.id}
                  className="space-y-2.5 rounded-3xl border border-[#E5E5EA] bg-white p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#00752E]">
                          {mod.code}
                        </span>
                        <span className="text-sm font-bold text-[#1D1D1F]">
                          {mod.nom ?? mod.intitule}
                        </span>
                      </div>
                      {mod.specialite && (
                        <div className="text-[11px] text-[#6E6E73]">{mod.specialite}</div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {(
                        [
                          { field: 'has_cm', label: 'CM', active: mod.has_cm !== false },
                          { field: 'has_td', label: 'TD', active: mod.has_td !== false },
                          { field: 'has_tp', label: 'TP', active: Boolean(mod.has_tp) },
                        ] as const
                      ).map((item) => (
                        <button
                          key={item.field}
                          type="button"
                          disabled={busyKey === `mod-type-${mod.id}`}
                          onClick={() => void handleToggleModuleType(mod, item.field)}
                          className={`rounded-full px-3 py-1 font-mono text-[11px] font-bold transition-colors ${
                            item.active
                              ? 'bg-[#00752E] text-white'
                              : 'bg-[#F5F5F7] text-[#8E8E93] hover:text-[#1D1D1F]'
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-[#1D1D1F]">
                        {labels.moduleTeachersLabel} ({assignedTeachers.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (isEditingTeach) {
                            setEditingModTeachersId(null);
                          } else {
                            setEditingModTeachersId(mod.id);
                            setEditingModTeachersDraft(assignedIds);
                          }
                        }}
                        className="text-[11px] font-semibold text-[#00752E] hover:underline"
                      >
                        {isEditingTeach ? labels.close : labels.editAsDraftBtn.split(' ')[0]}
                      </button>
                    </div>

                    {isEditingTeach ? (
                      <div className="mt-2 space-y-2">
                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                          {teachers.map((t) => {
                            const selected = editingModTeachersDraft.includes(t.id);
                            const allowed = getTeacherAllowedTypes(t);
                            return (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() =>
                                  setEditingModTeachersDraft((prev) =>
                                    selected ? prev.filter((x) => x !== t.id) : [...prev, t.id]
                                  )
                                }
                                className={`flex items-center justify-between rounded-xl border px-2.5 py-1.5 text-xs ${
                                  selected
                                    ? 'border-[#00752E] bg-[#EAF6EE] text-[#005C24]'
                                    : 'border-[#E5E5EA] bg-white text-[#6E6E73]'
                                }`}
                              >
                                <span className="truncate font-semibold">{t.nom_complet}</span>
                                <span className="font-mono text-[10px]">
                                  {t.grade ?? 'MAA'} ({allowed.join('/')})
                                </span>
                              </button>
                            );
                          })}
                        </div>
                        <button
                          type="button"
                          disabled={busyKey === `mod-teach-${mod.id}`}
                          onClick={() => void handleSaveModuleTeachers(mod.id)}
                          className="inline-flex items-center gap-1 rounded-full bg-[#00752E] px-3 py-1 text-[11px] font-semibold text-white"
                        >
                          <Check className="h-3 w-3" />
                          <span>{labels.save}</span>
                        </button>
                      </div>
                    ) : (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {assignedTeachers.length === 0 ? (
                          <span className="text-[11px] text-[#8E8E93]">
                            {labels.noQualifiedTeachers}
                          </span>
                        ) : (
                          assignedTeachers.map((t) => {
                            const allowed = getTeacherAllowedTypes(t);
                            return (
                              <span
                                key={t.id}
                                className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-white px-2.5 py-0.5 text-[11px]"
                              >
                                <span className="font-semibold text-[#1D1D1F]">
                                  {t.nom_complet}
                                </span>
                                <span className="rounded bg-[#F5F5F7] px-1.5 font-mono text-[10px] font-bold text-[#00752E]">
                                  {t.grade ?? 'MAA'} · {allowed.join('/')}
                                </span>
                              </span>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'teachers' && (
        <div className="space-y-3">
          <div className="rounded-2xl border border-[#0284C7]/20 bg-[#F0F7FF] px-4 py-2.5 text-xs font-medium text-[#0369A1]">
            {labels.deanApprovalNotice}
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {teachers.map((t) => {
              const rank = ((t.statut_enseignant === 'VACATAIRE' ? 'VACATAIRE' : t.grade) ??
                'MAA') as TeacherRankKey;
              const cmException = Boolean(t.peut_assurer_cm_exception);
              const allowed = getTeacherAllowedTypes(t);
              const isBusy = busyKey === `rank-${t.id}`;
              const isModBusy = busyKey === `tmod-${t.id}`;
              const teacherCurrentModuleIds = (overview?.module_enseignants ?? [])
                .filter((me) => me.enseignant_id === t.id)
                .map((me) => me.module_id);
              const teacherCurrentModules = modules.filter((m) =>
                teacherCurrentModuleIds.includes(m.id)
              );
              const pendingReq = (overview?.teacher_module_requests ?? []).find(
                (r) => r.enseignant_id === t.id && r.statut === 'EN_ATTENTE_DOYEN'
              );
              const isEditingMyMods = editingTeacherModsId === t.id;

              return (
                <div
                  key={t.id}
                  className="flex flex-col justify-between gap-3 rounded-3xl border border-[#E5E5EA] bg-white p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-[#1D1D1F]">{t.nom_complet}</div>
                      <div className="mt-0.5 text-[11px] text-[#6E6E73]">
                        {t.specialite ?? '—'} ·{' '}
                        <span className="font-semibold text-[#00752E]">
                          {labels.allowedTypesPrefix} {allowed.join(' / ')}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold ${
                        allowed.includes('CM')
                          ? 'bg-[#EAF6EE] text-[#00752E]'
                          : 'bg-[#FFF8EB] text-[#B45309]'
                      }`}
                    >
                      {rank}
                    </span>
                  </div>

                  {/* Assigned modules + propose change for Dean approval */}
                  <div className="space-y-2 rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[11px] font-bold text-[#1D1D1F]">
                        {labels.teacherModulesLabel} ({teacherCurrentModules.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (isEditingMyMods) {
                            setEditingTeacherModsId(null);
                          } else {
                            setEditingTeacherModsId(t.id);
                            setEditingTeacherModsDraft(
                              pendingReq ? pendingReq.module_ids_proposes : teacherCurrentModuleIds
                            );
                            setTeacherModsMotif(pendingReq?.motif ?? '');
                          }
                        }}
                        className="text-[11px] font-semibold text-[#00752E] hover:underline"
                      >
                        {isEditingMyMods ? labels.close : labels.proposeModulesChangeBtn}
                      </button>
                    </div>

                    {pendingReq && (
                      <div className="rounded-xl border border-[#D97706]/30 bg-[#FFFBEB] px-2.5 py-1.5 text-[11px] text-[#92400E]">
                        <span className="font-bold">{labels.pendingDeanApprovalBadge}: </span>
                        <span className="font-mono">
                          {pendingReq.modules_proposes.map((m) => m.code).join(', ') || '—'}
                        </span>
                      </div>
                    )}

                    {isEditingMyMods ? (
                      <div className="space-y-2 pt-1">
                        <div className="flex flex-wrap gap-1.5">
                          {modules.map((m) => {
                            const selected = editingTeacherModsDraft.includes(m.id);
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() =>
                                  setEditingTeacherModsDraft((prev) =>
                                    selected ? prev.filter((x) => x !== m.id) : [...prev, m.id]
                                  )
                                }
                                className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                  selected
                                    ? 'border-[#00752E] bg-[#EAF6EE] text-[#00752E]'
                                    : 'border-[#E5E5EA] bg-white text-[#6E6E73]'
                                }`}
                              >
                                {m.code}
                              </button>
                            );
                          })}
                        </div>
                        <input
                          type="text"
                          value={teacherModsMotif}
                          onChange={(e) => setTeacherModsMotif(e.target.value)}
                          placeholder={labels.motifOptionalLabel}
                          className="w-full rounded-xl border border-[#E5E5EA] bg-white px-2.5 py-1.5 text-xs text-[#1D1D1F] outline-none focus:border-[#00752E]"
                        />
                        <button
                          type="button"
                          disabled={isModBusy}
                          onClick={() => void handleSubmitTeacherModulesForDean(t.id)}
                          className="inline-flex items-center gap-1 rounded-full bg-[#00752E] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#005C24] disabled:opacity-50"
                        >
                          <Check className="h-3 w-3" />
                          <span>{isModBusy ? labels.saving : labels.submitToDeanBtn}</span>
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {teacherCurrentModules.length === 0 ? (
                          <span className="text-[11px] text-[#8E8E93]">—</span>
                        ) : (
                          teacherCurrentModules.map((m) => (
                            <span
                              key={m.id}
                              className="rounded-full border border-[#E5E5EA] bg-white px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#1D1D1F]"
                            >
                              {m.code}
                            </span>
                          ))
                        )}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <label className="block text-[11px] font-semibold text-[#6E6E73]">
                      {labels.teacherRankLabel}
                    </label>
                    <select
                      disabled={isBusy}
                      value={rank}
                      onChange={(e) => {
                        const nextRank = e.target.value as TeacherRankKey;
                        void handleUpdateTeacherRank(
                          t.id,
                          nextRank,
                          nextRank === 'MAA' ? cmException : false
                        );
                      }}
                      className="w-full rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 text-xs font-semibold text-[#1D1D1F]"
                    >
                      {RANK_KEYS.map((rk) => (
                        <option key={rk} value={rk}>
                          {labels.rankLabels[rk] ?? rk}
                        </option>
                      ))}
                    </select>

                    {rank === 'MAA' && (
                      <label className="flex cursor-pointer items-start gap-2 rounded-2xl border border-[#00752E]/20 bg-[#EAF6EE]/60 p-2.5 text-[11px]">
                        <input
                          type="checkbox"
                          disabled={isBusy}
                          checked={cmException}
                          onChange={(e) =>
                            void handleUpdateTeacherRank(t.id, 'MAA', e.target.checked)
                          }
                          className="mt-0.5 accent-[#00752E]"
                        />
                        <div>
                          <div className="inline-flex items-center gap-1 font-bold text-[#005C24]">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            <span>{labels.teacherCmExceptionLabel}</span>
                          </div>
                          <div className="text-[10px] text-[#005C24]/80">
                            {labels.teacherCmExceptionHint}
                          </div>
                        </div>
                      </label>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
