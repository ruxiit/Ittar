'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  History,
  KeyRound,
  Lock,
  RefreshCw,
  Save,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { Lang } from '@/i18n/dictionaries';
import { ApiError, apiRequest } from '@/lib/api';
import type { DelegatablePermission } from '@/lib/auth';
import { StatusBadge } from '@/components/ui/StatusBadge';

interface CatalogItem {
  key: DelegatablePermission;
  category: 'governance' | 'pedagogy' | 'monitoring' | 'restricted';
  heldByN2: boolean;
  delegableByN2: boolean;
  heldByRoles: string[];
  nonDelegableReason: string | null;
  label: Record<Lang, string>;
  description: Record<Lang, string>;
}

interface R2TargetUser {
  id: string;
  email: string;
  nom_complet: string;
  matricule: string | null;
  faculte_id: string | null;
  delegatedPermissions: DelegatablePermission[];
}

interface TraceabilityItem {
  id: string;
  action: string;
  entite_type: string;
  entite_id: string | null;
  acteur_nom: string | null;
  acteur_role: string | null;
  via_delegation: boolean;
  delegated_from_nom: string | null;
  motif: string | null;
  created_at: string;
}

interface DelegationsApiResponse {
  catalog: CatalogItem[];
  r2Users: R2TargetUser[];
  primaryTarget: R2TargetUser | null;
  delegatedPermissions: DelegatablePermission[];
  recentTraceability: TraceabilityItem[];
}

interface DelegationPanelProps {
  onDataChanged?: () => void;
}

const COPY: Record<
  Lang,
  {
    badge: string;
    heading: string;
    subheading: string;
    targetLabel: string;
    activeCountLabel: (active: number, total: number) => string;
    grantAllBtn: string;
    revokeAllBtn: string;
    saveBtn: string;
    savingBtn: string;
    refreshBtn: string;
    motifLabel: string;
    motifPlaceholder: string;
    delegableTitle: string;
    delegableHint: string;
    restrictedTitle: string;
    restrictedHint: string;
    heldBadge: string;
    lockedBadge: string;
    zeroNotice: string;
    traceTitle: string;
    traceSubtitle: string;
    traceEmpty: string;
    viaDelegationTag: (fromName: string) => string;
    savedSuccess: (count: number) => string;
    loadError: string;
    saveError: string;
  }
