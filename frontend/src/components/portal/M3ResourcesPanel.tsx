'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  Eye,
  FilePlus2,
  FolderOpen,
  Layers,
  LayoutGrid,
  List,
  Lock,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  X,
} from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';
import { ApiError, apiDownloadBlob, apiRequest } from '@/lib/api';
import { accessFor, permissionsFor } from '@/lib/rbac';
import {
  M3_COPY,
  formatBytes,
  formatShortDate,
  getResourceCategoryLabel,
  normalizeResourceCategory,
} from './m3/labels';
import {
  ModuleCardDecoration,
  getCategoryPillClasses,
  getModuleTheme,
} from './m3/moduleThemes';
import { FilePreviewModal, FileTypeGlyph } from './m3/FilePreviewModal';
import { PublishResourceModal } from './m3/PublishResourceModal';
import type {
  DownloadSignedResponse,
  EdtMetaModule,
  EdtMetaModuleEnseignant,
  EdtMetaResponse,
  EdtMetaTeacher,
  ModuleClassroomEntry,
  NormalizedRole,
  ResourceItem,
  ResourceTypeCategory,
  ResourceViewMode,
  ResourcesListResponse,
} from './m3/types';

export interface M3ResourcesPanelProps {
  userId?: string;
  userRole?: string;
  delegatedPermissions?: string[];
}

function normalizeRole(raw?: string | null): NormalizedRole {
  const val = (raw || '').trim().toUpperCase();
  if (val === 'N1' || val === 'N1_CHEF_DEPT') return 'N1_CHEF_DEPT';
  if (val === 'R2' || val === 'R2_ADJOINT') return 'R2_ADJOINT';
  if (val === 'N2' || val === 'N2_DOYEN') return 'N2_DOYEN';
  if (val === 'N3' || val === 'N3_RECTORAT') return 'N3_RECTORAT';
  if (val === 'A2' || val === 'A2_ENSEIGNANT') return 'A2_ENSEIGNANT';
  if (val === 'A3' || val === 'A3_ATS' || val === 'A3_SCOLARITE') return 'A3_ATS';
  return 'A1_ETUDIANT';
}

function readStoredUser(): { id?: string; role?: string } {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem('ittar_user');
    if (!raw) return {};
    return JSON.parse(raw) as { id?: string; role?: string };
  } catch {
    return {};
  }
}

