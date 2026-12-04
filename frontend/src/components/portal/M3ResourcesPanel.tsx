'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileKey2,
  FilePlus2,
  FileText,
  Layers,
  Lock,
  MessageSquare,
  RefreshCw,
  Reply,
  Send,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  Upload,
} from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { Lang } from '@/i18n/dictionaries';
import { ApiError, apiDownloadBlob, apiRequest } from '@/lib/api';
import { accessFor, permissionsFor } from '@/lib/rbac';
import { StatusBadge } from '@/components/ui/StatusBadge';

export interface M3ResourcesPanelProps {
  userId?: string;
  userRole?: string;
}

interface ResourceVersionItem {
  id: string;
  numero_version: number;
  fichier_nom: string;
  fichier_mime: string | null;
  taille_octets: number | null;
  note_version: string | null;
  created_at?: string;
}

interface ResourceItem {
  id: string;
  module_id: string;
  module_code: string | null;
  module_nom: string | null;
  enseignant_id: string;
  enseignant_nom: string | null;
  titre: string;
  description: string | null;
  type_ressource: string;
  version_courante: number;
  nombre_telechargements: number;
  nombre_vues_uniques?: number;
  total_etudiants_inscrits?: number;
  taux_visualisation_pct?: number;
  nombre_commentaires?: number;
  enrolled: boolean;
  protectedDownloadEndpoint: string;
  versions: ResourceVersionItem[];
}

interface ResourceCommentItem {
  id: string;
  ressource_id: string;
  parent_id: string | null;
  auteur_id: string;
  auteur_nom: string;
  auteur_role: string | null;
  is_teacher: boolean;
  contenu: string;
  created_at: string;
}

interface ResourceCommentsResponse {
  count: number;
  comments: ResourceCommentItem[];
}

interface ResourcesListResponse {
  count: number;
  resources: ResourceItem[];
}

interface DownloadSignedResponse {
  signedUrl: string;
  expiresInSeconds: number;
  ressource: {
    id: string;
    titre: string;
    module_id: string;
    version_courante: number;
  };
  version: {
    numero_version: number;
    fichier_nom: string;
    fichier_mime?: string | null;
    taille_octets?: number | null;
  };
}

interface EdtMetaModule {
  id: string;
  code: string;
  nom?: string;
  intitule?: string;
}

interface EdtMetaResponse {
  modules?: EdtMetaModule[];
}

type NormalizedRole =
  | 'A1_ETUDIANT'
  | 'A2_ENSEIGNANT'
  | 'A3_ATS'
  | 'N1_CHEF_DEPT'
  | 'N2_DOYEN'
  | 'N3_RECTORAT';

function normalizeRole(raw?: string | null): NormalizedRole {
  const val = (raw || '').trim().toUpperCase();
  if (val === 'N1' || val === 'N1_CHEF_DEPT') return 'N1_CHEF_DEPT';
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

function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return 'PDF';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatShortDate(iso?: string | null, lang: Lang = 'fr'): string {
  if (!iso) return '—';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return iso;
  const locale = lang === 'ar' ? 'ar-DZ' : lang === 'en' ? 'en-GB' : 'fr-FR';
  return new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(ts));
}

const COPY: Record<
  Lang,
  {
    badge: string;
    heading: string;
    subheading: string;
    securityNote: string;
    refresh: string;
    publishBtn: string;
    cancel: string;
    allModules: string;
    enrolledBadge: string;
    unenrolledBadge: string;
    privateBucketBadge: string;
    teacherLabel: string;
    downloadsLabel: string;
    versionLabel: string;
    downloadBtn: string;
    requestingBtn: string;
    newVersionBtn: string;
    signedSuccessTitle: string;
    signedExpiresIn: string;
    forbiddenTitle: string;
    forbiddenCode: string;
    forbiddenHint: string;
    errorGeneric: string;
    emptyState: string;
    loading: string;
    createTitle: string;
  readOnlyNotice: string;
    moduleField: string;
    titleField: string;
    titlePlaceholder: string;
    typeField: string;
    descField: string;
    descPlaceholder: string;
    noteField: string;
    notePlaceholder: string;
    fileField: string;
    fileOptionalHint: string;
    submitCreate: string;
    submitting: string;
    createSuccess: string;
    versionFormTitle: string;
    versionNotePlaceholder: string;
    submitVersion: string;
    versionSuccess: string;
  }
