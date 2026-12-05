'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AppleVideoPlayer } from './AppleVideoPlayer';
import {
  Download,
  FileArchive,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  Film,
  Layers,
  Loader2,
  Lock,
  MessageSquare,
  Music,
  RefreshCw,
  Reply,
  Send,
  Upload,
  X,
} from 'lucide-react';
import type { Lang } from '@/i18n/dictionaries';
import {
  ApiError,
  apiFetchBlob,
  apiRequest,
  triggerBlobDownload,
} from '@/lib/api';
import {
  M3_COPY,
  formatBytes,
  formatShortDate,
  getResourceCategoryLabel,
} from './labels';
import { getCategoryPillClasses } from './moduleThemes';
import type {
  DownloadSignedResponse,
  NormalizedRole,
  ResourceCommentItem,
  ResourceCommentsResponse,
  ResourceItem,
} from './types';

export function FileTypeGlyph({
  mimeType,
  fileName,
  className = 'h-5 w-5',
}: {
  mimeType?: string | null;
  fileName?: string | null;
  className?: string;
}) {
  const mime = (mimeType || '').toLowerCase();
  const ext = (fileName || '').split('.').pop()?.toLowerCase() || '';

  if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext)) {
    return <FileImage className={className} />;
  }
  if (mime.startsWith('video/') || ['mp4', 'webm', 'mov'].includes(ext)) {
    return <Film className={className} />;
  }
  if (mime.startsWith('audio/') || ['mp3', 'wav', 'ogg', 'm4a'].includes(ext)) {
    return <Music className={className} />;
  }
  if (['csv', 'xlsx', 'xls'].includes(ext) || mime.includes('spreadsheet')) {
    return <FileSpreadsheet className={className} />;
  }
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) {
    return <FileArchive className={className} />;
  }
  if (
    ['py', 'c', 'cpp', 'h', 'js', 'ts', 'tsx', 'jsx', 'sql', 'json', 'html', 'css', 'md'].includes(
      ext
    )
  ) {
    return <FileCode2 className={className} />;
  }
  return <FileText className={className} />;
}

function isTextPreviewable(mime: string, fileName: string): boolean {
  const m = mime.toLowerCase();
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  if (m.startsWith('text/') || m === 'application/json') return true;
  return [
    'txt',
    'md',
    'csv',
    'json',
    'sql',
    'py',
    'c',
    'cpp',
    'h',
    'js',
    'ts',
    'tsx',
    'jsx',
    'xml',
    'yaml',
    'yml',
    'log',
  ].includes(ext);
}

interface FilePreviewModalProps {
  resource: ResourceItem;
  lang: Lang;
  effectiveRole: NormalizedRole;
  isStudent: boolean;
  canAppendVersion: boolean;
  initialVersion: number;
  initialTab: 'info' | 'comments';
  onVersionChange: (resId: string, version: number) => void;
  onRefreshResources: () => Promise<void>;
  onClose: () => void;
}

type PreviewPayload =
  | { kind: 'loading' }
  | { kind: 'forbidden'; message: string }
  | { kind: 'error'; message: string }
  | {
      kind: 'pdf' | 'image' | 'video' | 'audio' | 'text' | 'unsupported';
      objectUrl: string;
      blob: Blob;
      mimeType: string;
      fileName: string;
      textContent?: string;
    };