export function M3ResourcesPanel({
  userId,
  userRole,
  delegatedPermissions = [],
}: M3ResourcesPanelProps) {
  const { lang } = useLanguage();
  const c = M3_COPY[lang];

  const stored = useMemo(() => readStoredUser(), []);
  const effectiveUserId = userId || stored.id || '';
  const effectiveRole = normalizeRole(userRole || stored.role);
  const typedDelegated = delegatedPermissions as import('@/lib/auth').DelegatablePermission[];
  const canCreate = permissionsFor(effectiveRole, typedDelegated).canManageResources;
  const isReadOnly = accessFor(effectiveRole, 'resources', typedDelegated) === 'read';
  const isStudent = effectiveRole === 'A1_ETUDIANT';

  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [metaModules, setMetaModules] = useState<EdtMetaModule[]>([]);
  const [metaModuleTeachers, setMetaModuleTeachers] = useState<EdtMetaModuleEnseignant[]>([]);
  const [metaTeachers, setMetaTeachers] = useState<EdtMetaTeacher[]>([]);
  const [teacherSeanceModuleIds, setTeacherSeanceModuleIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Classroom navigation & filters
  const [selectedModuleId, setSelectedModuleId] = useState<string | null>(null);
  const [moduleSearch, setModuleSearch] = useState('');
  const [fileSearch, setFileSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<ResourceTypeCategory>('ALL');
  const [viewMode, setViewMode] = useState<ResourceViewMode>('cards');

  // Preview modal state
  const [previewState, setPreviewState] = useState<{
    resourceId: string;
    initialTab: 'info' | 'comments';
  } | null>(null);

  // Selected version & direct quick-download state
  const [selectedVersions, setSelectedVersions] = useState<Record<string, number>>({});
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  // Security feedback banners
  const [signedBanner, setSignedBanner] = useState<{
    resourceTitle: string;
    fileName: string;
    version: number;
    ttlRemaining: number;
  } | null>(null);

  const [forbiddenBanner, setForbiddenBanner] = useState<{
    resourceTitle: string;
    moduleCode: string | null;
    serverError: string;
  } | null>(null);

  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Create resource modal state
  const [showCreateModal, setShowCreateModal] = useState(false);

  const fetchResources = useCallback(async () => {
    try {
      const isTeacherRole = effectiveRole === 'A2_ENSEIGNANT';
      const [data, meta, seancesData] = await Promise.all([
        apiRequest<ResourcesListResponse>('/resources'),
        apiRequest<EdtMetaResponse>('/edt/meta').catch(() => null),
        isTeacherRole
          ? apiRequest<{ seances?: Array<{ module_id: string; enseignant_id?: string | null }> }>(
              '/seances'
            ).catch(() => null)
          : Promise.resolve(null),
      ]);
      const list = Array.isArray(data?.resources) ? data.resources : [];
      setResources(list);
      setErrorBanner(null);

      if (meta) {
        const mods = Array.isArray(meta?.modules) ? meta.modules : [];
        const modTeachers = Array.isArray(meta?.module_enseignants)
          ? meta.module_enseignants
          : [];
        const teachers = Array.isArray(meta?.enseignants) ? meta.enseignants : [];
        setMetaModules(mods);
        setMetaModuleTeachers(modTeachers);
        setMetaTeachers(teachers);
      }

      if (seancesData && Array.isArray(seancesData.seances)) {
        const ids = seancesData.seances
          .filter((s) => !effectiveUserId || s.enseignant_id === effectiveUserId)
          .map((s) => s.module_id)
          .filter(Boolean);
        setTeacherSeanceModuleIds(Array.from(new Set(ids)));
      } else {
        setTeacherSeanceModuleIds([]);
      }
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : c.errorGeneric;
      setErrorBanner(msg);
    } finally {
      setLoading(false);
    }
  }, [effectiveRole, effectiveUserId, c.errorGeneric]);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!active) return;
      await fetchResources();
    })();
    return () => {
      active = false;
    };
  }, [fetchResources, effectiveRole, effectiveUserId]);

  // Reset banners & selection context when switching user/role
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSignedBanner(null);
      setForbiddenBanner(null);
      setActionSuccess(null);
      setPreviewState(null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [effectiveRole, effectiveUserId]);

  // Countdown for active 60s Signed URL banner
  useEffect(() => {
    if (!signedBanner || signedBanner.ttlRemaining <= 0) return;
    const timer = window.setInterval(() => {
      setSignedBanner((prev) =>
        prev && prev.ttlRemaining > 1
          ? { ...prev, ttlRemaining: prev.ttlRemaining - 1 }
          : null
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, [signedBanner]);

  const teacherNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of metaTeachers) {
      map.set(t.id, t.nom_complet);
    }
    return map;
  }, [metaTeachers]);

  // Build Google Classroom module entries combining /edt/meta & /resources
  const teacherTaughtModuleIds = useMemo<Set<string> | null>(() => {
    if (effectiveRole !== 'A2_ENSEIGNANT' || !effectiveUserId) return null;
    const ids = new Set<string>(teacherSeanceModuleIds);
    for (const m of metaModules) {
      if (m.enseignant_id === effectiveUserId || m.responsable_id === effectiveUserId) {
        ids.add(m.id);
      }
    }
    for (const me of metaModuleTeachers) {
      if (me.enseignant_id === effectiveUserId) {
        ids.add(me.module_id);
      }
    }
    for (const r of resources) {
      if (r.enseignant_id === effectiveUserId) {
        ids.add(r.module_id);
      }
    }
    return ids;
  }, [effectiveRole, effectiveUserId, metaModules, metaModuleTeachers, teacherSeanceModuleIds, resources]);

  const classroomModules = useMemo<ModuleClassroomEntry[]>(() => {
    const map = new Map<
      string,
      {
        id: string;
        code: string;
        name: string;
        teacherName: string | null;
        semester: string | null;
        level: string | null;
        items: ResourceItem[];
      }
    >();

    for (const m of metaModules) {
      if (teacherTaughtModuleIds && !teacherTaughtModuleIds.has(m.id)) {
        continue;
      }
      const teacherId = m.responsable_id || m.enseignant_id || '';
      map.set(m.id, {
        id: m.id,
        code: m.code,
        name: m.intitule || m.nom || m.code,
        teacherName: teacherId ? teacherNameById.get(teacherId) ?? null : null,
        semester: m.semestre ?? null,
        level: m.niveau ?? null,
        items: [],
      });
    }

    for (const r of resources) {
      if (teacherTaughtModuleIds && !teacherTaughtModuleIds.has(r.module_id)) {
        continue;
      }
      const existing = map.get(r.module_id);
      if (existing) {
        existing.items.push(r);
        if (!existing.teacherName && r.enseignant_nom) {
          existing.teacherName = r.enseignant_nom;
        }
      } else {
        map.set(r.module_id, {
          id: r.module_id,
          code: r.module_code || 'MOD',
          name: r.module_nom || r.module_code || 'Module',
          teacherName: r.enseignant_nom ?? null,
          semester: null,
          level: null,
          items: [r],
        });
      }
    }

    return Array.from(map.values()).map((entry, idx) => {
      let coursCount = 0;
      let tpCount = 0;
      let tdCount = 0;
      let enrolled = true;
      if (entry.items.length > 0) {
        enrolled = entry.items.some((i) => i.enrolled);
      }
      for (const item of entry.items) {
        const cat = normalizeResourceCategory(item.type_ressource);
        if (cat === 'COURS') coursCount += 1;
        else if (cat === 'TP') tpCount += 1;
        else if (cat === 'TD') tdCount += 1;
      }

      return {
        id: entry.id,
        code: entry.code,
        name: entry.name,
        teacherName: entry.teacherName,
        semester: entry.semester,
        level: entry.level,
        resourceCount: entry.items.length,
        coursCount,
        tpCount,
        tdCount,
        enrolled,
        themeIndex: idx,
      };
    });
  }, [metaModules, resources, teacherNameById, teacherTaughtModuleIds]);

  const visibleModules = useMemo(() => {
    const q = moduleSearch.trim().toLowerCase();
    if (!q) return classroomModules;
    return classroomModules.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.code.toLowerCase().includes(q) ||
        (m.teacherName && m.teacherName.toLowerCase().includes(q))
    );
  }, [classroomModules, moduleSearch]);

  const activeModule = useMemo(
    () => classroomModules.find((m) => m.id === selectedModuleId) ?? null,
    [classroomModules, selectedModuleId]
  );

  const moduleResources = useMemo(() => {
    if (!selectedModuleId) return [];
    return resources.filter((r) => r.module_id === selectedModuleId);
  }, [resources, selectedModuleId]);

  const categoryCounts = useMemo(() => {
    const counts: Record<ResourceTypeCategory, number> = {
      ALL: moduleResources.length,
      COURS: 0,
      TP: 0,
      TD: 0,
      EXAMEN: 0,
    };
    for (const r of moduleResources) {
      const cat = normalizeResourceCategory(r.type_ressource);
      counts[cat] += 1;
    }
    return counts;
  }, [moduleResources]);

  const filteredModuleResources = useMemo(() => {
    const q = fileSearch.trim().toLowerCase();
    return moduleResources.filter((r) => {
      if (typeFilter !== 'ALL' && normalizeResourceCategory(r.type_ressource) !== typeFilter) {
        return false;
      }
      if (!q) return true;
      const latestFile = r.versions[0]?.fichier_nom ?? '';
      return (
        r.titre.toLowerCase().includes(q) ||
        (r.description && r.description.toLowerCase().includes(q)) ||
        latestFile.toLowerCase().includes(q) ||
        (r.enseignant_nom && r.enseignant_nom.toLowerCase().includes(q))
      );
    });
  }, [moduleResources, typeFilter, fileSearch]);

  const previewResource = useMemo(
    () =>
      previewState
        ? resources.find((r) => r.id === previewState.resourceId) ?? null
        : null,
    [previewState, resources]
  );

  function openModule(moduleId: string) {
    setSelectedModuleId(moduleId);
    setFileSearch('');
    setTypeFilter('ALL');
    setForbiddenBanner(null);
  }

  function closeModule() {
    setSelectedModuleId(null);
    setFileSearch('');
    setTypeFilter('ALL');
  }

  async function handleQuickDownload(
    e: React.MouseEvent,
    resource: ResourceItem
  ) {
    e.stopPropagation();
    setDownloadingId(resource.id);
    setForbiddenBanner(null);
    setSignedBanner(null);
    setErrorBanner(null);

    const chosenVersion = selectedVersions[resource.id] ?? resource.version_courante;
    try {
      const res = await apiRequest<DownloadSignedResponse>(
        `/resources/${encodeURIComponent(resource.id)}/download?version=${encodeURIComponent(
          String(chosenVersion)
        )}`
      );

      const fileName = res.version?.fichier_nom || 'resource.pdf';
      const ttl = Number(res.expiresInSeconds) > 0 ? Number(res.expiresInSeconds) : 60;

      setSignedBanner({
        resourceTitle: resource.titre,
        fileName,
        version: res.version?.numero_version ?? chosenVersion,
        ttlRemaining: ttl,
      });

      await apiDownloadBlob(res.signedUrl, fileName, { skipAuth: true });
      await fetchResources();
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setForbiddenBanner({
          resourceTitle: resource.titre,
          moduleCode: resource.module_code,
          serverError: err.message || 'Accès réservé aux inscrits du module',
        });
      } else {
        setErrorBanner(err instanceof ApiError ? err.message : c.errorGeneric);
      }
    } finally {
      setDownloadingId(null);
    }
  }

  function canAppendVersion(resource: ResourceItem): boolean {
    if (!canCreate) return false;
    if (effectiveRole === 'A2_ENSEIGNANT') {
      return !effectiveUserId || resource.enseignant_id === effectiveUserId;
    }
    return false;
  }

  const categoryFilterOptions: Array<{
    key: ResourceTypeCategory;
    label: string;
  }> = [
    { key: 'ALL', label: c.filterAll },
    { key: 'COURS', label: c.filterCours },
    { key: 'TP', label: c.filterTp },
    { key: 'TD', label: c.filterTd },
    { key: 'EXAMEN', label: c.filterExamen },
  ];

  return (
    <section className="rounded-3xl border border-[#E5E5EA] bg-white p-4 sm:p-6">
      {/* Top Panel Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-lg font-bold tracking-tight text-[#1D1D1F] sm:text-xl">
            {c.heading}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void fetchResources()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1.5 text-xs font-medium text-[#1D1D1F] transition-colors hover:bg-white cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{c.refresh}</span>
          </button>
          {canCreate && (
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#00752E] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#005C24] cursor-pointer"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              <span>{c.publishBtn}</span>
            </button>
          )}
        </div>
      </div>

      {isReadOnly && (
        <div className="mt-4 flex items-start gap-2 rounded-2xl border border-[#D97706]/25 bg-[#FEF3C7] p-3.5 text-xs font-medium text-[#92400E]">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{c.readOnlyNotice}</span>
        </div>
      )}

      {/* 403 Forbidden Banner */}
      {forbiddenBanner && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-3 rounded-2xl border border-[#DC220B]/30 bg-[#FDECEB] p-4 text-[#AC1300]"
        >
          <ShieldX className="mt-0.5 h-5 w-5 shrink-0 text-[#DC220B]" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#DC220B] px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                {c.forbiddenCode}
              </span>
              <span className="text-xs font-bold text-[#AC1300] sm:text-sm">
                {c.forbiddenTitle}
              </span>
            </div>
            <p className="mt-1 text-xs font-medium text-[#1D1D1F]">
              {forbiddenBanner.moduleCode ? `[${forbiddenBanner.moduleCode}] ` : ''}
              {forbiddenBanner.resourceTitle} —{' '}
              <span className="font-semibold text-[#DC220B]">
                {forbiddenBanner.serverError}
              </span>
            </p>
            <p className="mt-1 text-[11px] text-[#6E6E73]">{c.forbiddenHint}</p>
          </div>
          <button
            type="button"
            onClick={() => setForbiddenBanner(null)}
            className="rounded-full p-1 text-[#AC1300]/70 hover:bg-white/60 hover:text-[#AC1300] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 60s Signed URL Confirmation Banner */}
      {signedBanner && (
        <div
          role="status"
          className="mt-4 flex flex-col gap-2 rounded-2xl border border-[#00752E]/30 bg-[#EAF6EE] p-4 text-[#00752E] sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex min-w-0 items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#00752E]" />
            <div className="min-w-0">
              <div className="text-xs font-bold sm:text-sm">{c.signedSuccessTitle}</div>
              <div className="mt-0.5 truncate font-mono text-[11px] text-[#1D1D1F]">
                {signedBanner.resourceTitle} · v{signedBanner.version} · {signedBanner.fileName}
              </div>
            </div>
          </div>
          <div className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-full border border-[#00752E]/25 bg-white px-3 py-1 font-mono text-xs font-bold text-[#00752E] sm:self-center">
            <Clock className="h-3.5 w-3.5" />
            <span>
              {c.signedExpiresIn} {signedBanner.ttlRemaining}s
            </span>
          </div>
        </div>
      )}

      {/* Action Success / Generic Error */}
      {actionSuccess && (
        <div
          role="status"
          className="mt-4 flex items-center justify-between gap-2 rounded-2xl border border-[#00752E]/25 bg-[#EAF6EE] p-3.5 text-xs font-medium text-[#00752E]"
        >
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>{actionSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionSuccess(null)}
            className="rounded-full p-0.5 hover:bg-white/60 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {errorBanner && (
        <div
          role="alert"
          className="mt-4 flex items-center gap-2 rounded-2xl border border-[#DC220B]/25 bg-[#FDECEB] p-3.5 text-xs font-medium text-[#AC1300]"
        >
          <ShieldAlert className="h-4 w-4 shrink-0 text-[#DC220B]" />
          <span>{errorBanner}</span>
        </div>
      )}

      {/* VIEW 1: Google Classroom Modules Grid */}
      {!activeModule ? (
        <div className="mt-5 space-y-4">
          {/* Lightweight Classroom Search Bar */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative max-w-sm flex-1">
              <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E6E73]" />
              <input
                type="text"
                value={moduleSearch}
                onChange={(e) => setModuleSearch(e.target.value)}
                placeholder={c.searchModulesPlaceholder}
                className="w-full rounded-full border border-[#E5E5EA] bg-[#F5F5F7] py-2 pe-9 ps-10 text-xs text-[#1D1D1F] placeholder:text-[#6E6E73] transition-colors focus:border-[#00752E] focus:bg-white focus:outline-none"
              />
              {moduleSearch && (
                <button
                  type="button"
                  onClick={() => setModuleSearch('')}
                  className="absolute end-3 top-1/2 -translate-y-1/2 text-[#6E6E73] hover:text-[#1D1D1F] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="font-mono text-xs text-[#6E6E73]">
              {visibleModules.length} {c.modulesCountLabel}
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className="h-44 animate-pulse rounded-3xl border border-[#E5E5EA] bg-[#F5F5F7]"
                />
              ))}
            </div>
          ) : visibleModules.length === 0 ? (
            <div className="rounded-3xl border border-[#E5E5EA] bg-[#F5F5F7] p-8 text-center text-xs text-[#6E6E73]">
              {moduleSearch ? c.noMatchingModules : c.emptyState}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {visibleModules.map((mod) => {
                const theme = getModuleTheme(mod.themeIndex);
                return (
                  <motion.button
                    key={mod.id}
                    type="button"
                    whileHover={{ y: -3 }}
                    whileTap={{ scale: 0.99 }}
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    onClick={() => openModule(mod.id)}
                    style={{
                      background: theme.gradient,
                      boxShadow:
                        'inset 0 1px 0 rgba(255,255,255,0.22), 0 8px 24px -12px rgba(29,29,31,0.25)',
                    }}
                    className="group relative flex min-h-[184px] flex-col justify-between overflow-hidden rounded-3xl p-5 text-start text-white transition-shadow hover:shadow-xl cursor-pointer"
                  >
                    {/* Subtle Geometric Background Decoration */}
                    <ModuleCardDecoration variant={mod.themeIndex} />

                    {/* Top Row: Lightweight Code + Level/Enrollment Pill */}
                    <div className="relative z-10 flex items-center justify-between gap-2">
                      <span className="rounded-full bg-white/20 px-3 py-1 font-mono text-[11px] font-bold tracking-wide text-white backdrop-blur-md">
                        {mod.code}
                      </span>

                      <div className="flex items-center gap-1.5">
                        {(mod.level || mod.semester) && (
                          <span className="rounded-full bg-black/15 px-2.5 py-0.5 font-mono text-[10px] font-medium text-white/90 backdrop-blur-sm">
                            {[mod.level, mod.semester].filter(Boolean).join(' · ')}
                          </span>
                        )}
                        {isStudent && !mod.enrolled && (
                          <span
                            title={c.unenrolledBadge}
                            className="flex h-6 w-6 items-center justify-center rounded-full bg-black/25 text-white/90 backdrop-blur-sm"
                          >
                            <Lock className="h-3 w-3" />
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Center: Large Apple Editorial Module Title */}
                    <div className="relative z-10 my-3">
                      <h3 className="line-clamp-2 text-xl font-bold leading-snug tracking-tight text-white sm:text-[22px]">
                        {mod.name}
                      </h3>
                    </div>

                    {/* Bottom Row: Minimalist Instructor & File Count */}
                    <div className="relative z-10 flex items-center justify-between gap-2 border-t border-white/15 pt-3 text-xs text-white/90">
                      <span className="truncate font-medium">
                        {mod.teacherName || c.openModuleHint}
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-white backdrop-blur-sm">
                        <span>
                          {mod.resourceCount} {c.filesCountLabel}
                        </span>
                        <ChevronRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
                      </span>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* VIEW 2: Inside Selected Module (Classroom Stream + Filter/Search + Cards/List) */
        <motion.div
          key={activeModule.id}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="mt-5 space-y-4"
        >
          {/* Module Classroom Banner */}
          <div
            style={{ background: getModuleTheme(activeModule.themeIndex).gradient }}
            className="relative overflow-hidden rounded-3xl p-5 text-white shadow-sm sm:p-6"
          >
            <ModuleCardDecoration variant={activeModule.themeIndex} />

            <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0 space-y-2.5">
                <button
                  type="button"
                  onClick={closeModule}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-semibold text-white backdrop-blur-md transition-colors hover:bg-white/30 cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                  <span>{c.backToModules}</span>
                </button>

                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-white/20 px-2.5 py-0.5 font-mono text-[11px] font-bold tracking-wide backdrop-blur-md">
                      {activeModule.code}
                    </span>
                    {(activeModule.level || activeModule.semester) && (
                      <span className="rounded-full bg-black/15 px-2.5 py-0.5 font-mono text-[10px] font-medium text-white/90">
                        {[activeModule.level, activeModule.semester]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    )}
                    {isStudent && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-black/20 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                        {activeModule.enrolled ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <Lock className="h-3 w-3" />
                        )}
                        <span>
                          {activeModule.enrolled ? c.enrolledBadge : c.unenrolledBadge}
                        </span>
                      </span>
                    )}
                  </div>

                  <h3 className="mt-2 text-xl font-bold tracking-tight text-white sm:text-2xl">
                    {activeModule.name}
                  </h3>
                  {activeModule.teacherName && (
                    <p className="mt-0.5 text-xs font-medium text-white/85 sm:text-sm">
                      {c.teacherLabel}: {activeModule.teacherName}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <span className="rounded-full bg-white/20 px-3 py-1 font-mono text-xs font-semibold text-white backdrop-blur-md">
                  {moduleResources.length} {c.filesCountLabel}
                </span>
              </div>
            </div>
          </div>

          {/* Search + Category Classification Pills + View Switcher (Cards / List) */}
          <div className="flex flex-col gap-3 rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-3">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              {/* File Search */}
              <div className="relative flex-1 sm:max-w-sm">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E6E73]" />
                <input
                  type="text"
                  value={fileSearch}
                  onChange={(e) => setFileSearch(e.target.value)}
                  placeholder={c.searchFilesPlaceholder}
                  className="w-full rounded-full border border-[#E5E5EA] bg-white py-2 pe-8 ps-9 text-xs text-[#1D1D1F] placeholder:text-[#6E6E73] focus:border-[#00752E] focus:outline-none"
                />
                {fileSearch && (
                  <button
                    type="button"
                    onClick={() => setFileSearch('')}
                    className="absolute end-3 top-1/2 -translate-y-1/2 text-[#6E6E73] hover:text-[#1D1D1F] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Apple Segmented Control: Cards vs List */}
              <div
                role="group"
                aria-label="View mode"
                className="inline-flex self-start rounded-full border border-[#E5E5EA] bg-[#F5F5F7] p-1 sm:self-auto"
              >
                <button
                  type="button"
                  onClick={() => setViewMode('cards')}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-all cursor-pointer ${
                    viewMode === 'cards'
                      ? 'bg-white text-[#1D1D1F] shadow-2xs'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  <span>{c.viewCards}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-all cursor-pointer ${
                    viewMode === 'list'
                      ? 'bg-white text-[#1D1D1F] shadow-2xs'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                  <span>{c.viewList}</span>
                </button>
              </div>
            </div>

            {/* Category Classification Filter Strip (All / Cours / TP / TD / Exam) */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
              {categoryFilterOptions.map((opt) => {
                const count = categoryCounts[opt.key];
                const active = typeFilter === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setTypeFilter(opt.key)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'border-[#1D1D1F] bg-[#1D1D1F] text-white'
                        : 'border-[#E5E5EA] bg-white text-[#1D1D1F] hover:bg-[#F5F5F7]'
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-[#F5F5F7] text-[#6E6E73]'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Module Files Output (Empty vs Cards View vs List View) */}
          {filteredModuleResources.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-3xl border border-[#E5E5EA] bg-[#FBFBFD] px-6 py-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#E5E5EA] bg-white text-[#6E6E73]">
                <FolderOpen className="h-5 w-5" />
              </div>
              <p className="mt-3 text-xs font-medium text-[#6E6E73] sm:text-sm">
                {moduleResources.length === 0 ? c.noFilesYet : c.noMatchingFiles}
              </p>
            </div>
          ) : viewMode === 'cards' ? (
            /* CARDS VIEW */
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredModuleResources.map((res) => {
                const activeVerNum = selectedVersions[res.id] ?? res.version_courante;
                const activeVer =
                  res.versions.find((v) => v.numero_version === activeVerNum) ??
                  res.versions[0];
                const isDownloading = downloadingId === res.id;
                const isLockedOtherGroup = isStudent && !res.enrolled;

                return (
                  <article
                    key={res.id}
                    role={isLockedOtherGroup ? undefined : 'button'}
                    tabIndex={isLockedOtherGroup ? undefined : 0}
                    onClick={
                      isLockedOtherGroup
                        ? undefined
                        : () => setPreviewState({ resourceId: res.id, initialTab: 'info' })
                    }
                    onKeyDown={
                      isLockedOtherGroup
                        ? undefined
                        : (e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setPreviewState({ resourceId: res.id, initialTab: 'info' });
                            }
                          }
                    }
                    className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border bg-white p-4 text-start transition-all duration-200 ${
                      isLockedOtherGroup
                        ? 'border-[#E5E5EA] cursor-not-allowed'
                        : 'border-[#E5E5EA] hover:-translate-y-0.5 hover:border-[#00752E]/40 hover:shadow-md cursor-pointer'
                    }`}
                  >
                    <div
                      aria-hidden={isLockedOtherGroup}
                      className={`flex h-full flex-col justify-between ${
                        isLockedOtherGroup
                          ? 'pointer-events-none select-none blur-[3px] opacity-55'
                          : ''
                      }`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getCategoryPillClasses(
                                res.type_ressource
                              )}`}
                            >
                              {getResourceCategoryLabel(res.type_ressource, lang)}
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F5F7] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#6E6E73]">
                              <Layers className="h-3 w-3" />v{activeVerNum}
                            </span>
                          </div>

                          <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#F5F5F7] text-[#1D1D1F] transition-colors group-hover:bg-[#EAF6EE] group-hover:text-[#00752E]">
                            <FileTypeGlyph
                              mimeType={activeVer?.fichier_mime}
                              fileName={activeVer?.fichier_nom}
                              className="h-4 w-4"
                            />
                          </span>
                        </div>

                        <div>
                          <h4 className="line-clamp-2 text-sm font-bold leading-snug text-[#1D1D1F] group-hover:text-[#00752E] sm:text-[15px]">
                            {res.titre}
                          </h4>
                          {res.description && (
                            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#6E6E73]">
                              {res.description}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#F5F5F7] pt-3">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[10px] text-[#6E6E73]">
                          <span>{formatBytes(activeVer?.taille_octets)}</span>
                          <span>·</span>
                          <span>
                            {formatShortDate(activeVer?.created_at || res.created_at, lang)}
                          </span>
                          {!isStudent && (
                            <>
                              <span>·</span>
                              <span className="inline-flex items-center gap-0.5 text-[#00752E]">
                                <Eye className="h-3 w-3" />
                                {res.taux_visualisation_pct ?? 0}%
                              </span>
                            </>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPreviewState({
                                resourceId: res.id,
                                initialTab: 'comments',
                              });
                            }}
                            title={c.inspectorCommentsTab}
                            className="inline-flex items-center gap-1 rounded-full border border-[#E5E5EA] bg-[#FBFBFD] px-2 py-1 font-mono text-[10px] font-semibold text-[#6E6E73] transition-colors hover:border-[#00752E]/40 hover:text-[#00752E] cursor-pointer"
                          >
                            <MessageSquare className="h-3 w-3" />
                            <span>{res.nombre_commentaires ?? 0}</span>
                          </button>

                          <button
                            type="button"
                            disabled={isDownloading}
                            onClick={(e) => void handleQuickDownload(e, res)}
                            title={c.downloadBtn}
                            className="flex h-7 w-7 items-center justify-center rounded-full border border-[#E5E5EA] bg-[#F5F5F7] text-[#1D1D1F] transition-colors hover:border-[#00752E] hover:bg-[#00752E] hover:text-white cursor-pointer disabled:opacity-50"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {isLockedOtherGroup && (
                      <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-white/60 px-4 text-center backdrop-blur-[2px]">
                        <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-[#E5E5EA] bg-white/95 text-[#6E6E73] shadow-2xs">
                          <Lock className="h-4 w-4" />
                        </div>
                        <p className="mt-2.5 text-xs font-bold text-[#1D1D1F]">
                          {c.otherGroupFileTitle}
                        </p>
                        <p className="mt-0.5 max-w-[210px] text-[10px] leading-relaxed text-[#6E6E73]">
                          {c.otherGroupFileDesc}
                        </p>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            /* LIST VIEW */
            <div className="divide-y divide-[#E5E5EA] overflow-hidden rounded-2xl border border-[#E5E5EA] bg-white">
              {filteredModuleResources.map((res) => {
                const activeVerNum = selectedVersions[res.id] ?? res.version_courante;
                const activeVer =
                  res.versions.find((v) => v.numero_version === activeVerNum) ??
                  res.versions[0];
                const isDownloading = downloadingId === res.id;
                const isLockedOtherGroup = isStudent && !res.enrolled;

                return (
                  <div
                    key={res.id}
                    role={isLockedOtherGroup ? undefined : 'button'}
                    tabIndex={isLockedOtherGroup ? undefined : 0}
                    onClick={
                      isLockedOtherGroup
                        ? undefined
                        : () => setPreviewState({ resourceId: res.id, initialTab: 'info' })
                    }
                    onKeyDown={
                      isLockedOtherGroup
                        ? undefined
                        : (e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setPreviewState({ resourceId: res.id, initialTab: 'info' });
                            }
                          }
                    }
                    className={`group relative overflow-hidden px-4 py-3 transition-colors ${
                      isLockedOtherGroup
                        ? 'cursor-not-allowed'
                        : 'hover:bg-[#FBFBFD] cursor-pointer'
                    }`}
                  >
                    <div
                      aria-hidden={isLockedOtherGroup}
                      className={`flex items-center justify-between gap-3 ${
                        isLockedOtherGroup
                          ? 'pointer-events-none select-none blur-[2.5px] opacity-50'
                          : ''
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] text-[#1D1D1F] group-hover:border-[#00752E]/30 group-hover:bg-[#EAF6EE] group-hover:text-[#00752E]">
                          <FileTypeGlyph
                            mimeType={activeVer?.fichier_mime}
                            fileName={activeVer?.fichier_nom}
                            className="h-4 w-4"
                          />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-sm font-semibold text-[#1D1D1F] group-hover:text-[#00752E]">
                              {res.titre}
                            </span>
                            <span
                              className={`rounded-full border px-2 py-0.2 text-[10px] font-semibold ${getCategoryPillClasses(
                                res.type_ressource
                              )}`}
                            >
                              {getResourceCategoryLabel(res.type_ressource, lang)}
                            </span>
                            <span className="rounded-full bg-[#F5F5F7] px-2 py-0.2 font-mono text-[10px] font-semibold text-[#6E6E73]">
                              v{activeVerNum}
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#6E6E73]">
                            {activeVer?.fichier_nom && (
                              <span className="truncate font-mono max-w-[220px]">
                                {activeVer.fichier_nom}
                              </span>
                            )}
                            <span className="font-mono">
                              {formatBytes(activeVer?.taille_octets)}
                            </span>
                            <span className="hidden font-mono sm:inline">
                              {formatShortDate(
                                activeVer?.created_at || res.created_at,
                                lang
                              )}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {!isStudent && (
                          <span className="hidden items-center gap-1 rounded-full bg-[#EAF6EE] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#00752E] md:inline-flex">
                            <Eye className="h-3 w-3" />
                            {res.taux_visualisation_pct ?? 0}%
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPreviewState({
                              resourceId: res.id,
                              initialTab: 'comments',
                            });
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-[#E5E5EA] bg-white px-2.5 py-1 font-mono text-[10px] font-semibold text-[#6E6E73] hover:border-[#00752E]/40 hover:text-[#00752E] cursor-pointer"
                        >
                          <MessageSquare className="h-3 w-3" />
                          <span>{res.nombre_commentaires ?? 0}</span>
                        </button>

                        <button
                          type="button"
                          disabled={isDownloading}
                          onClick={(e) => void handleQuickDownload(e, res)}
                          title={c.downloadBtn}
                          className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E5E5EA] bg-[#F5F5F7] text-[#1D1D1F] transition-colors hover:border-[#00752E] hover:bg-[#00752E] hover:text-white cursor-pointer disabled:opacity-50"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>

                        <ChevronRight className="h-4 w-4 text-[#6E6E73] transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
                      </div>
                    </div>

                    {isLockedOtherGroup && (
                      <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/60 px-4 backdrop-blur-[2px]">
                        <span className="inline-flex items-center gap-2 rounded-full border border-[#E5E5EA] bg-white/95 px-3.5 py-1.5 text-xs font-semibold text-[#1D1D1F] shadow-2xs">
                          <Lock className="h-3.5 w-3.5 text-[#6E6E73]" />
                          <span>{c.otherGroupFileTitle}</span>
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </motion.div>
      )}

      {/* Centered Icon-Driven Publish Resource Modal */}
      <AnimatePresence>
        {canCreate && showCreateModal && (
          <PublishResourceModal
            lang={lang}
            modules={classroomModules}
            initialModuleId={selectedModuleId}
            onSuccess={async () => {
              setActionSuccess(c.createSuccess);
              await fetchResources();
            }}
            onClose={() => setShowCreateModal(false)}
          />
        )}
      </AnimatePresence>

      {/* Apple-Minimalist QuickLook File Preview Modal */}
      <AnimatePresence>
        {previewResource && previewState && (
          <FilePreviewModal
            key={previewResource.id}
            resource={previewResource}
            lang={lang}
            effectiveRole={effectiveRole}
            isStudent={isStudent}
            canAppendVersion={canAppendVersion(previewResource)}
            initialVersion={
              selectedVersions[previewResource.id] ?? previewResource.version_courante
            }
            initialTab={previewState.initialTab}
            onVersionChange={(resId, ver) =>
              setSelectedVersions((prev) => ({ ...prev, [resId]: ver }))
            }
            onRefreshResources={fetchResources}
            onClose={() => setPreviewState(null)}
          />
        )}
      </AnimatePresence>
    </section>
  );
}