> = {
  ar: {
    badge: 'M3 · الموارد المحمية',
    heading: 'مستودع الموارد البيداغوجية المحمية',
    subheading:
      'تخزين خاص بدون روابط عامة — يتم توليد روابط موقّعة صالحة لـ 60 ثانية بعد التحقق من تسجيل الطالب في المقياس.',
    securityNote: 'حاوية خاصة · لا توجد روابط عامة مكشوفة',
    refresh: 'تحديث',
    publishBtn: 'نشر مورد جديد',
    cancel: 'إلغاء',
    allModules: 'كل المقاييس',
    enrolledBadge: 'مسجّل في المقياس',
    unenrolledBadge: 'غير مسجّل · محظور 403',
    privateBucketBadge: 'تخزين خاص مؤمّن',
    teacherLabel: 'الأستاذ',
    downloadsLabel: 'التحميلات',
    versionLabel: 'الإصدار',
    downloadBtn: 'تحميل (رابط 60 ثا)',
    requestingBtn: 'جاري التوقيع...',
    newVersionBtn: '+ إصدار جديد',
    signedSuccessTitle: 'تم توليد رابط موقّع بنجاح (60 ثانية) وبدأ التحميل',
    signedExpiresIn: 'ينتهي خلال',
    forbiddenTitle: '403 محظور — رفض الوصول للمورد',
    forbiddenCode: '403 Forbidden',
    forbiddenHint:
      'يتحقق الخادم من تسجيلك في المقياس قبل إصدار الرابط الموقّع لمدة 60 ثانية.',
    errorGeneric: 'تعذّر تنفيذ العملية. تأكد من الاتصال بالخادم.',
    emptyState: 'لا توجد موارد متاحة لهذا المقياس حالياً.',
    loading: 'جاري تحميل الموارد المحمية...',
    createTitle: 'نشر مورد بيداغوجي جديد (الإصدار v1)',
    readOnlyNotice:
      'أنت في وضع القراءة فقط: لا يمكنك نشر موارد أو إضافة إصدارات جديدة. النشر متاح للأستاذ فقط.',
    moduleField: 'المقياس',
    titleField: 'عنوان المورد',
    titlePlaceholder: 'مثال: محاضرة 04 — التوافق الموزع',
    typeField: 'النوع',
    descField: 'الوصف',
    descPlaceholder: 'ملخص المحتوى البيداغوجي...',
    noteField: 'ملاحظة الإصدار',
    notePlaceholder: 'الإصدار الأولي',
    fileField: 'الملف (اختياري — يُنشئ الخادم PDF افتراضياً عند عدم الإرفاق)',
    fileOptionalHint: 'PDF أو ملف دراسي (حد أقصى 50 MB)',
    submitCreate: 'نشر المورد المحمي',
    submitting: 'جاري الرفع...',
    createSuccess: 'تم نشر المورد وحفظه في التخزين الخاص بنجاح.',
    versionFormTitle: 'إضافة إصدار محدّث',
    versionNotePlaceholder: 'تحديث التمارين وتصحيح الأخطاء...',
    submitVersion: 'رفع الإصدار الجديد',
    versionSuccess: 'تمت إضافة الإصدار الجديد بنجاح.',
  },
  fr: {
    badge: 'M3 · RESSOURCES PROTÉGÉES',
    heading: 'Dépôt Pédagogique Privé & Versionné',
    subheading:
      'Aucune URL publique exposée — accès délivré par URL signée de 60 secondes après vérification stricte de l’inscription au module.',
    securityNote: 'Bucket privé · Zéro URL publique',
    refresh: 'Actualiser',
    publishBtn: 'Publier une ressource',
    cancel: 'Annuler',
    allModules: 'Tous les modules',
    enrolledBadge: 'Inscrit au module',
    unenrolledBadge: 'Non inscrit · 403',
    privateBucketBadge: 'Stockage privé sécurisé',
    teacherLabel: 'Enseignant',
    downloadsLabel: 'Téléchargements',
    versionLabel: 'Version',
    downloadBtn: 'Télécharger (URL 60s)',
    requestingBtn: 'Signature 60s...',
    newVersionBtn: '+ Nouvelle version',
    signedSuccessTitle: 'URL signée 60s délivrée — téléchargement lancé',
    signedExpiresIn: 'Expire dans',
    forbiddenTitle: '403 Forbidden — Accès refusé par le contrôle d’inscription',
    forbiddenCode: '403 Forbidden',
    forbiddenHint:
      'Le backend vérifie votre inscription au module avant de générer une URL signée de 60s.',
    errorGeneric: 'Impossible de traiter la demande. Vérifiez la connexion API.',
    emptyState: 'Aucune ressource trouvée pour ce filtre.',
    loading: 'Chargement des ressources protégées...',
    createTitle: 'Publier une nouvelle ressource protégée (v1)',
    readOnlyNotice:
      'Mode lecture seule : la publication et l’ajout de versions sont réservés à l’enseignant.',
    moduleField: 'Module',
    titleField: 'Titre',
    titlePlaceholder: 'Ex : Cours 04 — Consensus Distribué',
    typeField: 'Type',
    descField: 'Description',
    descPlaceholder: 'Résumé du support pédagogique...',
    noteField: 'Note de version',
    notePlaceholder: 'Version initiale',
    fileField: 'Fichier (optionnel — un PDF officiel est généré sinon)',
    fileOptionalHint: 'PDF ou document pédagogique (max 50 Mo)',
    submitCreate: 'Publier en stockage privé',
    submitting: 'Téléversement...',
    createSuccess: 'Ressource publiée et chiffrée en bucket privé.',
    versionFormTitle: 'Ajouter une nouvelle version',
    versionNotePlaceholder: 'Correction des exercices TD...',
    submitVersion: 'Publier la version',
    versionSuccess: 'Nouvelle version publiée avec succès.',
  },
  en: {
    badge: 'M3 · PROTECTED RESOURCES',
    heading: 'Private Versioned Course Repository',
    subheading:
      'Zero public bucket URLs — downloads use 60-second Signed URLs issued only after server-side module enrollment verification.',
    securityNote: 'Private Bucket · Zero Public URLs',
    refresh: 'Refresh',
    publishBtn: 'Publish Resource',
    cancel: 'Cancel',
    allModules: 'All Modules',
    enrolledBadge: 'Enrolled',
    unenrolledBadge: 'Not Enrolled · 403',
    privateBucketBadge: 'Private Protected Storage',
    teacherLabel: 'Instructor',
    downloadsLabel: 'Downloads',
    versionLabel: 'Version',
    downloadBtn: 'Download (60s URL)',
    requestingBtn: 'Signing 60s...',
    newVersionBtn: '+ New Version',
    signedSuccessTitle: '60s Signed URL issued — secure download started',
    signedExpiresIn: 'Expires in',
    forbiddenTitle: '403 Forbidden — Module Enrollment Required',
    forbiddenCode: '403 Forbidden',
    forbiddenHint:
      'The backend checks module enrollment before generating a 60-second Signed URL.',
    errorGeneric: 'Unable to complete request. Check API connectivity.',
    emptyState: 'No resources available for this filter.',
    loading: 'Loading protected resources...',
    createTitle: 'Publish New Protected Resource (v1)',
    readOnlyNotice:
      'Read-only mode: publishing and version uploads are reserved to teachers.',
    moduleField: 'Module',
    titleField: 'Title',
    titlePlaceholder: 'e.g. Lecture 04 — Distributed Consensus',
    typeField: 'Type',
    descField: 'Description',
    descPlaceholder: 'Summary of course material...',
    noteField: 'Version note',
    notePlaceholder: 'Initial release',
    fileField: 'File (optional — backend generates a valid PDF if omitted)',
    fileOptionalHint: 'PDF or course file (max 50 MB)',
    submitCreate: 'Publish to Private Bucket',
    submitting: 'Uploading...',
    createSuccess: 'Resource published to private protected storage.',
    versionFormTitle: 'Append New Version',
    versionNotePlaceholder: 'Updated examples and errata...',
    submitVersion: 'Upload New Version',
    versionSuccess: 'New version appended successfully.',
  },
};