export function FilePreviewModal({
  resource,
  lang,
  effectiveRole,
  isStudent,
  canAppendVersion,
  initialVersion,
  initialTab,
  onVersionChange,
  onRefreshResources,
  onClose,
}: FilePreviewModalProps) {
  const c = M3_COPY[lang];

  const [selectedVersion, setSelectedVersion] = useState<number>(initialVersion);
  const [inspectorTab, setInspectorTab] = useState<'info' | 'comments'>(initialTab);
  const [preview, setPreview] = useState<PreviewPayload>({ kind: 'loading' });
  const [downloading, setDownloading] = useState(false);

  // Add new version state
  const [showVersionForm, setShowVersionForm] = useState(false);
  const [versionNote, setVersionNote] = useState('');
  const [versionFile, setVersionFile] = useState<File | null>(null);
  const [uploadingVersion, setUploadingVersion] = useState(false);
  const [versionSuccessMsg, setVersionSuccessMsg] = useState<string | null>(null);
  const [versionErrorMsg, setVersionErrorMsg] = useState<string | null>(null);

  // Comments state
  const [comments, setComments] = useState<ResourceCommentItem[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentDraft, setCommentDraft] = useState('');
  const [replyTarget, setReplyTarget] = useState<ResourceCommentItem | null>(null);
  const [postingComment, setPostingComment] = useState(false);
  const [commentsError, setCommentsError] = useState<string | null>(null);
  const [showVideoComments, setShowVideoComments] = useState(false);

  const objectUrlRef = useRef<string | null>(null);

  const activeVersionMeta =
    resource.versions.find((v) => v.numero_version === selectedVersion) ??
    resource.versions[0];

  // Close on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // Fetch & render file preview whenever resource or version changes
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function loadPreview() {
      setPreview({ kind: 'loading' });
      try {
        const signed = await apiRequest<DownloadSignedResponse>(
          `/resources/${encodeURIComponent(resource.id)}/download?version=${encodeURIComponent(
            String(selectedVersion)
          )}`,
          { skipCache: true, signal: controller.signal }
        );
        if (!active) return;

        const fileName =
          signed.version?.fichier_nom ||
          activeVersionMeta?.fichier_nom ||
          'document.pdf';

        const { blob, contentType } = await apiFetchBlob(signed.signedUrl, {
          skipAuth: true,
          signal: controller.signal,
        });
        if (!active) return;

        const resolvedMime =
          signed.version?.fichier_mime ||
          activeVersionMeta?.fichier_mime ||
          contentType ||
          'application/octet-stream';
        const lowerMime = resolvedMime.toLowerCase();
        const lowerName = fileName.toLowerCase();

        // Normalize Blob MIME if server sent octet-stream or a mismatched type
        const effectiveBlob =
          lowerName.endsWith('.pdf') && !lowerMime.includes('pdf')
            ? new Blob([blob], { type: 'application/pdf' })
            : (lowerMime.startsWith('video/') ||
                  lowerMime.startsWith('audio/') ||
                  lowerMime.startsWith('image/')) &&
                blob.type !== resolvedMime
              ? new Blob([blob], { type: resolvedMime })
              : blob;

        if (objectUrlRef.current) {
          URL.revokeObjectURL(objectUrlRef.current);
          objectUrlRef.current = null;
        }
        const objectUrl = URL.createObjectURL(effectiveBlob);
        objectUrlRef.current = objectUrl;

        if (lowerMime.includes('pdf') || lowerName.endsWith('.pdf')) {
          setPreview({
            kind: 'pdf',
            objectUrl,
            blob: effectiveBlob,
            mimeType: 'application/pdf',
            fileName,
          });
        } else if (lowerMime.startsWith('image/')) {
          setPreview({
            kind: 'image',
            objectUrl,
            blob: effectiveBlob,
            mimeType: resolvedMime,
            fileName,
          });
        } else if (lowerMime.startsWith('video/')) {
          setPreview({
            kind: 'video',
            objectUrl,
            blob: effectiveBlob,
            mimeType: resolvedMime,
            fileName,
          });
        } else if (lowerMime.startsWith('audio/')) {
          setPreview({
            kind: 'audio',
            objectUrl,
            blob: effectiveBlob,
            mimeType: resolvedMime,
            fileName,
          });
        } else if (isTextPreviewable(resolvedMime, fileName)) {
          const textContent = await effectiveBlob.text();
          if (!active) return;
          setPreview({
            kind: 'text',
            objectUrl,
            blob: effectiveBlob,
            mimeType: resolvedMime,
            fileName,
            textContent,
          });
        } else {
          setPreview({
            kind: 'unsupported',
            objectUrl,
            blob: effectiveBlob,
            mimeType: resolvedMime,
            fileName,
          });
        }

        // Refresh counts silently in background
        void onRefreshResources();
      } catch (err) {
        if (!active || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        if (err instanceof ApiError && err.status === 403) {
          setPreview({
            kind: 'forbidden',
            message: err.message || 'Accès réservé aux inscrits du module',
          });
        } else {
          setPreview({
            kind: 'error',
            message: err instanceof ApiError ? err.message : c.errorGeneric,
          });
        }
      }
    }

    void loadPreview();

    return () => {
      active = false;
      controller.abort();
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resource.id, selectedVersion]);

  const loadComments = useCallback(async () => {
    setCommentsLoading(true);
    setCommentsError(null);
    try {
      const data = await apiRequest<ResourceCommentsResponse>(
        `/resources/${encodeURIComponent(resource.id)}/comments`,
        { skipCache: true }
      );
      setComments(Array.isArray(data?.comments) ? data.comments : []);
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setCommentsError(err.message);
      } else {
        setCommentsError(c.errorGeneric);
      }
    } finally {
      setCommentsLoading(false);
    }
  }, [resource.id, c.errorGeneric]);

  useEffect(() => {
    if (inspectorTab !== 'comments' && !showVideoComments) return;
    const timer = window.setTimeout(() => {
      void loadComments();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [inspectorTab, showVideoComments, loadComments]);

  async function handleDownload() {
    if (
      preview.kind !== 'loading' &&
      preview.kind !== 'forbidden' &&
      preview.kind !== 'error'
    ) {
      triggerBlobDownload(preview.blob, preview.fileName);
      return;
    }

    setDownloading(true);
    try {
      const signed = await apiRequest<DownloadSignedResponse>(
        `/resources/${encodeURIComponent(resource.id)}/download?version=${encodeURIComponent(
          String(selectedVersion)
        )}`
      );
      const fileName = signed.version?.fichier_nom || 'resource.pdf';
      const { blob } = await apiFetchBlob(signed.signedUrl, { skipAuth: true });
      triggerBlobDownload(blob, fileName);
      await onRefreshResources();
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setPreview({
          kind: 'forbidden',
          message: err.message || 'Accès réservé aux inscrits du module',
        });
      }
    } finally {
      setDownloading(false);
    }
  }

  async function handleAddVersion(e: React.FormEvent) {
    e.preventDefault();
    setUploadingVersion(true);
    setVersionErrorMsg(null);
    setVersionSuccessMsg(null);
    try {
      const formData = new FormData();
      if (versionNote.trim()) formData.append('note_version', versionNote.trim());
      if (versionFile) formData.append('file', versionFile);

      await apiRequest(`/resources/${encodeURIComponent(resource.id)}/versions`, {
        method: 'POST',
        body: formData,
      });

      const nextVer = resource.version_courante + 1;
      setShowVersionForm(false);
      setVersionNote('');
      setVersionFile(null);
      setVersionSuccessMsg(c.versionSuccess);
      await onRefreshResources();
      setSelectedVersion(nextVer);
      onVersionChange(resource.id, nextVer);
    } catch (err) {
      setVersionErrorMsg(err instanceof ApiError ? err.message : c.errorGeneric);
    } finally {
      setUploadingVersion(false);
    }
  }

  async function handlePostComment(e: React.FormEvent) {
    e.preventDefault();
    const content = commentDraft.trim();
    if (!content) return;
    setPostingComment(true);
    setCommentsError(null);
    try {
      await apiRequest(`/resources/${encodeURIComponent(resource.id)}/comments`, {
        method: 'POST',
        body: JSON.stringify({
          contenu: content,
          parent_id: replyTarget ? replyTarget.id : null,
        }),
      });
      setCommentDraft('');
      setReplyTarget(null);
      await Promise.all([loadComments(), onRefreshResources()]);
    } catch (err) {
      setCommentsError(err instanceof ApiError ? err.message : c.errorGeneric);
    } finally {
      setPostingComment(false);
    }
  }

  const rootComments = comments.filter((cm) => !cm.parent_id);
  const repliesByParent = new Map<string, ResourceCommentItem[]>();
  for (const cm of comments) {
    if (cm.parent_id) {
      const list = repliesByParent.get(cm.parent_id) ?? [];
      list.push(cm);
      repliesByParent.set(cm.parent_id, list);
    }
  }
  const canPostComment =
    effectiveRole === 'A2_ENSEIGNANT' || (isStudent && resource.enrolled);

  const activeMimeLower = (activeVersionMeta?.fichier_mime || '').toLowerCase();
  const activeNameLower = (activeVersionMeta?.fichier_nom || '').toLowerCase();
  const isVideoResource =
    preview.kind === 'video' ||
    activeMimeLower.startsWith('video/') ||
    ['.mp4', '.webm', '.mov'].some((ext) => activeNameLower.endsWith(ext));

  if (isVideoResource) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        onClick={onClose}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-0 backdrop-blur-md sm:p-6"
        role="dialog"
        aria-modal="true"
        aria-label={resource.titre}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.97, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97, y: 12 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          drag="y"
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 0.45 }}
          onDragEnd={(_, info) => {
            if (info.offset.y > 100 || info.velocity.y > 500) {
              onClose();
            }
          }}
          onClick={(e) => e.stopPropagation()}
          className={`flex h-[100dvh] max-h-[100dvh] w-full flex-col overflow-hidden rounded-none border-0 bg-[#FBFBFD] shadow-2xl transition-[max-width] duration-300 sm:h-auto sm:max-h-[92vh] sm:rounded-[28px] sm:border sm:border-[#E5E5EA] ${
            showVideoComments ? 'sm:max-w-6xl' : 'sm:max-w-4xl'
          }`}
        >
          {/* Apple-style Grab Handle + Minimalist Icon Header */}
          <div className="flex flex-col items-center border-b border-[#E5E5EA]/80 bg-white/85 px-4 pt-2 pb-2.5 backdrop-blur-xl sm:px-5">
            <div className="mb-1.5 h-1 w-9 rounded-full bg-[#D1D1D6]" />
            <div className="flex w-full items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2">
                <span className="shrink-0 rounded-full bg-[#1D1D1F] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                  {resource.module_code || 'MOD'}
                </span>
                <h3 className="truncate text-sm font-semibold text-[#1D1D1F] sm:text-base">
                  {resource.titre}
                </h3>
                {resource.versions.length > 1 ? (
                  <div className="hidden items-center gap-1 sm:flex">
                    {resource.versions.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => {
                          setSelectedVersion(v.numero_version);
                          onVersionChange(resource.id, v.numero_version);
                        }}
                        className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold transition-colors cursor-pointer ${
                          v.numero_version === selectedVersion
                            ? 'bg-[#00752E] text-white'
                            : 'bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F]'
                        }`}
                      >
                        v{v.numero_version}
                      </button>
                    ))}
                  </div>
                ) : (
                  <span className="shrink-0 font-mono text-[11px] font-medium text-[#6E6E73]">
                    v{selectedVersion}
                  </span>
                )}
              </div>

              {/* Icon-Only Actions */}
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowVideoComments((prev) => !prev)}
                  aria-label={c.inspectorCommentsTab}
                  title={c.inspectorCommentsTab}
                  className={`relative flex h-8 w-8 items-center justify-center rounded-full border transition-colors cursor-pointer ${
                    showVideoComments
                      ? 'border-[#00752E]/30 bg-[#EAF6EE] text-[#00752E]'
                      : 'border-[#E5E5EA] bg-[#F5F5F7] text-[#6E6E73] hover:bg-white hover:text-[#1D1D1F]'
                  }`}
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  {comments.length > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#00752E] px-1 font-mono text-[9px] font-bold text-white">
                      {comments.length}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => void handleDownload()}
                  disabled={downloading || preview.kind === 'forbidden'}
                  aria-label={c.downloadBtn}
                  title={c.downloadBtn}
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E5E5EA] bg-[#F5F5F7] text-[#1D1D1F] transition-colors hover:bg-white disabled:opacity-50 cursor-pointer"
                >
                  {downloading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label={c.previewClose}
                  title={c.previewClose}
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E5E5EA] bg-[#F5F5F7] text-[#6E6E73] transition-colors hover:bg-white hover:text-[#1D1D1F] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Video Stage + Optional Side Comments */}
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
            <div
              className={`flex min-w-0 items-center justify-center bg-[#F5F5F7] ${
                showVideoComments
                  ? 'shrink-0 p-0 lg:flex-1 lg:p-4'
                  : 'flex-1 p-0 sm:p-4'
              }`}
            >
              {preview.kind === 'loading' && (
                <div className="flex min-h-[280px] flex-col items-center justify-center gap-2.5">
                  <Loader2 className="h-7 w-7 animate-spin text-[#00752E]" />
                </div>
              )}

              {preview.kind === 'forbidden' && (
                <div className="mx-auto my-auto max-w-xs rounded-3xl border border-[#E5E5EA] bg-white/90 p-6 text-center shadow-xs backdrop-blur-md">
                  <Lock className="mx-auto h-6 w-6 text-[#6E6E73]" />
                  <p className="mt-2.5 text-xs font-semibold text-[#1D1D1F]">
                    {c.otherGroupFileTitle}
                  </p>
                </div>
              )}

              {preview.kind === 'error' && (
                <div className="mx-auto my-auto max-w-xs rounded-3xl border border-[#E5E5EA] bg-white p-5 text-center shadow-xs">
                  <p className="text-xs font-medium text-[#AC1300]">{preview.message}</p>
                </div>
              )}

              {preview.kind === 'video' && (
                <AppleVideoPlayer
                  src={preview.objectUrl}
                  title={resource.titre}
                  compactMobile={showVideoComments}
                />
              )}
            </div>

            {/* Side Comments Panel (Desktop side / Mobile 75% bottom) */}
            <AnimatePresence>
              {showVideoComments && (
                <motion.aside
                  initial={{ opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 16 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="flex min-h-0 w-full flex-1 flex-col border-t border-[#E5E5EA] bg-white lg:w-[330px] lg:flex-none lg:border-t-0 lg:border-s"
                >
                  <div className="flex items-center justify-between border-b border-[#E5E5EA]/70 px-4 py-2.5">
                    <span className="text-xs font-semibold text-[#1D1D1F]">{c.commentsTitle}</span>
                    <button
                      type="button"
                      onClick={() => setShowVideoComments(false)}
                      aria-label={c.previewClose}
                      className="flex h-6 w-6 items-center justify-center rounded-full text-[#6E6E73] hover:bg-[#F5F5F7] hover:text-[#1D1D1F] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex-1 space-y-2 overflow-y-auto p-3.5">
                    {rootComments.length === 0 ? (
                      <p className="py-6 text-center text-xs text-[#6E6E73]">{c.commentsEmpty}</p>
                    ) : (
                      rootComments.map((cm) => (
                        <div
                          key={cm.id}
                          className="rounded-2xl border border-[#E5E5EA]/70 bg-[#FBFBFD] px-3 py-2"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-semibold text-[#1D1D1F]">{cm.auteur_nom}</span>
                            <span className="font-mono text-[10px] text-[#6E6E73]">
                              {formatShortDate(cm.created_at, lang)}
                            </span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-[#1D1D1F]">{cm.contenu}</p>
                        </div>
                      ))
                    )}
                  </div>

                  {canPostComment && (
                    <form
                      onSubmit={(e) => void handlePostComment(e)}
                      className="flex items-center gap-2 border-t border-[#E5E5EA]/70 p-3"
                    >
                      <input
                        type="text"
                        value={commentDraft}
                        onChange={(e) => setCommentDraft(e.target.value)}
                        placeholder={c.commentPlaceholder}
                        className="flex-1 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3.5 py-1.5 text-xs text-[#1D1D1F] placeholder:text-[#6E6E73] focus:border-[#00752E] focus:bg-white focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={postingComment || !commentDraft.trim()}
                        aria-label={c.commentsTitle}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#00752E] text-white transition-colors hover:bg-[#005C24] disabled:opacity-50 cursor-pointer"
                      >
                        <Send className="h-3.5 w-3.5" />
                      </button>
                    </form>
                  )}
                </motion.aside>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-0 backdrop-blur-md sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={resource.titre}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 8 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="flex h-[100dvh] max-h-[100dvh] w-full flex-col overflow-hidden rounded-none border-0 bg-white shadow-2xl sm:h-auto sm:max-h-[92vh] sm:max-w-5xl sm:rounded-3xl sm:border sm:border-[#E5E5EA]"
      >
        {/* Minimalist Apple QuickLook Title Bar */}
        <header className="flex items-center justify-between gap-3 border-b border-[#E5E5EA] bg-white/95 px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] text-[#1D1D1F]">
              <FileTypeGlyph
                mimeType={activeVersionMeta?.fichier_mime}
                fileName={activeVersionMeta?.fichier_nom}
                className="h-4 w-4"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="rounded-full bg-[#1D1D1F] px-2 py-0.2 font-mono text-[10px] font-semibold text-white">
                  {resource.module_code || 'MOD'}
                </span>
                <span
                  className={`rounded-full border px-2 py-0.2 text-[10px] font-semibold ${getCategoryPillClasses(
                    resource.type_ressource
                  )}`}
                >
                  {getResourceCategoryLabel(resource.type_ressource, lang)}
                </span>
                <span className="font-mono text-[10px] font-semibold text-[#6E6E73]">
                  v{selectedVersion}
                </span>
              </div>
              <h3 className="truncate text-sm font-bold text-[#1D1D1F] sm:text-base">
                {resource.titre}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={c.previewClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#E5E5EA] bg-[#F5F5F7] text-[#6E6E73] transition-colors hover:bg-white hover:text-[#1D1D1F] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Body: Preview Canvas + Minimalist Apple Inspector */}
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-[minmax(0,1fr)_350px] lg:overflow-hidden">
          {/* LEFT: Document Preview Canvas */}
          <div className="flex min-h-[340px] flex-col items-center justify-center bg-[#F5F5F7] p-3 sm:p-5 lg:min-h-[540px] lg:overflow-y-auto">
            {preview.kind === 'loading' && (
              <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                <Loader2 className="h-7 w-7 animate-spin text-[#00752E]" />
                <p className="text-xs font-medium text-[#6E6E73]">{c.previewLoading}</p>
              </div>
            )}

            {preview.kind === 'forbidden' && (
              <div className="max-w-sm rounded-3xl border border-[#E5E5EA] bg-white/90 p-6 text-center shadow-xs backdrop-blur-md">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] text-[#6E6E73]">
                  <Lock className="h-5 w-5" />
                </div>
                <h4 className="mt-3 text-sm font-bold text-[#1D1D1F]">
                  {c.otherGroupFileTitle}
                </h4>
                <p className="mt-1.5 text-xs leading-relaxed text-[#6E6E73]">
                  {c.otherGroupFileDesc}
                </p>
              </div>
            )}

            {preview.kind === 'error' && (
              <div className="max-w-sm rounded-3xl border border-[#E5E5EA] bg-white p-6 text-center shadow-xs">
                <p className="text-xs font-medium text-[#AC1300]">{preview.message}</p>
              </div>
            )}

            {preview.kind === 'pdf' && (
              <iframe
                src={`${preview.objectUrl}#toolbar=1&navpanes=0`}
                title={resource.titre}
                className="h-[420px] w-full rounded-2xl border border-[#E5E5EA] bg-white shadow-xs lg:h-full"
              />
            )}

            {preview.kind === 'image' && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={preview.objectUrl}
                alt={resource.titre}
                className="max-h-[480px] w-auto rounded-2xl border border-[#E5E5EA] bg-white object-contain shadow-xs"
              />
            )}

            {preview.kind === 'video' && (
              <AppleVideoPlayer src={preview.objectUrl} title={resource.titre} />
            )}

            {preview.kind === 'audio' && (
              <div className="w-full max-w-md rounded-3xl border border-[#E5E5EA] bg-white p-6 text-center shadow-xs">
                <Music className="mx-auto h-10 w-10 text-[#00752E]" />
                <p className="mt-3 truncate font-mono text-xs font-semibold text-[#1D1D1F]">
                  {preview.fileName}
                </p>
                <audio controls src={preview.objectUrl} className="mt-4 w-full" />
              </div>
            )}

            {preview.kind === 'text' && (
              <div className="h-[420px] w-full overflow-auto rounded-2xl border border-[#E5E5EA] bg-white p-4 shadow-xs lg:h-full">
                <pre className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-[#1D1D1F]">
                  {preview.textContent}
                </pre>
              </div>
            )}

            {preview.kind === 'unsupported' && (
              <div className="max-w-sm rounded-3xl border border-[#E5E5EA] bg-white p-7 text-center shadow-xs">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F5F5F7] text-[#1D1D1F]">
                  <FileTypeGlyph
                    mimeType={preview.mimeType}
                    fileName={preview.fileName}
                    className="h-7 w-7"
                  />
                </div>
                <p className="mt-3 truncate font-mono text-xs font-semibold text-[#1D1D1F]">
                  {preview.fileName}
                </p>
                <h4 className="mt-2 text-sm font-bold text-[#1D1D1F]">
                  {c.previewUnavailableTitle}
                </h4>
                <p className="mt-1 text-xs leading-relaxed text-[#6E6E73]">
                  {c.previewUnavailableDesc}
                </p>
                <button
                  type="button"
                  onClick={() => void handleDownload()}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#00752E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#005C24] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{c.downloadBtn}</span>
                </button>
              </div>
            )}
          </div>

          {/* RIGHT: Apple Minimalist Inspector Sidebar */}
          <aside className="flex flex-col border-t border-[#E5E5EA] bg-white lg:min-h-0 lg:border-t-0 lg:border-s">
            {/* Segmented Tab Control */}
            <div className="border-b border-[#E5E5EA] p-3">
              <div className="grid grid-cols-2 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] p-1">
                <button
                  type="button"
                  onClick={() => setInspectorTab('info')}
                  className={`rounded-full py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                    inspectorTab === 'info'
                      ? 'bg-white text-[#1D1D1F] shadow-2xs'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  {c.inspectorInfoTab}
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorTab('comments')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                    inspectorTab === 'comments'
                      ? 'bg-white text-[#1D1D1F] shadow-2xs'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  <MessageSquare className="h-3 w-3" />
                  <span>{c.inspectorCommentsTab}</span>
                  <span className="rounded-full bg-[#F5F5F7] px-1.5 font-mono text-[10px]">
                    {comments.length > 0
                      ? comments.length
                      : resource.nombre_commentaires ?? 0}
                  </span>
                </button>
              </div>
            </div>

            {/* Scrollable Inspector Body */}
            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              {inspectorTab === 'info' ? (
                <>
                  {resource.description && (
                    <p className="text-xs leading-relaxed text-[#6E6E73]">
                      {resource.description}
                    </p>
                  )}

                  {/* Version Picker */}
                  {resource.versions.length > 0 && (
                    <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] px-3 py-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6E6E73]">
                        <Layers className="h-3.5 w-3.5 text-[#00752E]" />
                        {c.versionLabel}
                      </span>
                      <select
                        aria-label={c.versionLabel}
                        value={selectedVersion}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setSelectedVersion(v);
                          onVersionChange(resource.id, v);
                        }}
                        className="rounded-lg border border-[#E5E5EA] bg-white px-2.5 py-1 font-mono text-xs font-semibold text-[#1D1D1F] focus:border-[#00752E] focus:outline-none"
                      >
                        {resource.versions.map((v) => (
                          <option key={v.id} value={v.numero_version}>
                            v{v.numero_version} · {formatBytes(v.taille_octets)}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Clean Apple Hairline Metadata Table */}
                  <div className="divide-y divide-[#E5E5EA] rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] text-xs">
                    {resource.module_nom && (
                      <div className="flex items-start justify-between gap-3 px-3.5 py-2.5">
                        <span className="text-[#6E6E73]">{c.moduleLabel}</span>
                        <span className="text-end font-semibold text-[#1D1D1F]">
                          {resource.module_nom}
                        </span>
                      </div>
                    )}
                    {resource.enseignant_nom && (
                      <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                        <span className="text-[#6E6E73]">{c.teacherLabel}</span>
                        <span className="font-semibold text-[#1D1D1F]">
                          {resource.enseignant_nom}
                        </span>
                      </div>
                    )}
                    {activeVersionMeta?.fichier_nom && (
                      <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                        <span className="shrink-0 text-[#6E6E73]">{c.fileNameLabel}</span>
                        <span className="truncate font-mono text-[11px] font-medium text-[#1D1D1F]">
                          {activeVersionMeta.fichier_nom}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                      <span className="text-[#6E6E73]">{c.sizeLabel}</span>
                      <span className="font-mono font-medium text-[#1D1D1F]">
                        {formatBytes(activeVersionMeta?.taille_octets)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                      <span className="text-[#6E6E73]">{c.dateLabel}</span>
                      <span className="font-mono font-medium text-[#1D1D1F]">
                        {formatShortDate(
                          activeVersionMeta?.created_at || resource.created_at,
                          lang
                        )}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                      <span className="text-[#6E6E73]">{c.downloadsLabel}</span>
                      <span className="font-mono font-medium text-[#1D1D1F]">
                        {resource.nombre_telechargements}
                      </span>
                    </div>
                    {!isStudent && (
                      <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                        <span className="text-[#6E6E73]">
                          {lang === 'ar' ? 'نسبة المشاهدة' : lang === 'fr' ? 'Vues' : 'View rate'}
                        </span>
                        <span className="font-mono font-semibold text-[#00752E]">
                          {resource.taux_visualisation_pct ?? 0}% (
                          {resource.nombre_vues_uniques ?? 0}/
                          {resource.total_etudiants_inscrits ?? 0})
                        </span>
                      </div>
                    )}
                    {activeVersionMeta?.note_version && (
                      <div className="flex items-start justify-between gap-3 px-3.5 py-2.5">
                        <span className="shrink-0 text-[#6E6E73]">{c.versionNoteLabel}</span>
                        <span className="text-end text-[#1D1D1F]">
                          {activeVersionMeta.note_version}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Teacher Append New Version */}
                  {canAppendVersion && (
                    <div className="space-y-2">
                      {versionSuccessMsg && (
                        <div className="rounded-xl border border-[#00752E]/25 bg-[#EAF6EE] px-3 py-2 text-[11px] font-medium text-[#00752E]">
                          {versionSuccessMsg}
                        </div>
                      )}
                      {versionErrorMsg && (
                        <div className="rounded-xl border border-[#DC220B]/25 bg-[#FDECEB] px-3 py-2 text-[11px] font-medium text-[#AC1300]">
                          {versionErrorMsg}
                        </div>
                      )}

                      {!showVersionForm ? (
                        <button
                          type="button"
                          onClick={() => setShowVersionForm(true)}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 text-xs font-semibold text-[#1D1D1F] transition-colors hover:border-[#00752E]/40 hover:bg-[#EAF6EE] cursor-pointer"
                        >
                          <Upload className="h-3.5 w-3.5 text-[#00752E]" />
                          <span>{c.newVersionBtn}</span>
                        </button>
                      ) : (
                        <form
                          onSubmit={(e) => void handleAddVersion(e)}
                          className="space-y-2.5 rounded-2xl border border-[#00752E]/25 bg-[#F5F5F7] p-3"
                        >
                          <div className="text-xs font-bold text-[#1D1D1F]">
                            {c.versionFormTitle} — v{resource.version_courante + 1}
                          </div>
                          <input
                            type="text"
                            value={versionNote}
                            onChange={(e) => setVersionNote(e.target.value)}
                            placeholder={c.versionNotePlaceholder}
                            className="w-full rounded-xl border border-[#E5E5EA] bg-white px-3 py-1.5 text-xs text-[#1D1D1F] placeholder:text-[#6E6E73] focus:border-[#00752E] focus:outline-none"
                          />
                          <input
                            type="file"
                            onChange={(e) => setVersionFile(e.target.files?.[0] ?? null)}
                            className="block w-full rounded-xl border border-dashed border-[#E5E5EA] bg-white px-2.5 py-1.5 text-[11px] text-[#6E6E73] file:me-2 file:rounded-full file:border-0 file:bg-[#EAF6EE] file:px-2.5 file:py-1 file:text-[11px] file:font-semibold file:text-[#00752E]"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setShowVersionForm(false)}
                              className="rounded-full border border-[#E5E5EA] bg-white px-3 py-1 text-xs font-medium text-[#6E6E73] cursor-pointer"
                            >
                              {c.cancel}
                            </button>
                            <button
                              type="submit"
                              disabled={uploadingVersion}
                              className="rounded-full bg-[#00752E] px-3.5 py-1 text-xs font-semibold text-white hover:bg-[#005C24] cursor-pointer disabled:opacity-60"
                            >
                              {uploadingVersion ? c.submitting : c.submitVersion}
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  )}
                </>
              ) : (
                /* Threaded R-06 Q&A Discussion Tab */
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#1D1D1F]">{c.commentsTitle}</span>
                    <button
                      type="button"
                      onClick={() => void loadComments()}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6E6E73] hover:text-[#00752E] cursor-pointer"
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${commentsLoading ? 'animate-spin' : ''}`}
                      />
                      <span>{c.refresh}</span>
                    </button>
                  </div>

                  {commentsError && (
                    <div className="rounded-xl bg-[#FDECEB] px-3 py-2 text-[11px] font-medium text-[#AC1300]">
                      {commentsError}
                    </div>
                  )}

                  {commentsLoading ? (
                    <div className="py-6 text-center text-xs text-[#6E6E73]">
                      {c.loading}
                    </div>
                  ) : rootComments.length === 0 ? (
                    <div className="rounded-2xl bg-[#F5F5F7] px-3.5 py-4 text-center text-xs text-[#6E6E73]">
                      {c.commentsEmpty}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {rootComments.map((root) => {
                        const replies = repliesByParent.get(root.id) ?? [];
                        return (
                          <div
                            key={root.id}
                            className="space-y-2 rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-3"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 text-xs">
                                <span className="font-bold text-[#1D1D1F]">
                                  {root.auteur_nom}
                                </span>
                                <span
                                  className={`rounded-full px-2 py-0.2 font-mono text-[10px] font-semibold ${
                                    root.is_teacher
                                      ? 'bg-[#EAF6EE] text-[#00752E]'
                                      : 'bg-[#F5F5F7] text-[#6E6E73]'
                                  }`}
                                >
                                  {root.is_teacher ? c.teacherRole : c.studentRole}
                                </span>
                              </div>
                              <span className="font-mono text-[10px] text-[#6E6E73]">
                                {formatShortDate(root.created_at, lang)}
                              </span>
                            </div>

                            <p className="text-xs leading-relaxed text-[#1D1D1F]">
                              {root.contenu}
                            </p>

                            {canPostComment && (
                              <button
                                type="button"
                                onClick={() =>
                                  setReplyTarget(
                                    replyTarget?.id === root.id ? null : root
                                  )
                                }
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#00752E] hover:underline cursor-pointer"
                              >
                                <Reply className="h-3 w-3" />
                                <span>{c.replyLabel}</span>
                              </button>
                            )}

                            {replies.length > 0 && (
                              <div className="mt-2 space-y-2 border-s-2 border-[#00752E]/30 ps-3">
                                {replies.map((rep) => (
                                  <div
                                    key={rep.id}
                                    className="space-y-1 rounded-xl border border-[#E5E5EA] bg-white p-2.5"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="flex items-center gap-1.5 text-[11px]">
                                        <span className="font-bold text-[#1D1D1F]">
                                          {rep.auteur_nom}
                                        </span>
                                        <span
                                          className={`rounded-full px-1.5 py-0.2 font-mono text-[9px] font-semibold ${
                                            rep.is_teacher
                                              ? 'bg-[#EAF6EE] text-[#00752E]'
                                              : 'bg-[#F5F5F7] text-[#6E6E73]'
                                          }`}
                                        >
                                          {rep.is_teacher ? c.teacherRole : c.studentRole}
                                        </span>
                                      </div>
                                      <span className="font-mono text-[10px] text-[#6E6E73]">
                                        {formatShortDate(rep.created_at, lang)}
                                      </span>
                                    </div>
                                    <p className="text-xs leading-relaxed text-[#1D1D1F]">
                                      {rep.contenu}
                                    </p>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {canPostComment ? (
                    <form onSubmit={(e) => void handlePostComment(e)} className="space-y-2 pt-1">
                      {replyTarget && (
                        <div className="flex items-center justify-between rounded-xl bg-[#EAF6EE] px-2.5 py-1.5 text-[11px] text-[#00752E]">
                          <span className="truncate">
                            {replyTarget.auteur_nom}: &ldquo;{replyTarget.contenu.slice(0, 50)}&rdquo;
                          </span>
                          <button
                            type="button"
                            onClick={() => setReplyTarget(null)}
                            className="ms-2 font-bold cursor-pointer"
                          >
                            ×
                          </button>
                        </div>
                      )}
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={commentDraft}
                          onChange={(e) => setCommentDraft(e.target.value)}
                          placeholder={
                            replyTarget ? c.replyPlaceholder : c.commentPlaceholder
                          }
                          className="min-w-0 flex-1 rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] px-3 py-2 text-xs text-[#1D1D1F] placeholder:text-[#6E6E73] focus:border-[#00752E] focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={postingComment || !commentDraft.trim()}
                          aria-label={c.sendLabel}
                          className="inline-flex shrink-0 items-center justify-center rounded-xl bg-[#00752E] px-3 py-2 text-xs font-semibold text-white hover:bg-[#005C24] cursor-pointer disabled:opacity-50"
                        >
                          <Send className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </form>
                  ) : isStudent && !resource.enrolled ? (
                    <div className="rounded-xl bg-[#FDECEB] px-3 py-2 text-[11px] font-medium text-[#AC1300]">
                      {c.commentsRestricted}
                    </div>
                  ) : null}
                </div>
              )}
            </div>

            {/* Pinned Inspector Footer CTA */}
            <div className="border-t border-[#E5E5EA] bg-white p-3.5">
              <button
                type="button"
                disabled={downloading || preview.kind === 'loading'}
                onClick={() => void handleDownload()}
                className={`inline-flex w-full items-center justify-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
                  isStudent && !resource.enrolled
                    ? 'border border-[#DC220B]/35 bg-[#FDECEB] text-[#AC1300] hover:bg-[#FDECEB]/80'
                    : 'bg-[#00752E] text-white hover:bg-[#005C24]'
                }`}
              >
                {isStudent && !resource.enrolled ? (
                  <Lock className="h-3.5 w-3.5" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>{downloading ? c.requestingBtn : c.downloadBtn}</span>
              </button>
            </div>
          </aside>
        </div>
      </motion.div>
    </motion.div>
  );
}
