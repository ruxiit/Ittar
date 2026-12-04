'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  FileText,
  FileUp,
  Layers,
  Loader2,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { apiRequest } from '@/lib/api';
import type { M1Labels } from './labels';
import type {
  EdtItem,
  EdtMetaResponse,
  GenerateTimetableResponse,
  ImportedPdfRosterResponse,
  ParsedRosterResponse,
} from './types';

interface GenerateTimetableModalProps {
  meta: EdtMetaResponse;
  edts: EdtItem[];
  labels: M1Labels;
  onClose: () => void;
  onRefreshData: () => void;
  onGeneratedOpened: (edtId: string, summaryMsg: string) => void;
  onError: (err: unknown) => void;
}

export function GenerateTimetableModal({
  meta,
  edts,
  labels,
  onClose,
  onRefreshData,
  onGeneratedOpened,
  onError,
}: GenerateTimetableModalProps) {
  const semestres = useMemo(() => meta.semestres ?? [], [meta.semestres]);

  const initialSem = useMemo(
    () => semestres.find((s) => s.code.includes('IA')) ?? semestres[0] ?? null,
    [semestres]
  );

  const [selectedSemId, setSelectedSemId] = useState<string>(() => initialSem?.id ?? '');
  const [moduleOverrides, setModuleOverrides] = useState<Record<string, string[]>>({});
  const [selectedSectionId, setSelectedSectionId] = useState<string>(() => {
    const attached = initialSem?.section_ids ?? [];
    return attached[0] ?? meta.sections[0]?.id ?? '';
  });
  const [prioritizeWishes, setPrioritizeWishes] = useState(true);
  const [allowEvening, setAllowEvening] = useState(true);
  const [createRevision, setCreateRevision] = useState(true);

  // Inline PDF roster upload inside generator
  const [pdfUploading, setPdfUploading] = useState(false);
  const [pdfPreview, setPdfPreview] = useState<ParsedRosterResponse | null>(null);
  const [pdfFileName, setPdfFileName] = useState('');

  // Generation state
  const [generating, setGenerating] = useState(false);
  const [result, setResult] = useState<GenerateTimetableResponse | null>(null);

  const currentSem = useMemo(
    () => semestres.find((s) => s.id === selectedSemId) ?? initialSem,
    [semestres, selectedSemId, initialSem]
  );

  const selectedModuleIds = useMemo(() => {
    if (!currentSem) return [];
    return moduleOverrides[currentSem.id] ?? currentSem.module_ids ?? [];
  }, [currentSem, moduleOverrides]);

  const effectiveSectionId = useMemo(() => {
    if (selectedSectionId && meta.sections.some((s) => s.id === selectedSectionId)) {
      return selectedSectionId;
    }
    const attached = currentSem?.section_ids ?? [];
    return attached[0] ?? meta.sections[0]?.id ?? '';
  }, [selectedSectionId, meta.sections, currentSem]);

  const currentSection = useMemo(
    () => meta.sections.find((s) => s.id === effectiveSectionId) ?? null,
    [meta.sections, effectiveSectionId]
  );

  const sectionGroups = useMemo(
    () =>
      currentSection
        ? meta.groupes.filter((g) => g.section_id === currentSection.id)
        : [],
    [meta.groupes, currentSection]
  );

  const existingPublishedForPair = useMemo(() => {
    if (!currentSem || !currentSection) return null;
    const hasDraft = edts.some(
      (e) =>
        e.statut === 'BROUILLON' &&
        e.section_id === currentSection.id &&
        (e.semestre_id === currentSem.id || e.semestre === currentSem.code)
    );
    if (hasDraft) return null;
    return (
      edts.find(
        (e) =>
          e.statut === 'PUBLIE' &&
          e.section_id === currentSection.id &&
          (e.semestre_id === currentSem.id || e.semestre === currentSem.code)
      ) ?? null
    );
  }, [edts, currentSem, currentSection]);

  const handleSelectSemester = (nextSemId: string) => {
    setSelectedSemId(nextSemId);
    const nextSem = semestres.find((s) => s.id === nextSemId);
    if (nextSem?.section_ids && nextSem.section_ids.length > 0) {
      setSelectedSectionId(nextSem.section_ids[0]);
    }
  };

  const toggleModule = (mid: string) => {
    if (!currentSem) return;
    const cur = moduleOverrides[currentSem.id] ?? currentSem.module_ids ?? [];
    const next = cur.includes(mid) ? cur.filter((x) => x !== mid) : [...cur, mid];
    setModuleOverrides((prev) => ({ ...prev, [currentSem.id]: next }));
  };

  const handleUploadAndImportPdf = async (file: File | null) => {
    if (!file || !currentSem) return;
    setPdfUploading(true);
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

      if (parsed.students.length > 0) {
        const imported = await apiRequest<ImportedPdfRosterResponse>(
          `/academic/semestres/${encodeURIComponent(currentSem.id)}/import-pdf`,
          {
            method: 'POST',
            body: JSON.stringify({
              students: parsed.students,
              offre_de_formation: parsed.metadata.offre_de_formation,
              filiere: parsed.metadata.offre_de_formation || 'Informatique',
              niveau: currentSem.niveau,
            }),
          }
        );
        if (imported.sections[0]?.id) {
          setSelectedSectionId(imported.sections[0].id);
        }
        onRefreshData();
      }
    } catch (err) {
      onError(err);
      setPdfFileName('');
    } finally {
      setPdfUploading(false);
    }
  };

  const handleGenerate = async () => {
    if (!currentSem || !currentSection || selectedModuleIds.length === 0) return;
    setGenerating(true);
    try {
      const res = await apiRequest<GenerateTimetableResponse>('/edt/generate', {
        method: 'POST',
        body: JSON.stringify({
          semestre_id: currentSem.id,
          section_id: currentSection.id,
          module_ids: selectedModuleIds,
          prioritize_wishes: prioritizeWishes,
          allow_evening: allowEvening,
          create_revision: createRevision,
        }),
      });
      setResult(res);
      onRefreshData();
    } catch (err) {
      onError(err);
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[#E5E5EA] bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E5E5EA] bg-[#FBFBFD] px-5 py-4">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#EAF6EE] text-[#00752E]">
              <Sparkles className="h-4.5 w-4.5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-[#1D1D1F]">
                {labels.generateModalTitle}
              </h3>
              <p className="mt-0.5 text-xs text-[#6E6E73]">{labels.generateModalSubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-[#8E8E93] hover:bg-[#EAEAEF] hover:text-[#1D1D1F]"
            aria-label={labels.close}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {!result ? (
            <>
              {/* Step 1: Semester & Modules */}
              <div className="space-y-2.5 rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#1D1D1F]">
                    {labels.generateStep1Title}
                  </span>
                  <span className="rounded-full bg-[#EAF6EE] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#00752E]">
                    {selectedModuleIds.length} {labels.generateModulesCountLabel}
                  </span>
                </div>

                <select
                  value={currentSem?.id ?? ''}
                  onChange={(e) => handleSelectSemester(e.target.value)}
                  className="w-full rounded-xl border border-[#E5E5EA] bg-white px-3 py-2 text-xs font-semibold text-[#1D1D1F]"
                >
                  {semestres.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.nom} ({s.annee_universitaire})
                    </option>
                  ))}
                </select>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {meta.modules
                    .filter(
                      (m) =>
                        (currentSem?.module_ids ?? []).includes(m.id) ||
                        selectedModuleIds.includes(m.id)
                    )
                    .map((mod) => {
                      const active = selectedModuleIds.includes(mod.id);
                      return (
                        <button
                          key={mod.id}
                          type="button"
                          onClick={() => toggleModule(mod.id)}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                            active
                              ? 'border-[#00752E] bg-[#EAF6EE] text-[#005C24]'
                              : 'border-[#E5E5EA] bg-white text-[#8E8E93]'
                          }`}
                        >
                          {active && <Check className="h-3 w-3" />}
                          <span className="font-mono">{mod.code}</span>
                          <span>{mod.nom}</span>
                        </button>
                      );
                    })}
                </div>
              </div>

              {/* Step 2: Section & PDF Roster Import */}
              <div className="space-y-2.5 rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold text-[#1D1D1F]">
                      {labels.generateStep2Title}
                    </span>
                    <p className="text-[11px] text-[#8E8E93]">{labels.generateOrUploadPdfHint}</p>
                  </div>

                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#00752E]/30 bg-white px-3 py-1.5 text-[11px] font-semibold text-[#00752E] transition hover:bg-[#EAF6EE]">
                    {pdfUploading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <FileUp className="h-3.5 w-3.5" />
                    )}
                    <span>{pdfFileName || labels.pdfSectionOption}</span>
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      className="hidden"
                      disabled={pdfUploading || !currentSem}
                      onChange={(e) => {
                        const f = e.target.files?.[0] ?? null;
                        void handleUploadAndImportPdf(f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>

                {pdfPreview && (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#00752E]/25 bg-[#EAF6EE]/60 px-3 py-2 text-[11px] text-[#005C24]">
                    <FileText className="h-3.5 w-3.5 shrink-0" />
                    <span className="font-semibold">
                      {pdfPreview.metadata.offre_de_formation ?? 'PDF'}:{' '}
                      {pdfPreview.students.length} {labels.pdfStudentsCountLabel}
                    </span>
                    {pdfPreview.sections.map((sec) =>
                      sec.groups.map((g) => (
                        <span
                          key={`${sec.code}-${g.code}`}
                          className="rounded-full bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-[#00752E]"
                        >
                          {g.code} ({g.studentCount})
                        </span>
                      ))
                    )}
                  </div>
                )}

                <select
                  value={effectiveSectionId}
                  onChange={(e) => setSelectedSectionId(e.target.value)}
                  className="w-full rounded-xl border border-[#E5E5EA] bg-white px-3 py-2 text-xs font-semibold text-[#1D1D1F]"
                >
                  {meta.sections.map((sec) => {
                    const count = meta.groupes.filter((g) => g.section_id === sec.id).length;
                    const linked = (currentSem?.section_ids ?? []).includes(sec.id);
                    return (
                      <option key={sec.id} value={sec.id}>
                        {linked ? '★ ' : ''}
                        {sec.code} — {sec.nom} ({count} groupes)
                      </option>
                    );
                  })}
                </select>

                {sectionGroups.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Layers className="h-3.5 w-3.5 text-[#8E8E93]" />
                    {sectionGroups.map((g) => (
                      <span
                        key={g.id}
                        className="rounded-full border border-[#E5E5EA] bg-white px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#1D1D1F]"
                      >
                        {g.code} · {g.effectif_max}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Step 3: Options */}
              <div className="space-y-2.5 rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-4">
                <span className="text-xs font-bold text-[#1D1D1F]">
                  {labels.generateStep3Title}
                </span>

                <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[#1D1D1F]">
                  <input
                    type="checkbox"
                    checked={prioritizeWishes}
                    onChange={(e) => setPrioritizeWishes(e.target.checked)}
                    className="h-4 w-4 rounded border-[#D1D1D6] accent-[#00752E]"
                  />
                  <span>{labels.generatePrioritizeWishesLabel}</span>
                </label>

                <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[#1D1D1F]">
                  <input
                    type="checkbox"
                    checked={allowEvening}
                    onChange={(e) => setAllowEvening(e.target.checked)}
                    className="h-4 w-4 rounded border-[#D1D1D6] accent-[#00752E]"
                  />
                  <span>{labels.generateAllowEveningLabel}</span>
                </label>

                {existingPublishedForPair && (
                  <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#D97706]/30 bg-[#FFFBEB] px-3 py-2 text-xs text-[#92400E]">
                    <input
                      type="checkbox"
                      checked={createRevision}
                      onChange={(e) => setCreateRevision(e.target.checked)}
                      className="h-4 w-4 rounded border-[#D1D1D6] accent-[#00752E]"
                    />
                    <span>
                      {labels.generateCreateRevisionLabel} ({existingPublishedForPair.code})
                    </span>
                  </label>
                )}
              </div>
            </>
          ) : (
            /* Generation Results Summary */
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#00752E]/25 bg-[#EAF6EE] p-4">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-5 w-5 text-[#00752E]" />
                  <div>
                    <p className="text-sm font-bold text-[#005C24]">
                      {labels.generateSuccessTitle}
                    </p>
                    <p className="font-mono text-[11px] font-semibold text-[#00752E]">
                      {result.edt.code} · {result.edt.statut}
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-white px-3 py-1 text-[11px] font-bold text-[#00752E] shadow-xs">
                  {labels.generateConflictsZeroBadge}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-3 text-center">
                  <div className="font-mono text-2xl font-bold text-[#1D1D1F]">
                    {result.stats.totalPlaced}
                    <span className="text-sm font-normal text-[#8E8E93]">
                      /{result.stats.totalRequested}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] font-medium text-[#6E6E73]">
                    {labels.generatePlacedStat}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-3 text-center">
                  <div className="font-mono text-2xl font-bold text-[#00752E]">
                    {result.stats.wishesMatchedCount}
                  </div>
                  <div className="mt-0.5 text-[11px] font-medium text-[#6E6E73]">
                    {labels.generateWishesStat}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-3 text-center">
                  <div className="font-mono text-2xl font-bold text-[#0369A1]">
                    {result.stats.rank1Matches}
                  </div>
                  <div className="mt-0.5 text-[11px] font-medium text-[#6E6E73]">
                    {labels.generateRank1Stat}
                  </div>
                </div>
              </div>

              <p className="rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] px-3.5 py-2.5 text-xs text-[#424245]">
                {labels.generateDraftNote}
              </p>

              {result.unplaced.length > 0 && (
                <div className="space-y-1.5 rounded-2xl border border-[#D97706]/30 bg-[#FFFBEB] p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#92400E]">
                    <AlertTriangle className="h-4 w-4" />
                    <span>
                      {labels.generateUnplacedWarn} ({result.unplaced.length})
                    </span>
                  </div>
                  <ul className="space-y-1 text-[11px] text-[#78350F]">
                    {result.unplaced.slice(0, 6).map((u, idx) => (
                      <li key={`${u.module_id}-${u.type}-${u.groupe_id ?? 'sec'}-${idx}`}>
                        <span className="font-mono font-bold">
                          {u.module_code} ({u.type}
                          {u.groupe_code ? ` · ${u.groupe_code}` : ''})
                        </span>
                        : {u.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {result.teacherSummaries.length > 0 && (
                <div className="space-y-2 rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#1D1D1F]">
                    <Users className="h-3.5 w-3.5 text-[#00752E]" />
                    <span>{labels.generateTeacherBreakdown}</span>
                  </div>
                  <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                    {result.teacherSummaries.map((t) => (
                      <div
                        key={t.enseignant_id}
                        className="flex items-center justify-between rounded-xl border border-[#E5E5EA] bg-white px-3 py-1.5 text-[11px]"
                      >
                        <div>
                          <span className="font-semibold text-[#1D1D1F]">{t.nom_complet}</span>{' '}
                          <span className="rounded bg-[#F5F5F7] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#6E6E73]">
                            {t.grade}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 font-mono text-[11px]">
                          <span className="font-semibold text-[#1D1D1F]">
                            {t.weeklyHours}h / {t.referenceHours}h
                          </span>
                          {t.wishesHonored > 0 && (
                            <span className="rounded-full bg-[#EAF6EE] px-2 py-0.5 text-[10px] font-bold text-[#00752E]">
                              ★ {t.wishesHonored}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-[#E5E5EA] bg-[#FBFBFD] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-[#F5F5F7] px-4 py-1.5 text-xs font-semibold text-[#6E6E73] hover:bg-[#EAEAEF]"
          >
            {labels.close}
          </button>

          {!result ? (
            <button
              type="button"
              disabled={
                generating ||
                pdfUploading ||
                !currentSem ||
                !currentSection ||
                selectedModuleIds.length === 0
              }
              onClick={() => void handleGenerate()}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#00752E] px-5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#005C24] disabled:opacity-50"
            >
              {generating ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>{labels.generatingLabel}</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{labels.generateStartBtn}</span>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onGeneratedOpened(result.edt.id, `${labels.generateSuccessTitle} (${result.edt.code})`);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#00752E] px-5 py-1.5 text-xs font-semibold text-white hover:bg-[#005C24]"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{labels.generateOpenDraftBtn}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
