'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, Check, Loader2, X } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import type { M1Labels } from './labels';
import type {
  EdtItem,
  EdtMetaResponse,
  GenerateTimetableResponse,
  GeneratorPreviewResponse,
  ImportedPdfRosterResponse,
  ParsedRosterResponse,
  TeacherAssignmentOutcome,
  WishMatchKind,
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

/* -------------------------------------------------------------------------- */
/* Apple-style Solid / Filled Icons (SF Symbols style, zero outline clutter)  */
/* -------------------------------------------------------------------------- */

function SolidSparklesIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18.259 8.715 18 9.75l-.259-1.035a3.375 3.375 0 0 0-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 0 0 2.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 0 0 2.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 0 0-2.456 2.456ZM16.894 20.567 16.5 21.75l-.394-1.183a2.25 2.25 0 0 0-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 0 0 1.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 0 0 1.423 1.423l1.183.394-1.183.394a2.25 2.25 0 0 0-1.423 1.423Z" />
    </svg>
  );
}

function SolidBookIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M11.25 4.533A9.707 9.707 0 0 0 6 3a9.735 9.735 0 0 0-3.25.555.75.75 0 0 0-.5.707v14.25a.75.75 0 0 0 1 .707A8.237 8.237 0 0 1 6 18.75c1.995 0 3.823.707 5.25 1.886V4.533ZM12.75 20.636A8.214 8.214 0 0 1 18 18.75c.966 0 1.89.166 2.75.47a.75.75 0 0 0 1-.708V4.262a.75.75 0 0 0-.5-.707A9.735 9.735 0 0 0 18 3a9.707 9.707 0 0 0-5.25 1.533v16.103Z" />
    </svg>
  );
}

function SolidTeacherCapIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M11.7 2.805a.75.75 0 0 1 .6 0A60.65 60.65 0 0 1 22.83 8.72a.75.75 0 0 1-.231 1.337 49.948 49.948 0 0 0-9.902 3.912l-.003.002-.34.18a.75.75 0 0 1-.707 0A50.88 50.88 0 0 0 7.5 12.173v-.224c0-.131.067-.248.172-.311a54.615 54.615 0 0 1 4.653-2.52.75.75 0 0 0-.65-1.352 56.123 56.123 0 0 0-4.78 2.589 1.858 1.858 0 0 0-.859 1.228 49.803 49.803 0 0 0-4.634-1.527.75.75 0 0 1-.231-1.337A60.653 60.653 0 0 1 11.7 2.805Z" />
      <path d="M13.06 15.473a48.45 48.45 0 0 1 7.666-3.282c.134 1.414.22 2.843.255 4.284a.75.75 0 0 1-.46.711 47.87 47.87 0 0 0-8.105 4.342.75.75 0 0 1-.832 0 47.87 47.87 0 0 0-8.104-4.342.75.75 0 0 1-.461-.71c.035-1.442.121-2.87.255-4.286.921.304 1.83.634 2.726.99v1.27a1.5 1.5 0 0 0-.14 2.508c-.09.38-.222.753-.397 1.11.452.213.901.434 1.346.66a6.727 6.727 0 0 0 .551-1.607 1.5 1.5 0 0 0 .14-2.67v-.645a48.549 48.549 0 0 1 3.44 1.667 2.25 2.25 0 0 0 2.12 0Z" />
      <path d="M4.462 19.462c.42-.419.753-.89 1-1.395.453.214.902.435 1.347.662a6.742 6.742 0 0 1-1.286 1.794.75.75 0 0 1-1.06-1.06Z" />
    </svg>
  );
}

function SolidTeacherCheckIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M5.25 6.375a4.125 4.125 0 1 1 8.25 0 4.125 4.125 0 0 1-8.25 0ZM2.25 19.125a7.125 7.125 0 0 1 14.25 0v.003l-.001.119a.75.75 0 0 1-.363.63 13.067 13.067 0 0 1-6.761 1.873c-2.472 0-4.786-.684-6.76-1.873a.75.75 0 0 1-.364-.63l-.001-.122ZM18.75 7.5a.75.75 0 0 0-1.5 0v2.25H15a.75.75 0 0 0 0 1.5h2.25v2.25a.75.75 0 0 0 1.5 0v-2.25H21a.75.75 0 0 0 0-1.5h-2.25V7.5Z" />
    </svg>
  );
}

function SolidUsersIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M4.5 6.375a4.125 4.125 0 1 1 8.25 0 4.125 4.125 0 0 1-8.25 0ZM14.25 8.625a3.375 3.375 0 1 1 6.75 0 3.375 3.375 0 0 1-6.75 0ZM1.5 19.125a7.125 7.125 0 0 1 14.25 0v.003l-.001.119a.75.75 0 0 1-.363.63 13.067 13.067 0 0 1-6.761 1.873c-2.472 0-4.786-.684-6.76-1.873a.75.75 0 0 1-.364-.63l-.001-.122ZM17.25 19.128l-.001.144a2.25 2.25 0 0 1-.233.96 10.088 10.088 0 0 0 5.06-1.01.75.75 0 0 0 .42-.643 4.875 4.875 0 0 0-6.957-4.611 8.586 8.586 0 0 1 1.71 5.157v.003Z" />
    </svg>
  );
}

function SolidLayersIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M11.644 1.59a.75.75 0 0 1 .712 0l9.75 5.25a.75.75 0 0 1 0 1.32l-9.75 5.25a.75.75 0 0 1-.712 0l-9.75-5.25a.75.75 0 0 1 0-1.32l9.75-5.25Z" />
      <path d="m3.265 10.602 7.668 4.129a2.25 2.25 0 0 0 2.134 0l7.668-4.13 1.37.739a.75.75 0 0 1 0 1.32l-9.75 5.25a.75.75 0 0 1-.71 0l-9.75-5.25a.75.75 0 0 1 0-1.32l1.37-.738Z" />
      <path d="m10.933 19.231-7.668-4.13-1.37.739a.75.75 0 0 0 0 1.32l9.75 5.25c.221.12.489.12.71 0l9.75-5.25a.75.75 0 0 0 0-1.32l-1.37-.738-7.668 4.13a2.25 2.25 0 0 1-2.134-.001Z" />
    </svg>
  );
}

function SolidDocumentArrowUpIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path
        fillRule="evenodd"
        d="M5.625 1.5H9a3.75 3.75 0 0 1 3.75 3.75v1.875c0 1.036.84 1.875 1.875 1.875H16.5a3.75 3.75 0 0 1 3.75 3.75v7.875c0 1.035-.84 1.875-1.875 1.875H5.625a1.875 1.875 0 0 1-1.875-1.875V3.375c0-1.036.84-1.875 1.875-1.875Zm6.905 9.97a.75.75 0 0 0-1.06 0l-3 3a.75.75 0 1 0 1.06 1.06l1.72-1.72V18a.75.75 0 0 0 1.5 0v-4.19l1.72 1.72a.75.75 0 1 0 1.06-1.06l-3-3Z"
        clipRule="evenodd"
      />
      <path d="M14.25 5.25a5.23 5.23 0 0 0-1.279-3.434 9.768 9.768 0 0 1 6.963 6.963A5.23 5.23 0 0 0 16.5 7.5h-1.875a.375.375 0 0 1-.375-.375V5.25Z" />
    </svg>
  );
}

function SolidCalendarIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12.75 12.75a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0ZM7.5 15.75a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5ZM8.25 17.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0ZM9.75 15.75a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5ZM10.5 17.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0ZM12 15.75a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5ZM12.75 17.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0ZM14.25 15.75a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5ZM15 17.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0ZM16.5 15.75a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5ZM15 12.75a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0ZM16.5 13.5a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Z" />
      <path
        fillRule="evenodd"
        d="M6.75 2.25A.75.75 0 0 1 7.5 3v1.5h9V3A.75.75 0 0 1 18 3v1.5h.75a3 3 0 0 1 3 3v11.25a3 3 0 0 1-3 3H5.25a3 3 0 0 1-3-3V7.5a3 3 0 0 1 3-3H6V3a.75.75 0 0 1 .75-.75Zm13.5 9a1.5 1.5 0 0 0-1.5-1.5H5.25a1.5 1.5 0 0 0-1.5 1.5v7.5a1.5 1.5 0 0 0 1.5 1.5h13.5a1.5 1.5 0 0 0 1.5-1.5v-7.5Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function SolidCheckCircleIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path
        fillRule="evenodd"
        d="M2.25 12c0-5.385 4.365-9.75 9.75-9.75s9.75 4.365 9.75 9.75-4.365 9.75-9.75 9.75S2.25 17.385 2.25 12Zm13.36-1.814a.75.75 0 1 0-1.22-.872l-3.236 4.53L9.53 12.22a.75.75 0 0 0-1.06 1.06l2.25 2.25a.75.75 0 0 0 1.14-.094l3.75-5.25Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function SolidMoonIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path
        fillRule="evenodd"
        d="M9.528 1.718a.75.75 0 0 1 .162.819A8.97 8.97 0 0 0 9 6a9 9 0 0 0 9 9 8.97 8.97 0 0 0 3.463-.69.75.75 0 0 1 .981.98 10.503 10.503 0 0 1-9.694 6.46c-5.799 0-10.5-4.7-10.5-10.5 0-4.368 2.667-8.112 6.46-9.694a.75.75 0 0 1 .818.162Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function SolidClockIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path
        fillRule="evenodd"
        d="M12 2.25c-5.385 0-9.75 4.365-9.75 9.75s4.365 9.75 9.75 9.75 9.75-4.365 9.75-9.75S17.385 2.25 12 2.25ZM12.75 6a.75.75 0 0 0-1.5 0v6c0 .414.336.75.75.75h4.5a.75.75 0 0 0 0-1.5h-3.75V6Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function SolidThumbUpIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M7.493 18.5c-.425 0-.82-.236-.975-.632A7.48 7.48 0 0 1 6 15.125c0-1.75.599-3.358 1.602-4.634.151-.192.373-.309.6-.397.473-.183.89-.514 1.212-.924a9.042 9.042 0 0 1 2.861-2.4c.723-.384 1.35-.956 1.653-1.715a4.498 4.498 0 0 0 .322-1.672V2.75A.75.75 0 0 1 15 2a2.25 2.25 0 0 1 2.25 2.25c0 1.152-.26 2.243-.723 3.218-.266.558.107 1.282.725 1.282h3.126c1.026 0 1.945.694 2.054 1.715.045.422.068.85.068 1.285a11.95 11.95 0 0 1-2.649 7.521c-.388.482-.987.729-1.605.729H14.23c-.483 0-.964-.078-1.423-.23l-3.114-1.04a4.501 4.501 0 0 0-1.423-.23h-.777ZM2.331 10.727a11.969 11.969 0 0 0-.831 4.398 12 12 0 0 0 .52 3.507C2.28 19.482 3.105 20 3.994 20H4.9c.445 0 .72-.498.523-.898a8.963 8.963 0 0 1-.924-3.977c0-1.708.476-3.305 1.302-4.666.245-.403-.028-.959-.5-.959H4.25c-.832 0-1.612.453-1.918 1.227Z" />
    </svg>
  );
}

/* -------------------------------------------------------------------------- */

function outcomeDotColor(outcome: TeacherAssignmentOutcome): string {
  switch (outcome) {
    case 'WISH_HONORED':
      return 'bg-[#00752E]';
    case 'PARTIAL_WISH':
      return 'bg-[#0369A1]';
    case 'SCARCE_FALLBACK':
    case 'NO_WISH_ASSIGNED':
      return 'bg-[#D97706]';
    case 'IDLE_CONTENTION':
      return 'bg-[#7C3AED]';
    case 'IDLE_NO_WISH':
      return 'bg-[#C7C7CC]';
  }
}