> = {
  ar: {
    badge: 'N2 → R2 · تفويض الصلاحيات البيداغوجية',
    heading: 'تفويض صلاحيات العميد (N2) إلى النائب البيداغوجي (R2)',
    subheading:
      'يبدأ الدور R2 بصفر صلاحيات. يمكنك تفعيل أو إلغاء أي صلاحية بشرط أن يمتلكها N2 فعلياً، مع تتبّع دقيق لمن قام بكل إجراء.',
    targetLabel: 'الحساب المفوَّض إليه (R2)',
    activeCountLabel: (a, t) => `${a} / ${t} صلاحية مفعّلة`,
    grantAllBtn: 'تفويض جميع صلاحيات N2 المتاحة',
    revokeAllBtn: 'سحب الكل (0 صلاحية)',
    saveBtn: 'حفظ التفويض',
    savingBtn: 'جاري الحفظ...',
    refreshBtn: 'تحديث',
    motifLabel: 'تعليل أو ملاحظة التفويض (اختياري)',
    motifPlaceholder: 'مثال: تفويض متابعة الإقصاءات وتوزيع القاعات للفصل السداسي...',
    delegableTitle: 'صلاحيات يمتلكها N2 (قابلة للتفويض إلى R2)',
    delegableHint: 'حرّك زر التبديل لمنح أو سحب كل صلاحية.',
    restrictedTitle: 'صلاحيات مقفلة (الشرط غير متحقق أو محجوزة لـ N2 / N3)',
    restrictedHint:
      'لا يمكن لـ N2 تفويض صلاحية لا يمتلكها (مثل N1 أو N3)، كما يبقى سجل التدقيق الإداري حصرياً لـ N2 و N3.',
    heldBadge: 'مملوكة لـ N2 · قابلة للتفويض',
    lockedBadge: 'مقفلة · غير قابلة للتفويض',
    zeroNotice:
      'حالياً لدى R2 صفر صلاحيات — لن يتمكن من تنفيذ أو فتح أي وحدة حتى تفوّض له صلاحية واحدة على الأقل.',
    traceTitle: 'سجل تتبّع من قام بالفعل (Traçabilité N2 → R2)',
    traceSubtitle: 'يُسجَّل كل تغيير في التفويض وكل عملية نفّذها R2 مع ذكر المفوِّض N2.',
    traceEmpty: 'لا توجد عمليات مفوّضة مسجلة بعد.',
    viaDelegationTag: (from) => `بتفويض من ${from}`,
    savedSuccess: (n) => `تم حفظ تفويض R2 بنجاح (${n} صلاحية نشطة).`,
    loadError: 'تعذر تحميل إعدادات التفويض.',
    saveError: 'تعذر حفظ تفويض الصلاحيات.',
  },
  fr: {
    badge: 'N2 → R2 · DÉLÉGATION DES DROITS',
    heading: 'Délégation N2 vers l’Adjoint chargé de la pédagogie (R2)',
    subheading:
      'R2 démarre avec 0 permission. Activez via les interrupteurs tout ou partie des droits détenus par N2, avec traçabilité complète de qui a agi.',
    targetLabel: 'Compte délégué cible (R2)',
    activeCountLabel: (a, t) => `${a} / ${t} permission(s) active(s)`,
    grantAllBtn: 'Tout déléguer (droits N2)',
    revokeAllBtn: 'Tout révoquer (0 droit)',
    saveBtn: 'Enregistrer la délégation',
    savingBtn: 'Enregistrement...',
    refreshBtn: 'Actualiser',
    motifLabel: 'Motif / périmètre de délégation (optionnel)',
    motifPlaceholder: 'Ex: Délégation de la validation des exclusions et allocation des amphis...',
    delegableTitle: 'Permissions détenues par N2 (délégables à R2)',
    delegableHint: 'Utilisez chaque curseur (slider switch) pour activer ou retirer le droit.',
    restrictedTitle: 'Permissions verrouillées (condition non remplie ou réservées N2/N3)',
    restrictedHint:
      'N2 ne peut déléguer que les droits qu’il possède lui-même ; le Journal Admin reste strictement réservé à N2 et N3.',
    heldBadge: 'Détenue par N2 · Délégable',
    lockedBadge: 'Verrouillée · Non délégable',
    zeroNotice:
      'R2 dispose actuellement de 0 permission : son espace reste bloqué tant qu’aucun droit n’est activé ci-dessous.',
    traceTitle: 'Traçabilité des délégations et actions R2',
    traceSubtitle: 'Chaque octroi/retrait et chaque action exécutée par R2 sont tracés avec son identité.',
    traceEmpty: 'Aucune action déléguée enregistrée pour le moment.',
    viaDelegationTag: (from) => `Par délégation de ${from}`,
    savedSuccess: (n) => `Délégation R2 enregistrée (${n} permission(s) active(s)).`,
    loadError: 'Impossible de charger les délégations.',
    saveError: 'Erreur lors de la sauvegarde de la délégation.',
  },
  en: {
    badge: 'N2 → R2 · PERMISSION DELEGATION',
    heading: 'Delegate N2 Rights to Pedagogy Deputy (R2)',
    subheading:
      'R2 starts with 0 permissions. Toggle any permission that N2 holds to grant it to R2 with full actor traceability.',
    targetLabel: 'Target Deputy Account (R2)',
    activeCountLabel: (a, t) => `${a} / ${t} permission(s) active`,
    grantAllBtn: 'Grant All Held N2 Rights',
    revokeAllBtn: 'Revoke All (0 Rights)',
    saveBtn: 'Save Delegation',
    savingBtn: 'Saving...',
    refreshBtn: 'Refresh',
    motifLabel: 'Delegation reason / scope (optional)',
    motifPlaceholder: 'e.g. Delegate exclusion approvals and room allocation...',
    delegableTitle: 'Permissions Held by N2 (Delegable to R2)',
    delegableHint: 'Toggle each slider switch to grant or revoke that capability.',
    restrictedTitle: 'Locked Permissions (Condition Not Met or N2/N3 Only)',
    restrictedHint:
      'N2 can only delegate permissions it holds, and Admin Audit Log remains strictly locked to N2 and N3.',
    heldBadge: 'Held by N2 · Delegable',
    lockedBadge: 'Locked · Non-delegable',
    zeroNotice:
      'R2 currently has 0 permissions: all modules remain locked until at least one permission is enabled below.',
    traceTitle: 'Traceability Log (Who Acted via N2 → R2 Delegation)',
    traceSubtitle: 'Tracks permission grants/revocations and every action executed by R2.',
    traceEmpty: 'No delegated activity recorded yet.',
    viaDelegationTag: (from) => `Delegated by ${from}`,
    savedSuccess: (n) => `R2 delegation saved (${n} active permission(s)).`,
    loadError: 'Unable to load delegation settings.',
    saveError: 'Failed to save R2 delegation.',
  },
};