export function M3ResourcesPanel({ userId, userRole }: M3ResourcesPanelProps) {
  const { lang } = useLanguage();
  const c = COPY[lang];

  const stored = useMemo(() => readStoredUser(), []);
  const effectiveUserId = userId || stored.id || '';
  const effectiveRole = normalizeRole(userRole || stored.role);
  // Authorship of resources belongs to teachers only (CDC v6): N1/N2/N3 have a
  // read-only access to the resources module.
  const canCreate = permissionsFor(effectiveRole).canManageResources;
  const isReadOnly = accessFor(effectiveRole, 'resources') === 'read';
  const isStudent = effectiveRole === 'A1_ETUDIANT';

  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [modules, setModules] = useState<EdtMetaModule[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [moduleFilter, setModuleFilter] = useState<string>('ALL');

  // Selected version per resource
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

  // Create resource form state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newModuleId, setNewModuleId] = useState('');
  const [newTitre, setNewTitre] = useState('');
  const [newType, setNewType] = useState<'COURS' | 'TD' | 'TP' | 'EXAMEN'>('COURS');
  const [newDesc, setNewDesc] = useState('');
  const [newNote, setNewNote] = useState('');
  const [newFile, setNewFile] = useState<File | null>(null);
  const [creating, setCreating] = useState(false);

  // New version inline form state
  const [versionTargetId, setVersionTargetId] = useState<string | null>(null);
  const [versionNote, setVersionNote] = useState('');
  const [versionFile, setVersionFile] = useState<File | null>(null);
  const [uploadingVersion, setUploadingVersion] = useState(false);

  // R-06: E-learning comments & replies per resource
  const [openCommentsId, setOpenCommentsId] = useState<string | null>(null);
  const [commentsByResource, setCommentsByResource] = useState<
    Record<string, ResourceCommentItem[]>
  >({});
  const [commentsLoadingId, setCommentsLoadingId] = useState<string | null>(null);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [replyTargetByResource, setReplyTargetByResource] = useState<
    Record<string, ResourceCommentItem | null>
  >({});
  const [postingCommentId, setPostingCommentId] = useState<string | null>(null);

  const fetchResources = useCallback(async () => {
    try {
      const data = await apiRequest<ResourcesListResponse>('/resources');
      const list = Array.isArray(data?.resources) ? data.resources : [];
      setResources(list);
      setErrorBanner(null);

      if (canCreate) {
        try {
          const meta = await apiRequest<EdtMetaResponse>('/edt/meta');
          const mods = Array.isArray(meta?.modules) ? meta.modules : [];
          setModules(mods);
          setNewModuleId((prev) => prev || mods[0]?.id || '');
        } catch {
          // Non-fatal: fallback to modules derived from resources
        }
      }
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : c.errorGeneric;
      setErrorBanner(msg);
    } finally {
      setLoading(false);
    }
  }, [canCreate, c.errorGeneric]);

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

  // Reset security banners when role switches
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSignedBanner(null);
      setForbiddenBanner(null);
      setActionSuccess(null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [effectiveRole, effectiveUserId]);

  // Countdown for active 60s Signed URL
  useEffect(() => {
    if (!signedBanner || signedBanner.ttlRemaining <= 0) return;
    const timer = window.setInterval(() => {
      setSignedBanner((prev) =>
        prev && prev.ttlRemaining > 1 ? { ...prev, ttlRemaining: prev.ttlRemaining - 1 } : null
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, [signedBanner]);

  const moduleOptions = useMemo(() => {
    const map = new Map<string, { id: string; code: string; nom: string }>();
    for (const m of modules) {
      map.set(m.id, { id: m.id, code: m.code, nom: m.intitule || m.nom || m.code });
    }
    for (const r of resources) {
      if (!map.has(r.module_id)) {
        map.set(r.module_id, {
          id: r.module_id,
          code: r.module_code || 'MOD',
          nom: r.module_nom || r.module_code || 'Module',
        });
      }
    }
    return Array.from(map.values());
  }, [modules, resources]);

  const filteredResources = useMemo(() => {
    if (moduleFilter === 'ALL') return resources;
    return resources.filter((r) => r.module_id === moduleFilter);
  }, [resources, moduleFilter]);

  async function handleDownload(resource: ResourceItem) {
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

  async function handleCreateResource(e: React.FormEvent) {
    e.preventDefault();
    if (!newModuleId || !newTitre.trim()) return;
    setCreating(true);
    setErrorBanner(null);
    setActionSuccess(null);

    try {
      const formData = new FormData();
      formData.append('module_id', newModuleId);
      formData.append('titre', newTitre.trim());
      formData.append('type_ressource', newType);
      if (newDesc.trim()) formData.append('description', newDesc.trim());
      if (newNote.trim()) formData.append('note_version', newNote.trim());
      if (newFile) formData.append('file', newFile);

      await apiRequest('/resources', {
        method: 'POST',
        body: formData,
      });

      setNewTitre('');
      setNewDesc('');
      setNewNote('');
      setNewFile(null);
      setShowCreateForm(false);
      setActionSuccess(c.createSuccess);
      await fetchResources();
    } catch (err) {
      setErrorBanner(err instanceof ApiError ? err.message : c.errorGeneric);
    } finally {
      setCreating(false);
    }
  }

  async function loadComments(resourceId: string) {
    setCommentsLoadingId(resourceId);
    try {
      const data = await apiRequest<ResourceCommentsResponse>(
        `/resources/${encodeURIComponent(resourceId)}/comments`
      );
      setCommentsByResource((prev) => ({
        ...prev,
        [resourceId]: Array.isArray(data?.comments) ? data.comments : [],
      }));
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setErrorBanner(err.message);
      }
    } finally {
      setCommentsLoadingId(null);
    }
  }

  function handleToggleComments(resource: ResourceItem) {
    if (openCommentsId === resource.id) {
      setOpenCommentsId(null);
      return;
    }
    setOpenCommentsId(resource.id);
    void loadComments(resource.id);
  }

  async function handlePostComment(e: React.FormEvent, resourceId: string) {
    e.preventDefault();
    const content = (commentDrafts[resourceId] ?? '').trim();
    if (!content) return;

    const replyTarget = replyTargetByResource[resourceId] ?? null;
    setPostingCommentId(resourceId);
    setErrorBanner(null);

    try {
      await apiRequest(`/resources/${encodeURIComponent(resourceId)}/comments`, {
        method: 'POST',
        body: JSON.stringify({
          contenu: content,
          parent_id: replyTarget ? replyTarget.id : null,
        }),
      });
      setCommentDrafts((prev) => ({ ...prev, [resourceId]: '' }));
      setReplyTargetByResource((prev) => ({ ...prev, [resourceId]: null }));
      await Promise.all([loadComments(resourceId), fetchResources()]);
    } catch (err) {
      setErrorBanner(err instanceof ApiError ? err.message : c.errorGeneric);
    } finally {
      setPostingCommentId(null);
    }
  }

  async function handleAddVersion(e: React.FormEvent, resourceId: string) {
    e.preventDefault();
    setUploadingVersion(true);
    setErrorBanner(null);
    setActionSuccess(null);

    try {
      const formData = new FormData();
      if (versionNote.trim()) {
        formData.append('note_version', versionNote.trim());
      }
      if (versionFile) {
        formData.append('file', versionFile);
      }

      await apiRequest(`/resources/${encodeURIComponent(resourceId)}/versions`, {
        method: 'POST',
        body: formData,
      });

      setVersionTargetId(null);
      setVersionNote('');
      setVersionFile(null);
      setActionSuccess(c.versionSuccess);
      await fetchResources();
    } catch (err) {
      setErrorBanner(err instanceof ApiError ? err.message : c.errorGeneric);
    } finally {
      setUploadingVersion(false);
    }
  }

  function canAppendVersion(resource: ResourceItem): boolean {
    if (!canCreate) return false;
    if (effectiveRole === 'A2_ENSEIGNANT') {
      return !effectiveUserId || resource.enseignant_id === effectiveUserId;
    }
    return false;
  }

  return (
    <section className="rounded-3xl border border-[#E5E5EA] bg-white p-4 sm:p-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#00752E]">
            <FileKey2 className="h-4 w-4 shrink-0" />
            <span>{c.badge}</span>
          </div>
          <h2 className="mt-1 text-lg font-bold text-[#1D1D1F] sm:text-xl">{c.heading}</h2>
          <p className="mt-0.5 text-xs leading-relaxed text-[#6E6E73] sm:text-sm">
            {c.subheading}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <StatusBadge variant="green" mono icon={<Lock className="h-3 w-3" />}>
            {c.securityNote}
          </StatusBadge>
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
              onClick={() => setShowCreateForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#00752E] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#005C24] cursor-pointer"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              <span>{showCreateForm ? c.cancel : c.publishBtn}</span>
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
        </div>
      )}

      {/* 60s Signed URL Confirmation Banner */}
      {signedBanner && (
        <div
          role="status"
          className="mt-4 flex flex-col gap-2 rounded-2xl border border-[#00752E]/30 bg-[#EAF6EE] p-4 text-[#00752E] sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5 min-w-0">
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
          className="mt-4 flex items-center gap-2 rounded-2xl border border-[#00752E]/25 bg-[#EAF6EE] p-3.5 text-xs font-medium text-[#00752E]"
        >
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>{actionSuccess}</span>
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

      {/* Create Resource Form (A2_ENSEIGNANT / N1_CHEF_DEPT) */}
      {canCreate && showCreateForm && (
        <form
          onSubmit={(e) => void handleCreateResource(e)}
          className="mt-4 rounded-2xl border border-[#00752E]/25 bg-[#F5F5F7] p-4 space-y-3"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-[#1D1D1F]">
            <Upload className="h-4 w-4 text-[#00752E]" />
            <span>{c.createTitle}</span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#1D1D1F]">{c.moduleField}</span>
              <select
                value={newModuleId}
                onChange={(e) => setNewModuleId(e.target.value)}
                required
                className="w-full rounded-xl border border-[#E5E5EA] bg-white px-3 py-2 text-xs text-[#1D1D1F] focus:border-[#00752E] focus:outline-none"
              >
                {moduleOptions.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.code} — {m.nom}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#1D1D1F]">{c.typeField}</span>
              <select
                value={newType}
                onChange={(e) =>
                  setNewType(e.target.value as 'COURS' | 'TD' | 'TP' | 'EXAMEN')
                }
                className="w-full rounded-xl border border-[#E5E5EA] bg-white px-3 py-2 text-xs text-[#1D1D1F] focus:border-[#00752E] focus:outline-none"
              >
                <option value="COURS">COURS</option>
                <option value="TD">TD</option>
                <option value="TP">TP</option>
                <option value="EXAMEN">EXAMEN</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#1D1D1F]">{c.titleField}</span>
              <input
                type="text"
                value={newTitre}
                onChange={(e) => setNewTitre(e.target.value)}
                placeholder={c.titlePlaceholder}
                required
                className="w-full rounded-xl border border-[#E5E5EA] bg-white px-3 py-2 text-xs text-[#1D1D1F] placeholder:text-[#6E6E73] focus:border-[#00752E] focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#1D1D1F]">{c.noteField}</span>
              <input
                type="text"
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                placeholder={c.notePlaceholder}
                className="w-full rounded-xl border border-[#E5E5EA] bg-white px-3 py-2 text-xs text-[#1D1D1F] placeholder:text-[#6E6E73] focus:border-[#00752E] focus:outline-none"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#1D1D1F]">{c.descField}</span>
            <textarea
              rows={2}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder={c.descPlaceholder}
              className="w-full rounded-xl border border-[#E5E5EA] bg-white px-3 py-2 text-xs text-[#1D1D1F] placeholder:text-[#6E6E73] focus:border-[#00752E] focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#1D1D1F]">{c.fileField}</span>
            <input
              type="file"
              onChange={(e) => setNewFile(e.target.files?.[0] ?? null)}
              className="block w-full rounded-xl border border-dashed border-[#E5E5EA] bg-white px-3 py-2 text-xs text-[#6E6E73] file:me-3 file:rounded-full file:border-0 file:bg-[#EAF6EE] file:px-3 file:py-1 file:text-xs file:font-semibold file:text-[#00752E]"
            />
            <span className="block text-[11px] text-[#6E6E73]">{c.fileOptionalHint}</span>
          </label>

          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="rounded-full border border-[#E5E5EA] bg-white px-4 py-1.5 text-xs font-medium text-[#6E6E73] hover:text-[#1D1D1F] cursor-pointer"
            >
              {c.cancel}
            </button>
            <button
              type="submit"
              disabled={creating || !newTitre.trim() || !newModuleId}
              className="rounded-full bg-[#00752E] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#005C24] cursor-pointer disabled:opacity-60"
            >
              {creating ? c.submitting : c.submitCreate}
            </button>
          </div>
        </form>
      )}

      {/* Module Filter Strip */}
      <div className="mt-5 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => setModuleFilter('ALL')}
          className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
            moduleFilter === 'ALL'
              ? 'border-[#00752E] bg-[#00752E] text-white'
              : 'border-[#E5E5EA] bg-[#F5F5F7] text-[#1D1D1F] hover:bg-white'
          }`}
        >
          {c.allModules} ({resources.length})
        </button>
        {moduleOptions.map((mod) => (
          <button
            key={mod.id}
            type="button"
            onClick={() => setModuleFilter(mod.id)}
            className={`shrink-0 rounded-full border px-3 py-1 font-mono text-xs font-medium transition-colors cursor-pointer ${
              moduleFilter === mod.id
                ? 'border-[#00752E] bg-[#00752E] text-white'
                : 'border-[#E5E5EA] bg-[#F5F5F7] text-[#1D1D1F] hover:bg-white'
            }`}
          >
            {mod.code}
          </button>
        ))}
      </div>

      {/* Resource Cards */}
      <div className="mt-4 space-y-3">
        {loading ? (
          <div className="rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-6 text-center text-xs text-[#6E6E73]">
            {c.loading}
          </div>
        ) : filteredResources.length === 0 ? (
          <div className="rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-6 text-center text-xs text-[#6E6E73]">
            {c.emptyState}
          </div>
        ) : (
          filteredResources.map((res) => {
            const activeVersionNum = selectedVersions[res.id] ?? res.version_courante;
            const activeVersion =
              res.versions.find((v) => v.numero_version === activeVersionNum) ??
              res.versions[0];
            const isDownloading = downloadingId === res.id;
            const isAddingVersion = versionTargetId === res.id;

            return (
              <article
                key={res.id}
                className={`rounded-2xl border p-4 transition-colors ${
                  isStudent && !res.enrolled
                    ? 'border-[#DC220B]/25 bg-[#FBFBFD]'
                    : 'border-[#E5E5EA] bg-[#F5F5F7]'
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-[#1D1D1F] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                        {res.module_code || 'MOD'}
                      </span>
                      <span className="rounded-full border border-[#E5E5EA] bg-white px-2 py-0.5 font-mono text-[10px] font-medium text-[#6E6E73]">
                        {res.type_ressource}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF6EE] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#00752E]">
                        <Layers className="h-3 w-3" />
                        v{res.version_courante}
                      </span>
                      {isStudent ? (
                        <StatusBadge variant={res.enrolled ? 'green' : 'red'}>
                          {res.enrolled ? c.enrolledBadge : c.unenrolledBadge}
                        </StatusBadge>
                      ) : (
                        <StatusBadge variant="green" icon={<Lock className="h-3 w-3" />}>
                          {c.privateBucketBadge}
                        </StatusBadge>
                      )}
                    </div>

                    <h3 className="text-sm font-bold text-[#1D1D1F] sm:text-base">
                      {res.titre}
                    </h3>

                    {res.description && (
                      <p className="text-xs leading-relaxed text-[#6E6E73]">
                        {res.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#6E6E73]">
                      {res.module_nom && <span>{res.module_nom}</span>}
                      {res.enseignant_nom && (
                        <span>
                          {c.teacherLabel}: <strong className="text-[#1D1D1F]">{res.enseignant_nom}</strong>
                        </span>
                      )}
                      <span className="font-mono">
                        {c.downloadsLabel}: {res.nombre_telechargements}
                      </span>
                      {!isStudent && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF6EE] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#00752E]">
                          <Eye className="h-3 w-3" />
                          <span>
                            {lang === 'ar'
                              ? `نسبة المشاهدة: ${res.taux_visualisation_pct ?? 0}% (${res.nombre_vues_uniques ?? 0}/${res.total_etudiants_inscrits ?? 0})`
                              : lang === 'fr'
                                ? `Vues: ${res.taux_visualisation_pct ?? 0}% (${res.nombre_vues_uniques ?? 0}/${res.total_etudiants_inscrits ?? 0})`
                                : `View rate: ${res.taux_visualisation_pct ?? 0}% (${res.nombre_vues_uniques ?? 0}/${res.total_etudiants_inscrits ?? 0})`}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Version & Download Actions */}
                  <div className="flex flex-col gap-2 sm:items-end shrink-0">
                    {res.versions.length > 0 && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-medium text-[#6E6E73]">
                          {c.versionLabel}:
                        </span>
                        <select
                          aria-label={`${c.versionLabel} — ${res.titre}`}
                          value={activeVersionNum}
                          onChange={(e) =>
                            setSelectedVersions((prev) => ({
                              ...prev,
                              [res.id]: Number(e.target.value),
                            }))
                          }
                          className="rounded-lg border border-[#E5E5EA] bg-white px-2 py-1 font-mono text-xs text-[#1D1D1F] focus:border-[#00752E] focus:outline-none"
                        >
                          {res.versions.map((v) => (
                            <option key={v.id} value={v.numero_version}>
                              v{v.numero_version} · {formatBytes(v.taille_octets)}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isDownloading}
                        onClick={() => void handleDownload(res)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
                          isStudent && !res.enrolled
                            ? 'border border-[#DC220B]/35 bg-white text-[#DC220B] hover:bg-[#FDECEB]'
                            : 'bg-[#00752E] text-white hover:bg-[#005C24]'
                        }`}
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>{isDownloading ? c.requestingBtn : c.downloadBtn}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleComments(res)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                          openCommentsId === res.id
                            ? 'border-[#00752E] bg-[#EAF6EE] text-[#00752E]'
                            : 'border-[#E5E5EA] bg-white text-[#1D1D1F] hover:border-[#00752E]/40'
                        }`}
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        <span>
                          {lang === 'ar'
                            ? 'التعليقات'
                            : lang === 'fr'
                              ? 'Commentaires'
                              : 'Comments'}
                        </span>
                        <span className="rounded-full bg-[#F5F5F7] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#1D1D1F]">
                          {res.nombre_commentaires ?? 0}
                        </span>
                      </button>

                      {canAppendVersion(res) && (
                        <button
                          type="button"
                          onClick={() => {
                            setVersionTargetId(isAddingVersion ? null : res.id);
                            setVersionNote('');
                            setVersionFile(null);
                          }}
                          className="rounded-full border border-[#E5E5EA] bg-white px-3 py-2 text-xs font-medium text-[#1D1D1F] transition-colors hover:border-[#00752E]/40 hover:bg-[#EAF6EE] cursor-pointer"
                        >
                          {isAddingVersion ? c.cancel : c.newVersionBtn}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Selected Version Metadata Strip */}
                {activeVersion && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E5EA] bg-white px-3 py-2 text-[11px] text-[#6E6E73]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <FileText className="h-3.5 w-3.5 shrink-0 text-[#00752E]" />
                      <span className="truncate font-mono font-medium text-[#1D1D1F]">
                        {activeVersion.fichier_nom}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {activeVersion.note_version && (
                        <span className="truncate max-w-[240px]">
                          {activeVersion.note_version}
                        </span>
                      )}
                      <span className="font-mono">
                        {formatShortDate(activeVersion.created_at, lang)}
                      </span>
                    </div>
                  </div>
                )}

                {/* Inline New Version Form */}
                {isAddingVersion && (
                  <form
                    onSubmit={(e) => void handleAddVersion(e, res.id)}
                    className="mt-3 rounded-xl border border-[#00752E]/25 bg-white p-3 space-y-2.5"
                  >
                    <div className="text-xs font-bold text-[#1D1D1F]">
                      {c.versionFormTitle} — v{res.version_courante + 1}
                    </div>
                    <input
                      type="text"
                      value={versionNote}
                      onChange={(e) => setVersionNote(e.target.value)}
                      placeholder={c.versionNotePlaceholder}
                      className="w-full rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] px-3 py-1.5 text-xs text-[#1D1D1F] placeholder:text-[#6E6E73] focus:border-[#00752E] focus:outline-none"
                    />
                    <input
                      type="file"
                      onChange={(e) => setVersionFile(e.target.files?.[0] ?? null)}
                      className="block w-full rounded-xl border border-dashed border-[#E5E5EA] bg-[#FBFBFD] px-3 py-1.5 text-xs text-[#6E6E73] file:me-3 file:rounded-full file:border-0 file:bg-[#EAF6EE] file:px-3 file:py-1 file:text-xs file:font-semibold file:text-[#00752E]"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setVersionTargetId(null)}
                        className="rounded-full border border-[#E5E5EA] px-3 py-1 text-xs font-medium text-[#6E6E73] cursor-pointer"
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

                {/* R-06: E-learning Threaded Comments & Replies */}
                {openCommentsId === res.id && (
                  <div className="mt-3 rounded-xl border border-[#E5E5EA] bg-white p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#1D1D1F]">
                        <MessageSquare className="h-3.5 w-3.5 text-[#00752E]" />
                        <span>
                          {lang === 'ar'
                            ? 'النقاش والأسئلة حول الملف (e-Learning)'
                            : lang === 'fr'
                              ? 'Questions & Réponses sur la ressource'
                              : 'Resource Q&A & Discussion'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void loadComments(res.id)}
                        className="text-[11px] font-medium text-[#6E6E73] hover:text-[#00752E] cursor-pointer"
                      >
                        {c.refresh}
                      </button>
                    </div>

                    {commentsLoadingId === res.id ? (
                      <div className="py-3 text-center text-xs text-[#6E6E73]">{c.loading}</div>
                    ) : (() => {
                      const allComments = commentsByResource[res.id] ?? [];
                      const rootComments = allComments.filter((cm) => !cm.parent_id);
                      const repliesByParent = new Map<string, ResourceCommentItem[]>();
                      for (const cm of allComments) {
                        if (cm.parent_id) {
                          const list = repliesByParent.get(cm.parent_id) ?? [];
                          list.push(cm);
                          repliesByParent.set(cm.parent_id, list);
                        }
                      }
                      const canPostComment =
                        effectiveRole === 'A2_ENSEIGNANT' || (isStudent && res.enrolled);
                      const replyTarget = replyTargetByResource[res.id] ?? null;

                      return (
                        <>
                          {rootComments.length === 0 ? (
                            <div className="rounded-lg bg-[#F5F5F7] px-3 py-2.5 text-xs text-[#6E6E73]">
                              {lang === 'ar'
                                ? 'لا توجد تعليقات بعد. ابدأ بطرح سؤال أو ملاحظة حول هذا الملف.'
                                : lang === 'fr'
                                  ? 'Aucun commentaire pour le moment. Posez une question sur ce support.'
                                  : 'No comments yet. Start by asking a question about this file.'}
                            </div>
                          ) : (
                            <div className="space-y-2.5">
                              {rootComments.map((root) => {
                                const replies = repliesByParent.get(root.id) ?? [];
                                return (
                                  <div
                                    key={root.id}
                                    className="rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] p-3 space-y-2"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div className="flex items-center gap-1.5 text-xs">
                                        <span className="font-bold text-[#1D1D1F]">
                                          {root.auteur_nom}
                                        </span>
                                        <span
                                          className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                                            root.is_teacher
                                              ? 'bg-[#EAF6EE] text-[#00752E]'
                                              : 'bg-[#F5F5F7] text-[#6E6E73]'
                                          }`}
                                        >
                                          {root.is_teacher
                                            ? lang === 'ar'
                                              ? 'أستاذ'
                                              : lang === 'fr'
                                                ? 'Enseignant'
                                                : 'Teacher'
                                            : lang === 'ar'
                                              ? 'طالب'
                                              : lang === 'fr'
                                                ? 'Étudiant'
                                                : 'Student'}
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
                                          setReplyTargetByResource((prev) => ({
                                            ...prev,
                                            [res.id]:
                                              replyTarget?.id === root.id ? null : root,
                                          }))
                                        }
                                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#00752E] hover:underline cursor-pointer"
                                      >
                                        <Reply className="h-3 w-3" />
                                        <span>
                                          {lang === 'ar'
                                            ? 'رد'
                                            : lang === 'fr'
                                              ? 'Répondre'
                                              : 'Reply'}
                                        </span>
                                      </button>
                                    )}

                                    {replies.length > 0 && (
                                      <div className="mt-2 space-y-2 border-s-2 border-[#00752E]/30 ps-3">
                                        {replies.map((rep) => (
                                          <div
                                            key={rep.id}
                                            className="rounded-lg border border-[#E5E5EA] bg-white p-2.5 space-y-1"
                                          >
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                              <div className="flex items-center gap-1.5 text-[11px]">
                                                <span className="font-bold text-[#1D1D1F]">
                                                  {rep.auteur_nom}
                                                </span>
                                                <span
                                                  className={`rounded-full px-1.5 py-0.5 font-mono text-[9px] font-semibold ${
                                                    rep.is_teacher
                                                      ? 'bg-[#EAF6EE] text-[#00752E]'
                                                      : 'bg-[#F5F5F7] text-[#6E6E73]'
                                                  }`}
                                                >
                                                  {rep.is_teacher
                                                    ? lang === 'ar'
                                                      ? 'أستاذ'
                                                      : lang === 'fr'
                                                        ? 'Enseignant'
                                                        : 'Teacher'
                                                    : lang === 'ar'
                                                      ? 'طالب'
                                                      : lang === 'fr'
                                                        ? 'Étudiant'
                                                        : 'Student'}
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
                            <form
                              onSubmit={(e) => void handlePostComment(e, res.id)}
                              className="space-y-2 pt-1"
                            >
                              {replyTarget && (
                                <div className="flex items-center justify-between rounded-lg bg-[#EAF6EE] px-2.5 py-1.5 text-[11px] text-[#00752E]">
                                  <span className="truncate">
                                    {lang === 'ar'
                                      ? `الرد على ${replyTarget.auteur_nom}: "${replyTarget.contenu.slice(0, 60)}"`
                                      : lang === 'fr'
                                        ? `Réponse à ${replyTarget.auteur_nom} : "${replyTarget.contenu.slice(0, 60)}"`
                                        : `Replying to ${replyTarget.auteur_nom}: "${replyTarget.contenu.slice(0, 60)}"`}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setReplyTargetByResource((prev) => ({
                                        ...prev,
                                        [res.id]: null,
                                      }))
                                    }
                                    className="ms-2 font-bold cursor-pointer"
                                  >
                                    ×
                                  </button>
                                </div>
                              )}
                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  value={commentDrafts[res.id] ?? ''}
                                  onChange={(e) =>
                                    setCommentDrafts((prev) => ({
                                      ...prev,
                                      [res.id]: e.target.value,
                                    }))
                                  }
                                  placeholder={
                                    replyTarget
                                      ? lang === 'ar'
                                        ? 'اكتب ردك هنا...'
                                        : lang === 'fr'
                                          ? 'Écrire votre réponse...'
                                          : 'Write your reply...'
                                      : lang === 'ar'
                                        ? 'اكتب تعليقاً أو سؤالاً حول هذا الملف...'
                                        : lang === 'fr'
                                          ? 'Poser une question ou commenter ce support...'
                                          : 'Ask a question or comment on this file...'
                                  }
                                  className="min-w-0 flex-1 rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] px-3 py-2 text-xs text-[#1D1D1F] placeholder:text-[#6E6E73] focus:border-[#00752E] focus:outline-none"
                                />
                                <button
                                  type="submit"
                                  disabled={
                                    postingCommentId === res.id ||
                                    !(commentDrafts[res.id] ?? '').trim()
                                  }
                                  className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#00752E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#005C24] cursor-pointer disabled:opacity-50"
                                >
                                  <Send className="h-3.5 w-3.5" />
                                  <span>
                                    {lang === 'ar'
                                      ? 'إرسال'
                                      : lang === 'fr'
                                        ? 'Envoyer'
                                        : 'Send'}
                                  </span>
                                </button>
                              </div>
                            </form>
                          ) : isStudent && !res.enrolled ? (
                            <div className="rounded-lg bg-[#FDECEB] px-3 py-2 text-[11px] font-medium text-[#AC1300]">
                              {lang === 'ar'
                                ? 'التعليق متاح فقط للطلبة المسجلين في هذا المقياس.'
                                : lang === 'fr'
                                  ? 'Seuls les étudiants inscrits à ce module peuvent commenter.'
                                  : 'Only students enrolled in this module can comment.'}
                            </div>
                          ) : null}
                        </>
                      );
                    })()}
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