function matchPillClass(kind: WishMatchKind): string {
  switch (kind) {
    case 'RANK_1':
      return 'bg-[#EAF6EE] text-[#00752E]';
    case 'RANK_2_PLUS':
      return 'bg-[#E0F2FE] text-[#0369A1]';
    case 'SAME_MODULE_OTHER_TYPE':
      return 'bg-[#EEF2FF] text-[#3730A3]';
    case 'FALLBACK_SCARCE':
    case 'NO_WISH':
      return 'bg-[#FEF3C7] text-[#92400E]';
  }
}

function AppleSwitch({
  checked,
  onChange,
  label,
  icon,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  icon: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between px-3.5 py-2.5 text-start transition hover:bg-black/[0.02]"
    >
      <span className="flex items-center gap-2.5 text-xs font-medium text-[#1D1D1F]">
        <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#EAF6EE] text-[#00752E]">
          {icon}
        </span>
        <span>{label}</span>
      </span>
      <span
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200 ${
          checked ? 'bg-[#00752E]' : 'bg-[#D1D1D6]'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform duration-200 ${
            checked ? 'translate-x-4 rtl:-translate-x-4' : 'translate-x-0.5 rtl:-translate-x-0.5'
          }`}
        />
      </span>
    </button>
  );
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

  // Subtle inline expanders (hidden by default)
  const [activeDrawer, setActiveDrawer] = useState<'none' | 'modules' | 'wishes'>('none');
  const [previewData, setPreviewData] = useState<GeneratorPreviewResponse | null>(null);

  // Drag & drop PDF state
  const [isDraggingPdf, setIsDraggingPdf] = useState(false);
  const [pdfUploading, setPdfUploading] = useState(false);
  const [pdfPreview, setPdfPreview] = useState<ParsedRosterResponse | null>(null);

  // Generation & results swipe state
  const [generating, setGenerating] = useState(false);
  const [result, setResult] = useState<GenerateTimetableResponse | null>(null);
  const [resultTab, setResultTab] = useState<'teachers' | 'modules'>('teachers');
  const [expandedTeacherId, setExpandedTeacherId] = useState<string | null>(null);

  // Gesture state: vertical drag-to-dismiss handle + horizontal swipe on results
  const [sheetOffsetY, setSheetOffsetY] = useState(0);
  const dragStartYRef = useRef<number | null>(null);
  const swipeStartXRef = useRef<number | null>(null);

  const currentSem = useMemo(
    () => semestres.find((s) => s.id === selectedSemId) ?? initialSem,
    [semestres, selectedSemId, initialSem]
  );

  const selectedModuleIds = useMemo(() => {
    if (!currentSem) return [];
    return moduleOverrides[currentSem.id] ?? currentSem.module_ids ?? [];
  }, [currentSem, moduleOverrides]);

  useEffect(() => {
    if (!currentSem) return;
    let cancelled = false;
    const modParam =
      selectedModuleIds.length > 0
        ? `&module_ids=${encodeURIComponent(selectedModuleIds.join(','))}`
        : '';
    apiRequest<GeneratorPreviewResponse>(
      `/edt/generator-preview?semestre_id=${encodeURIComponent(currentSem.id)}${modParam}`
    )
      .then((res) => {
        if (!cancelled) setPreviewData(res);
      })
      .catch(() => {
        // Non-blocking
      });
    return () => {
      cancelled = true;
    };
  }, [currentSem, selectedModuleIds]);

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
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') return;
    setPdfUploading(true);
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
      setResultTab('teachers');
      onRefreshData();
    } catch (err) {
      onError(err);
    } finally {
      setGenerating(false);
    }
  };

  // Drag-down handle gesture to dismiss sheet
  const onHandlePointerDown = (e: React.PointerEvent) => {
    dragStartYRef.current = e.clientY;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onHandlePointerMove = (e: React.PointerEvent) => {
    if (dragStartYRef.current === null) return;
    const dy = Math.max(0, e.clientY - dragStartYRef.current);
    setSheetOffsetY(dy);
  };
  const onHandlePointerUp = () => {
    if (dragStartYRef.current === null) return;
    dragStartYRef.current = null;
    if (sheetOffsetY > 85) {
      onClose();
    } else {
      setSheetOffsetY(0);
    }
  };

  // Horizontal swipe gesture inside results list
  const onResultsPointerDown = (e: React.PointerEvent) => {
    swipeStartXRef.current = e.clientX;
  };
  const onResultsPointerUp = (e: React.PointerEvent) => {
    if (swipeStartXRef.current === null) return;
    const dx = e.clientX - swipeStartXRef.current;
    swipeStartXRef.current = null;
    if (Math.abs(dx) > 55) {
      setResultTab((prev) => (prev === 'teachers' ? 'modules' : 'teachers'));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/25 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{ transform: sheetOffsetY > 0 ? `translateY(${sheetOffsetY}px)` : undefined }}
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-[#E5E5EA] bg-white shadow-2xl transition-transform duration-150 sm:rounded-3xl"
      >
        {/* Apple Sheet Drag Handle */}
        <div
          onPointerDown={onHandlePointerDown}
          onPointerMove={onHandlePointerMove}
          onPointerUp={onHandlePointerUp}
          className="flex cursor-grab items-center justify-center pt-2.5 pb-1 active:cursor-grabbing"
        >
          <span className="h-1 w-10 rounded-full bg-[#D1D1D6]" />
        </div>

        {/* Minimal Header */}
        <div className="flex items-center justify-between px-5 pt-1 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-2xl bg-[#00752E] text-white shadow-xs">
              <SolidSparklesIcon className="h-4 w-4" />
            </span>
            <h3 className="text-base font-bold tracking-tight text-[#1D1D1F]">
              {labels.generateTimetableBtn}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F5F5F7] text-[#6E6E73] transition hover:bg-[#EAEAEF]"
            aria-label={labels.close}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 pb-5">
          {!result ? (
            <>
              {/* 1. Semester Pills + Quick Filled Icon Badges (Modules / Teacher Wishes) */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {semestres.map((s) => {
                      const active = currentSem?.id === s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => handleSelectSemester(s.id)}
                          className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                            active
                              ? 'bg-[#1D1D1F] text-white shadow-2xs'
                              : 'bg-[#F5F5F7] text-[#6E6E73] hover:bg-[#EAEAEF]'
                          }`}
                        >
                          {s.code}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setActiveDrawer((d) => (d === 'modules' ? 'none' : 'modules'))
                      }
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                        activeDrawer === 'modules'
                          ? 'bg-[#00752E] text-white'
                          : 'bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#EAEAEF]'
                      }`}
                    >
                      <SolidBookIcon className="h-3.5 w-3.5" />
                      <span className="font-mono">{selectedModuleIds.length}</span>
                    </button>

                    {previewData && (
                      <button
                        type="button"
                        onClick={() =>
                          setActiveDrawer((d) => (d === 'wishes' ? 'none' : 'wishes'))
                        }
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                          activeDrawer === 'wishes'
                            ? 'bg-[#00752E] text-white'
                            : 'bg-[#EAF6EE] text-[#00752E] hover:bg-[#D7EEDF]'
                        }`}
                      >
                        <SolidTeacherCapIcon className="h-3.5 w-3.5" />
                        <span className="font-mono">
                          {previewData.summary.submittedWishCount}/
                          {previewData.summary.totalDeptTeachers}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Expandable Modules Selector */}
                {activeDrawer === 'modules' && (
                  <div className="flex flex-wrap gap-1.5 rounded-2xl bg-[#F5F5F7] p-2.5">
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
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold transition ${
                              active
                                ? 'bg-[#00752E] text-white'
                                : 'bg-white text-[#8E8E93]'
                            }`}
                          >
                            {active && <Check className="h-2.5 w-2.5" />}
                            <span>{mod.code}</span>
                          </button>
                        );
                      })}
                  </div>
                )}

                {/* Expandable Compact Teacher Wishes Glance */}
                {activeDrawer === 'wishes' && previewData && (
                  <div className="max-h-40 space-y-1 overflow-y-auto rounded-2xl bg-[#F5F5F7] p-2.5">
                    {previewData.teachers.map((t) => (
                      <div
                        key={t.enseignant_id}
                        className="flex items-center justify-between gap-2 rounded-xl bg-white px-2.5 py-1.5 text-[11px]"
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          <SolidTeacherCapIcon className="h-3 w-3 shrink-0 text-[#8E8E93]" />
                          <span className="truncate font-semibold text-[#1D1D1F]">
                            {t.nom_complet}
                          </span>
                        </span>
                        <div className="flex shrink-0 items-center gap-1">
                          {t.submittedWish ? (
                            t.wishes.slice(0, 2).map((w) => (
                              <span
                                key={`${t.enseignant_id}-${w.rang}-${w.module_id}-${w.type}`}
                                className="rounded-full bg-[#EAF6EE] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#00752E]"
                              >
                                #{w.rang} {w.module_code}
                              </span>
                            ))
                          ) : (
                            <span
                              className="h-2 w-2 rounded-full bg-[#D97706]"
                              title={labels.generateNoWishSubmittedLabel}
                            />
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 2. Section Tap Pills + Drag-and-Drop PDF Zone */}
              <div className="space-y-2">
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {meta.sections.map((sec) => {
                    const active = effectiveSectionId === sec.id;
                    const count = meta.groupes.filter((g) => g.section_id === sec.id).length;
                    const linked = (currentSem?.section_ids ?? []).includes(sec.id);
                    return (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => setSelectedSectionId(sec.id)}
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-2xl border px-3 py-2 text-xs font-semibold transition ${
                          active
                            ? 'border-[#00752E] bg-[#EAF6EE] text-[#005C24]'
                            : 'border-[#E5E5EA] bg-[#FBFBFD] text-[#424245] hover:bg-[#F5F5F7]'
                        }`}
                      >
                        <SolidLayersIcon className="h-3.5 w-3.5" />
                        <span>{sec.code}</span>
                        <span className="rounded-full bg-white/80 px-1.5 py-0.2 font-mono text-[10px] text-[#6E6E73]">
                          {count}
                        </span>
                        {linked && <SolidCheckCircleIcon className="h-3 w-3 text-[#00752E]" />}
                      </button>
                    );
                  })}
                </div>

                {/* Drag & Drop PDF Zone */}
                <label
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingPdf(true);
                  }}
                  onDragLeave={() => setIsDraggingPdf(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingPdf(false);
                    const f = e.dataTransfer.files?.[0] ?? null;
                    void handleUploadAndImportPdf(f);
                  }}
                  className={`flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed px-4 py-3 text-xs font-semibold transition-all duration-150 ${
                    isDraggingPdf
                      ? 'scale-[1.01] border-[#00752E] bg-[#EAF6EE] text-[#005C24]'
                      : 'border-[#D1D1D6] bg-[#FBFBFD] text-[#6E6E73] hover:border-[#00752E]/50 hover:bg-[#F5F5F7]'
                  }`}
                >
                  {pdfUploading ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[#00752E]" />
                  ) : (
                    <SolidDocumentArrowUpIcon className="h-4 w-4 text-[#00752E]" />
                  )}
                  <span>
                    {pdfPreview
                      ? `${pdfPreview.sections[0]?.code ?? 'PDF'} · ${pdfPreview.students.length}`
                      : labels.generateDropPdfShort}
                  </span>
                  {pdfPreview && <SolidUsersIcon className="h-3.5 w-3.5 text-[#00752E]" />}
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

                {sectionGroups.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {sectionGroups.map((g) => (
                      <span
                        key={g.id}
                        className="rounded-full bg-[#F5F5F7] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#424245]"
                      >
                        {g.code} · {g.effectif_max}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* 3. Apple iOS Toggle Group */}
              <div className="divide-y divide-[#E5E5EA] overflow-hidden rounded-2xl bg-[#F5F5F7]">
                <AppleSwitch
                  checked={prioritizeWishes}
                  onChange={setPrioritizeWishes}
                  label={labels.generateWishesToggleShort}
                  icon={<SolidTeacherCheckIcon className="h-3.5 w-3.5" />}
                />
                <AppleSwitch
                  checked={allowEvening}
                  onChange={setAllowEvening}
                  label={labels.generateEveningToggleShort}
                  icon={<SolidMoonIcon className="h-3.5 w-3.5" />}
                />
                {existingPublishedForPair && (
                  <AppleSwitch
                    checked={createRevision}
                    onChange={setCreateRevision}
                    label={labels.generateRevisionToggleShort}
                    icon={<SolidClockIcon className="h-3.5 w-3.5" />}
                  />
                )}
              </div>
            </>
          ) : (
            /* Minimal Apple Results Sheet */
            <div className="space-y-3.5">
              <div className="flex items-center justify-between rounded-2xl bg-[#EAF6EE] px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <SolidCheckCircleIcon className="h-4.5 w-4.5 text-[#00752E]" />
                  <span className="font-mono text-xs font-bold text-[#005C24]">
                    {result.edt.code}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#00752E]">
                  <SolidCheckCircleIcon className="h-3 w-3" />
                  <span>{result.stats.conflictsCount}</span>
                </span>
              </div>

              {/* 3 Crisp Stat Tiles with Filled Icons */}
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-2xl bg-[#F5F5F7] p-3 text-center">
                  <div className="flex items-center justify-center gap-1.5 font-mono text-xl font-bold text-[#1D1D1F]">
                    <SolidCalendarIcon className="h-4 w-4 text-[#00752E]" />
                    <span>
                      {result.stats.totalPlaced}/{result.stats.totalRequested}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[10px] font-medium text-[#6E6E73]">
                    {labels.generatePlacedStat}
                  </div>
                </div>

                <div className="rounded-2xl bg-[#F5F5F7] p-3 text-center">
                  <div className="flex items-center justify-center gap-1.5 font-mono text-xl font-bold text-[#00752E]">
                    <SolidThumbUpIcon className="h-4 w-4" />
                    <span>{result.stats.wishesMatchedCount}</span>
                  </div>
                  <div className="mt-0.5 text-[10px] font-medium text-[#6E6E73]">
                    {labels.generateWishesStat}
                  </div>
                </div>

                <div className="rounded-2xl bg-[#F5F5F7] p-3 text-center">
                  <div className="flex items-center justify-center gap-1.5 font-mono text-xl font-bold text-[#0369A1]">
                    <SolidTeacherCapIcon className="h-4 w-4" />
                    <span>
                      {result.stats.wishingTeachersSatisfiedCount}/
                      {result.stats.wishingTeachersCount}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[10px] font-medium text-[#6E6E73]">
                    {labels.generateSatisfiedTeachersStat}
                  </div>
                </div>
              </div>

              {result.unplaced.length > 0 && (
                <div className="flex items-center gap-2 rounded-2xl bg-[#FEF3C7] px-3 py-2 text-[11px] font-semibold text-[#92400E]">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    {result.unplaced.map((u) => `${u.module_code}(${u.type})`).join(', ')}
                  </span>
                </div>
              )}

              {/* Apple Segmented Control + Swipe Area */}
              <div className="grid grid-cols-2 rounded-xl bg-[#F5F5F7] p-1">
                <button
                  type="button"
                  onClick={() => setResultTab('teachers')}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
                    resultTab === 'teachers'
                      ? 'bg-white text-[#1D1D1F] shadow-2xs'
                      : 'text-[#6E6E73]'
                  }`}
                >
                  <SolidUsersIcon className="h-3.5 w-3.5" />
                  <span>{labels.generateTeacherBreakdown}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setResultTab('modules')}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
                    resultTab === 'modules'
                      ? 'bg-white text-[#1D1D1F] shadow-2xs'
                      : 'text-[#6E6E73]'
                  }`}
                >
                  <SolidBookIcon className="h-3.5 w-3.5" />
                  <span>{labels.generateModuleCoverageTab}</span>
                </button>
              </div>

              <div
                onPointerDown={onResultsPointerDown}
                onPointerUp={onResultsPointerUp}
                className="max-h-52 space-y-1.5 overflow-y-auto pr-1"
              >
                {resultTab === 'teachers'
                  ? result.teacherSummaries.map((t) => {
                      const expanded = expandedTeacherId === t.enseignant_id;
                      return (
                        <button
                          key={t.enseignant_id}
                          type="button"
                          onClick={() =>
                            setExpandedTeacherId(expanded ? null : t.enseignant_id)
                          }
                          className="w-full rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] px-3 py-2 text-start transition hover:bg-[#F5F5F7]"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="flex min-w-0 items-center gap-2">
                              <span
                                className={`h-2 w-2 shrink-0 rounded-full ${outcomeDotColor(
                                  t.outcome
                                )}`}
                              />
                              <span className="truncate font-semibold text-[#1D1D1F]">
                                {t.nom_complet}
                              </span>
                            </span>
                            <span className="shrink-0 font-mono text-[11px] font-semibold text-[#424245]">
                              {t.weeklyHours}h/{t.referenceHours}h
                            </span>
                          </div>
                          {expanded && (
                            <div className="mt-1.5 flex flex-wrap gap-1.5 border-t border-[#E5E5EA] pt-1.5 text-[10px]">
                              <span className="rounded-full bg-white px-2 py-0.5 font-semibold text-[#6E6E73]">
                                {labels.generateOutcomeLabels[t.outcome] ?? t.outcome}
                              </span>
                              {t.assignedSummary.map((a) => (
                                <span
                                  key={a}
                                  className="rounded-full bg-[#EAF6EE] px-2 py-0.5 font-mono font-semibold text-[#00752E]"
                                >
                                  {a}
                                </span>
                              ))}
                              {t.submittedWish &&
                                t.submittedWishesSummary.slice(0, 2).map((w) => (
                                  <span
                                    key={w}
                                    className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 font-mono text-[#6E6E73]"
                                  >
                                    <SolidTeacherCapIcon className="h-2.5 w-2.5" />
                                    <span>{w}</span>
                                  </span>
                                ))}
                            </div>
                          )}
                        </button>
                      );
                    })
                  : result.moduleSummaries.map((m) => (
                      <div
                        key={m.module_id}
                        className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] px-3 py-2 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold text-[#00752E]">
                            {m.module_code}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#6E6E73]">
                            <span>
                              {m.placedSessions}/{m.requestedSessions} ·
                            </span>
                            <SolidTeacherCapIcon className="h-3 w-3 text-[#00752E]" />
                            <span>{m.rank1WishesCount}</span>
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {m.assignments.map((a) => (
                            <span
                              key={`${m.module_id}-${a.enseignant_id}-${a.type}`}
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${matchPillClass(
                                a.matchKind
                              )}`}
                            >
                              {a.type}
                              {a.count > 1 ? `×${a.count}` : ''} · {a.nom_complet}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
              </div>
            </div>
          )}
        </div>

        {/* Clean Primary Pill Action Footer */}
        <div className="border-t border-[#E5E5EA] bg-[#FBFBFD] px-5 py-3.5">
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
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#00752E] py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#005C24] active:scale-[0.99] disabled:opacity-45"
            >
              {generating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <SolidSparklesIcon className="h-4 w-4" />
              )}
              <span>{generating ? labels.generatingLabel : labels.generateStartBtn}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onGeneratedOpened(result.edt.id, `${labels.generateSuccessTitle} (${result.edt.code})`);
                onClose();
              }}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#00752E] py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#005C24] active:scale-[0.99]"
            >
              <span>{labels.generateOpenDraftBtn}</span>
              <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