export function DelegationPanel({ onDataChanged }: DelegationPanelProps) {
  const { lang } = useLanguage();
  const c = COPY[lang];

  const [data, setData] = useState<DelegationsApiResponse | null>(null);
  const [selectedPerms, setSelectedPerms] = useState<DelegatablePermission[]>([]);
  const [selectedR2Id, setSelectedR2Id] = useState<string>('');
  const [motif, setMotif] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const loadData = useCallback(
    async (showSpinner = false) => {
      if (showSpinner) setLoading(true);
      try {
        const res = await apiRequest<DelegationsApiResponse>('/delegations', { skipCache: true });
        setData(res);
        const target = res.primaryTarget ?? res.r2Users[0] ?? null;
        if (target) {
          setSelectedR2Id(target.id);
          setSelectedPerms(target.delegatedPermissions ?? []);
        } else {
          setSelectedPerms(res.delegatedPermissions ?? []);
        }
        setErr(null);
      } catch (e) {
        setErr(e instanceof ApiError ? e.message : c.loadError);
      } finally {
        setLoading(false);
      }
    },
    [c.loadError]
  );

  useEffect(() => {
    let active = true;
    apiRequest<DelegationsApiResponse>('/delegations', { skipCache: true })
      .then((res) => {
        if (!active) return;
        setData(res);
        const target = res.primaryTarget ?? res.r2Users[0] ?? null;
        if (target) {
          setSelectedR2Id(target.id);
          setSelectedPerms(target.delegatedPermissions ?? []);
        } else {
          setSelectedPerms(res.delegatedPermissions ?? []);
        }
        setErr(null);
      })
      .catch((e) => {
        if (active) setErr(e instanceof ApiError ? e.message : c.loadError);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [c.loadError]);

  const delegableItems = useMemo(
    () => (data?.catalog ?? []).filter((item) => item.heldByN2 && item.delegableByN2),
    [data]
  );

  const restrictedItems = useMemo(
    () => (data?.catalog ?? []).filter((item) => !item.heldByN2 || !item.delegableByN2),
    [data]
  );

  function togglePermission(perm: DelegatablePermission) {
    setSelectedPerms((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  }

  async function persistPermissions(nextPerms: DelegatablePermission[]) {
    setSaving(true);
    setErr(null);
    setMsg(null);
    try {
      const res = await apiRequest<{ delegatedPermissions: DelegatablePermission[] }>(
        '/delegations/r2',
        {
          method: 'PUT',
          body: JSON.stringify({
            delegatee_id: selectedR2Id || undefined,
            permissions: nextPerms,
            motif: motif.trim() || undefined,
          }),
        }
      );
      setSelectedPerms(res.delegatedPermissions ?? nextPerms);
      setMsg(c.savedSuccess((res.delegatedPermissions ?? nextPerms).length));
      await loadData();
      onDataChanged?.();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : c.saveError);
    } finally {
      setSaving(false);
    }
  }

  const targetUser =
    data?.r2Users.find((u) => u.id === selectedR2Id) ?? data?.primaryTarget ?? null;

  return (
    <div className="space-y-5">
      {/* Header Card */}
      <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#D97706]">
              <KeyRound className="h-4 w-4" />
              <span>{c.badge}</span>
            </div>
            <h2 className="text-lg font-bold text-[#1D1D1F] sm:text-xl">{c.heading}</h2>
            <p className="text-xs leading-relaxed text-[#6E6E73] sm:text-sm">{c.subheading}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadData(true)}
              disabled={loading || saving}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1.5 text-xs font-medium text-[#1D1D1F] hover:bg-white cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{c.refreshBtn}</span>
            </button>
            <button
              type="button"
              disabled={saving || loading}
              onClick={() => {
                const all = delegableItems.map((i) => i.key);
                setSelectedPerms(all);
              }}
              className="rounded-full border border-[#00752E]/30 bg-[#EAF6EE] px-3 py-1.5 text-xs font-semibold text-[#00752E] hover:bg-[#00752E] hover:text-white cursor-pointer disabled:opacity-60"
            >
              {c.grantAllBtn}
            </button>
            <button
              type="button"
              disabled={saving || loading}
              onClick={() => setSelectedPerms([])}
              className="rounded-full border border-[#DC220B]/25 bg-[#FDECEB] px-3 py-1.5 text-xs font-semibold text-[#AC1300] hover:bg-[#DC220B] hover:text-white cursor-pointer disabled:opacity-60"
            >
              {c.revokeAllBtn}
            </button>
          </div>
        </div>

        {/* Target R2 User + Status Bar */}
        {targetUser && (
          <div className="flex flex-col gap-3 rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1E3A8A] font-mono text-xs font-bold text-white">
                R2
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-[#6E6E73]">{c.targetLabel}</div>
                <div className="truncate text-sm font-bold text-[#1D1D1F]">
                  {targetUser.nom_complet}
                </div>
                <div className="font-mono text-[11px] text-[#6E6E73]">{targetUser.email}</div>
              </div>
            </div>

            <StatusBadge
              variant={selectedPerms.length > 0 ? 'green' : 'orange'}
              mono
            >
              {c.activeCountLabel(selectedPerms.length, delegableItems.length)}
            </StatusBadge>
          </div>
        )}

        {selectedPerms.length === 0 && (
          <div className="flex items-center gap-2 rounded-2xl border border-[#D97706]/30 bg-[#FEF3C7] px-4 py-3 text-xs font-medium text-[#92400E]">
            <ShieldAlert className="h-4 w-4 shrink-0 text-[#D97706]" />
            <span>{c.zeroNotice}</span>
          </div>
        )}

        {msg && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-2xl border border-[#00752E]/25 bg-[#EAF6EE] px-4 py-3 text-xs font-semibold text-[#00752E]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{msg}</span>
          </div>
        )}

        {err && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-2xl border border-[#DC220B]/25 bg-[#FDECEB] px-4 py-3 text-xs font-semibold text-[#AC1300]"
          >
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>{err}</span>
          </div>
        )}

        {/* Delegable Permissions (Slider Switches) */}
        <div className="space-y-3 pt-1">
          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#1D1D1F]">
              <UserCheck className="h-4 w-4 text-[#00752E]" />
              <span>{c.delegableTitle}</span>
            </h3>
            <p className="text-xs text-[#6E6E73]">{c.delegableHint}</p>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {delegableItems.map((item) => {
              const enabled = selectedPerms.includes(item.key);
              return (
                <div
                  key={item.key}
                  className={`flex items-start justify-between gap-3 rounded-2xl border p-4 transition-colors ${
                    enabled
                      ? 'border-[#00752E]/40 bg-[#EAF6EE]/50'
                      : 'border-[#E5E5EA] bg-[#FBFBFD]'
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold text-[#1D1D1F] sm:text-sm">
                        {item.label[lang]}
                      </span>
                      <span className="rounded-md bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#00752E] border border-[#00752E]/20">
                        {c.heldBadge}
                      </span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-[#6E6E73]">
                      {item.description[lang]}
                    </p>
                  </div>

                  {/* Interactive Slide Switch */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    aria-label={item.label[lang]}
                    disabled={saving}
                    onClick={() => togglePermission(item.key)}
                    className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors focus:outline-none ${
                      enabled ? 'bg-[#00752E]' : 'bg-[#D1D5DB]'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                        enabled
                          ? 'translate-x-5 rtl:-translate-x-5'
                          : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Motif + Save Bar */}
        <div className="flex flex-col gap-3 rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-4 sm:flex-row sm:items-end">
          <label className="flex-1 space-y-1">
            <span className="text-xs font-semibold text-[#1D1D1F]">{c.motifLabel}</span>
            <input
              type="text"
              value={motif}
              onChange={(e) => setMotif(e.target.value)}
              placeholder={c.motifPlaceholder}
              className="w-full rounded-xl border border-[#E5E5EA] bg-white px-3 py-2 text-xs text-[#1D1D1F] placeholder:text-[#6E6E73] focus:border-[#00752E] focus:outline-none"
            />
          </label>
          <button
            type="button"
            disabled={saving || loading}
            onClick={() => void persistPermissions(selectedPerms)}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#00752E] px-5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#005C24] cursor-pointer disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? c.savingBtn : c.saveBtn}</span>
          </button>
        </div>
      </section>

      {/* Locked / Condition Not Met Section */}
      <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 sm:p-6 space-y-3">
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#1D1D1F]">
            <Lock className="h-4 w-4 text-[#DC220B]" />
            <span>{c.restrictedTitle}</span>
          </h3>
          <p className="text-xs text-[#6E6E73]">{c.restrictedHint}</p>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {restrictedItems.map((item) => (
            <div
              key={item.key}
              className="flex items-start justify-between gap-3 rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7]/70 p-3.5 opacity-85"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-bold text-[#1D1D1F]">{item.label[lang]}</span>
                  <span className="rounded-md border border-[#DC220B]/20 bg-[#FDECEB] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#AC1300]">
                    {c.lockedBadge}
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed text-[#6E6E73]">
                  {item.description[lang]}
                </p>
              </div>
              <span
                aria-disabled="true"
                className="relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full bg-[#E5E7EB] p-0.5 cursor-not-allowed"
              >
                <span className="inline-block h-5 w-5 rounded-full bg-white shadow-xs" />
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Traceability Log (Who acted under N2 -> R2 Delegation) */}
      <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 sm:p-6 space-y-3">
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#1D1D1F]">
            <History className="h-4 w-4 text-[#D97706]" />
            <span>{c.traceTitle}</span>
          </h3>
          <p className="text-xs text-[#6E6E73]">{c.traceSubtitle}</p>
        </div>

        {!data?.recentTraceability?.length ? (
          <div className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-4 text-center text-xs text-[#6E6E73]">
            {c.traceEmpty}
          </div>
        ) : (
          <div className="space-y-2 max-h-[340px] overflow-y-auto pe-1">
            {data.recentTraceability.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-1 rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-3 text-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono font-bold text-[#00752E]">{item.action}</span>
                    <span className="rounded-full border border-[#E5E5EA] bg-white px-2 py-0.5 font-mono text-[10px] text-[#6E6E73]">
                      {item.entite_type}
                    </span>
                    {item.via_delegation && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-bold text-[#92400E]">
                        <ShieldCheck className="h-3 w-3" />
                        <span>{c.viaDelegationTag(item.delegated_from_nom ?? 'N2')}</span>
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#1D1D1F]">
                    <span className="font-semibold">{item.acteur_nom ?? 'Système'}</span>
                    {item.acteur_role ? ` · ${item.acteur_role}` : ''}
                    {item.motif ? ` — ${item.motif}` : ''}
                  </div>
                </div>
                <span className="font-mono text-[10px] text-[#6E6E73] shrink-0">
                  {new Date(item.created_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
