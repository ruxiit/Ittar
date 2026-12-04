'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlignLeft,
  BookOpen,
  Check,
  ClipboardList,
  FilePlus2,
  FileText,
  FlaskConical,
  GraduationCap,
  Loader2,
  ShieldAlert,
  Tag,
  UploadCloud,
  X,
} from 'lucide-react';
import type { Lang } from '@/i18n/dictionaries';
import { ApiError, apiRequest } from '@/lib/api';
import { M3_COPY, formatBytes } from './labels';
import { getModuleTheme } from './moduleThemes';
import { FileTypeGlyph } from './FilePreviewModal';
import type { ModuleClassroomEntry } from './types';

type PublishCategory = 'COURS' | 'TP' | 'TD' | 'EXAMEN';

interface PublishResourceModalProps {
  lang: Lang;
  modules: ModuleClassroomEntry[];
  initialModuleId?: string | null;
  onSuccess: () => Promise<void>;
  onClose: () => void;
}

const MODAL_TEXT: Record<
  Lang,
  {
    subtitle: string;
    dropzoneTitle: string;
    dropzoneAction: string;
    removeFile: string;
  }
> = {
  ar: {
    subtitle: 'ارفع ملف الدرس أو التمرين ليصل للطلبة المسجلين عبر رابط مؤمّن',
    dropzoneTitle: 'اسحب الملف وأفلته هنا أو اضغط للاختيار',
    dropzoneAction: 'اختيار ملف',
    removeFile: 'إزالة الملف',
  },
  fr: {
    subtitle: 'Téléversez un support pédagogique en bucket privé pour vos étudiants inscrits',
    dropzoneTitle: 'Glissez-déposez un fichier ici ou cliquez pour parcourir',
    dropzoneAction: 'Choisir un fichier',
    removeFile: 'Retirer le fichier',
  },
  en: {
    subtitle: 'Upload course material to private storage for your enrolled students',
    dropzoneTitle: 'Drag & drop a file here, or click to browse',
    dropzoneAction: 'Choose file',
    removeFile: 'Remove file',
  },
};

export function PublishResourceModal({
  lang,
  modules,
  initialModuleId,
  onSuccess,
  onClose,
}: PublishResourceModalProps) {
  const c = M3_COPY[lang];
  const mText = MODAL_TEXT[lang];
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const defaultModuleId =
    (initialModuleId && modules.some((m) => m.id === initialModuleId)
      ? initialModuleId
      : modules[0]?.id) ?? '';

  const [moduleId, setModuleId] = useState<string>(defaultModuleId);
  const [type, setType] = useState<PublishCategory>('COURS');
  const [titre, setTitre] = useState('');
  const [note, setNote] = useState('');
  const [desc, setDesc] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, submitting]);

  const effectiveModuleId = modules.some((m) => m.id === moduleId)
    ? moduleId
    : modules[0]?.id ?? '';

  const categoryCards: Array<{
    key: PublishCategory;
    label: string;
    icon: React.ReactNode;
    activeClass: string;
    iconBgClass: string;
  }> = [
    {
      key: 'COURS',
      label: c.filterCours,
      icon: <BookOpen className="h-4 w-4" />,
      activeClass: 'border-[#00752E] bg-[#EAF6EE] text-[#00752E]',
      iconBgClass: 'bg-[#EAF6EE] text-[#00752E]',
    },
    {
      key: 'TP',
      label: c.filterTp,
      icon: <FlaskConical className="h-4 w-4" />,
      activeClass: 'border-[#D97706] bg-[#FEF3C7] text-[#92400E]',
      iconBgClass: 'bg-[#FEF3C7] text-[#92400E]',
    },
    {
      key: 'TD',
      label: c.filterTd,
      icon: <ClipboardList className="h-4 w-4" />,
      activeClass: 'border-[#0284C7] bg-[#E0F2FE] text-[#0369A1]',
      iconBgClass: 'bg-[#E0F2FE] text-[#0369A1]',
    },
    {
      key: 'EXAMEN',
      label: c.filterExamen,
      icon: <GraduationCap className="h-4 w-4" />,
      activeClass: 'border-[#DC220B] bg-[#FDECEB] text-[#AC1300]',
      iconBgClass: 'bg-[#FDECEB] text-[#AC1300]',
    },
  ];

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!effectiveModuleId || !titre.trim()) return;
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const formData = new FormData();
      formData.append('module_id', effectiveModuleId);
      formData.append('titre', titre.trim());
      formData.append('type_ressource', type);
      if (desc.trim()) formData.append('description', desc.trim());
      if (note.trim()) formData.append('note_version', note.trim());
      if (file) formData.append('file', file);

      await apiRequest('/resources', {
        method: 'POST',
        body: formData,
      });

      await onSuccess();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : c.errorGeneric);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      onClick={() => {
        if (!submitting) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-3 backdrop-blur-md sm:p-5"
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={c.createTitle}
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 12 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-[#E5E5EA] bg-white shadow-2xl"
      >
        {/* Centered Apple Modal Header */}
        <header className="flex items-start justify-between gap-3 border-b border-[#E5E5EA] bg-white px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#EAF6EE] text-[#00752E]">
              <FilePlus2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="truncate text-sm font-bold text-[#1D1D1F] sm:text-base">
                {c.createTitle}
              </h3>
              <p className="mt-0.5 truncate text-[11px] text-[#6E6E73]">
                {mText.subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label={c.cancel}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#E5E5EA] bg-[#F5F5F7] text-[#6E6E73] transition-colors hover:bg-white hover:text-[#1D1D1F] cursor-pointer disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Scrollable Form Body */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {errorMsg && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-2xl border border-[#DC220B]/25 bg-[#FDECEB] p-3 text-xs font-medium text-[#AC1300]"
              >
                <ShieldAlert className="h-4 w-4 shrink-0 text-[#DC220B]" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Module Selector (Quick visual pills if <= 4 modules, else select) */}
            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[#1D1D1F]">
                <BookOpen className="h-3.5 w-3.5 text-[#00752E]" />
                <span>{c.moduleField}</span>
              </label>

              {modules.length <= 4 ? (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {modules.map((m) => {
                    const active = effectiveModuleId === m.id;
                    const theme = getModuleTheme(m.themeIndex);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setModuleId(m.id)}
                        className={`flex items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-start transition-all cursor-pointer ${
                          active
                            ? 'border-[#00752E] bg-[#EAF6EE]/60 shadow-2xs'
                            : 'border-[#E5E5EA] bg-[#FBFBFD] hover:bg-white'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            style={{ background: theme.gradient }}
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl font-mono text-[10px] font-bold text-white"
                          >
                            {m.code.slice(0, 4)}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate font-mono text-[11px] font-bold text-[#1D1D1F]">
                              {m.code}
                            </div>
                            <div className="truncate text-[11px] text-[#6E6E73]">
                              {m.name}
                            </div>
                          </div>
                        </div>
                        {active && (
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#00752E] text-white">
                            <Check className="h-3 w-3" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="relative">
                  <BookOpen className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E6E73]" />
                  <select
                    value={effectiveModuleId}
                    onChange={(e) => setModuleId(e.target.value)}
                    required
                    className="w-full rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] py-2.5 pe-3 ps-9 text-xs font-medium text-[#1D1D1F] focus:border-[#00752E] focus:bg-white focus:outline-none"
                  >
                    {modules.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.code} — {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Category Icon Cards (Cours / TP / TD / Examen) */}
            <div className="space-y-1.5">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[#1D1D1F]">
                <Tag className="h-3.5 w-3.5 text-[#00752E]" />
                <span>{c.typeField}</span>
              </span>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {categoryCards.map((cat) => {
                  const active = type === cat.key;
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => setType(cat.key)}
                      className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl border px-2 py-2.5 text-center transition-all cursor-pointer ${
                        active
                          ? `${cat.activeClass} font-bold shadow-2xs`
                          : 'border-[#E5E5EA] bg-[#FBFBFD] font-medium text-[#1D1D1F] hover:bg-white'
                      }`}
                    >
                      <span
                        className={`flex h-8 w-8 items-center justify-center rounded-xl ${
                          active ? 'bg-white/80' : cat.iconBgClass
                        }`}
                      >
                        {cat.icon}
                      </span>
                      <span className="text-[11px] leading-tight">{cat.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Title & Version Note with Leading Icons */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-[#1D1D1F]">
                  <FileText className="h-3.5 w-3.5 text-[#00752E]" />
                  <span>{c.titleField}</span>
                </span>
                <div className="relative">
                  <FileText className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6E6E73]" />
                  <input
                    type="text"
                    value={titre}
                    onChange={(e) => setTitre(e.target.value)}
                    placeholder={c.titlePlaceholder}
                    required
                    className="w-full rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] py-2.5 pe-3 ps-9 text-xs text-[#1D1D1F] placeholder:text-[#6E6E73] focus:border-[#00752E] focus:bg-white focus:outline-none"
                  />
                </div>
              </label>

              <label className="block space-y-1.5">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-[#1D1D1F]">
                  <Tag className="h-3.5 w-3.5 text-[#00752E]" />
                  <span>{c.noteField}</span>
                </span>
                <div className="relative">
                  <Tag className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6E6E73]" />
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder={c.notePlaceholder}
                    className="w-full rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] py-2.5 pe-3 ps-9 text-xs text-[#1D1D1F] placeholder:text-[#6E6E73] focus:border-[#00752E] focus:bg-white focus:outline-none"
                  />
                </div>
              </label>
            </div>

            {/* Description with Leading Icon */}
            <label className="block space-y-1.5">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[#1D1D1F]">
                <AlignLeft className="h-3.5 w-3.5 text-[#00752E]" />
                <span>{c.descField}</span>
              </span>
              <div className="relative">
                <AlignLeft className="pointer-events-none absolute start-3 top-3 h-3.5 w-3.5 text-[#6E6E73]" />
                <textarea
                  rows={2}
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  placeholder={c.descPlaceholder}
                  className="w-full rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] py-2.5 pe-3 ps-9 text-xs text-[#1D1D1F] placeholder:text-[#6E6E73] focus:border-[#00752E] focus:bg-white focus:outline-none"
                />
              </div>
            </label>

            {/* Interactive Drag & Drop File Zone */}
            <div className="space-y-1.5">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[#1D1D1F]">
                <UploadCloud className="h-3.5 w-3.5 text-[#00752E]" />
                <span>{c.fileField}</span>
              </span>

              <input
                ref={fileInputRef}
                type="file"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="sr-only"
              />

              {file ? (
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#00752E]/35 bg-[#EAF6EE]/50 px-3.5 py-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#00752E] shadow-2xs">
                      <FileTypeGlyph
                        mimeType={file.type}
                        fileName={file.name}
                        className="h-4 w-4"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate font-mono text-xs font-semibold text-[#1D1D1F]">
                        {file.name}
                      </div>
                      <div className="font-mono text-[10px] text-[#6E6E73]">
                        {formatBytes(file.size)}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setFile(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    aria-label={mText.removeFile}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#E5E5EA] bg-white text-[#6E6E73] hover:text-[#DC220B] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    const dropped = e.dataTransfer.files?.[0];
                    if (dropped) setFile(dropped);
                  }}
                  className={`flex w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed px-4 py-5 text-center transition-colors cursor-pointer ${
                    isDragging
                      ? 'border-[#00752E] bg-[#EAF6EE]/60'
                      : 'border-[#E5E5EA] bg-[#FBFBFD] hover:border-[#00752E]/60 hover:bg-white'
                  }`}
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#EAF6EE] text-[#00752E]">
                    <UploadCloud className="h-5 w-5" />
                  </div>
                  <div className="text-xs font-semibold text-[#1D1D1F]">
                    {mText.dropzoneTitle}
                  </div>
                  <div className="text-[11px] text-[#6E6E73]">{c.fileOptionalHint}</div>
                </button>
              )}
            </div>
          </div>

          {/* Modal Footer */}
          <footer className="flex items-center justify-end gap-2 border-t border-[#E5E5EA] bg-[#FBFBFD] px-5 py-3.5">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="rounded-full border border-[#E5E5EA] bg-white px-4 py-2 text-xs font-medium text-[#6E6E73] transition-colors hover:text-[#1D1D1F] cursor-pointer disabled:opacity-50"
            >
              {c.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting || !titre.trim() || !effectiveModuleId}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#00752E] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#005C24] cursor-pointer disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <UploadCloud className="h-3.5 w-3.5" />
              )}
              <span>{submitting ? c.submitting : c.submitCreate}</span>
            </button>
          </footer>
        </form>
      </motion.div>
    </motion.div>
  );
}
