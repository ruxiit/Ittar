'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  Download,
  Lock,
  Plus,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';
import { ApiError, apiDownloadBlob, apiRequest } from '@/lib/api';
import { StatusBadge } from '@/components/ui/StatusBadge';
import type { TeacherModuleRequestItem } from './m1/types';
import { WISHES_LABELS, localizeSlotString } from './m0/wishesLabels';

interface Props {
  userRole: string;
  onDataChanged?: () => void;
}

interface ModuleItem {
  id: string;
  code: string;
  nom?: string;
  intitule?: string;
  specialite?: string;
  niveau?: string;
  has_cm?: boolean;
  has_td?: boolean;
  has_tp?: boolean;
}

interface BesoinRow {
  module_id: string;
  cm_sections: number;
  td_groupes: number;
  tp_groupes: number;
}

interface CoverageRow {
  module_id: string;
  module_code: string;
  module_nom: string;
  type: 'CM' | 'TD' | 'TP';
  needed: number;
  assigned: number;
  missing: number;
  excess: number;
  status: 'NON_COUVERT' | 'COUVERT' | 'SUR_COUVERTURE';
  assigned_targets: Array<{
    affectation_id: string;
    cible_label: string;
    enseignant_id: string;
    enseignant_nom: string;
    statut_enseignant: 'PERMANENT' | 'VACATAIRE';
    origine: string;
    statut: string;
    rang_voeu: number | null;
  }>;
}

interface WorkloadRow {
  enseignant_id: string;
  enseignant_nom: string;
  statut_enseignant: 'PERMANENT' | 'VACATAIRE';
  grade: string;
  nb_cm: number;
  nb_td: number;
  nb_tp: number;
  volume_hebdo_h: number;
  charge_reference_h: number;
  ecart_h: number;
  statut_charge: 'SOUS_CHARGE' | 'CONFORME' | 'SURCHARGE';
  modules_affectes: string[];
}

interface ChoiceDraft {
  module_id: string;
  specialite: string;
  niveau: string;
  type: 'CM' | 'TD' | 'TP';
  creneaux_preferes: string;
  creneaux_indisponibles: string;
  remarque: string;
  showTimePrefs?: boolean;
}

interface WishesApiPayload {
  campaign: {
    id: string;
    titre: string;
    semestre: string;
    date_ouverture: string;
    date_cloture: string;
    statut: 'OUVERTE' | 'CLOTUREE' | 'VALIDEE';
    ouverte: boolean;
    besoins: BesoinRow[];
    relance_j2_envoyee: boolean;
  } | null;
  currentTeacherStatut: 'PERMANENT' | 'VACATAIRE';
  params?: { ponderation_td: number; ponderation_tp: number };
  modules: ModuleItem[];
  stats: {
    totalTeachers: number;
    submittedCount: number;
    pendingCount: number;
    submissionRatePct: number;
    retardataires: Array<{ id: string; nom_complet: string; grade: string; specialite: string }>;
    totalNeeded: number;
    totalCovered: number;
    uncoveredCount: number;
    overcoveredCount: number;
    sousChargeCount: number;
    surchargeCount: number;
  } | null;
  wishes: Array<{
    id: string;
    enseignant_id: string;
    enseignant_nom: string;
    enseignant_grade: string;
    modules_codes: string[];
    choix: Array<{
      rang: number;
      module_id: string;
      module_code: string;
      type: string;
      creneaux_preferes: string[];
      creneaux_indisponibles: string[];
      specialite?: string;
      niveau?: string;
      remarque?: string;
    }>;
    remarque: string;
  }>;
  coverage: CoverageRow[];
  workloads: WorkloadRow[];
  permanents: Array<{ id: string; nom_complet: string; grade: string }>;
  vacataires: Array<{ id: string; nom_complet: string; specialite: string }>;
  timeline: Array<{ step: string; label: string; status: string; date: string | null }>;
}

const SLOTS_OPTIONS = [
  'SAMEDI 08:00-09:30',
  'DIMANCHE 08:00-09:30',
  'DIMANCHE 09:30-11:00',
  'LUNDI 08:00-09:30',
  'LUNDI 11:00-12:30',
  'MARDI 09:30-11:00',
  'MERCREDI 11:00-12:30',
  'JEUDI 08:00-09:30',
  'JEUDI 14:30-16:00',
];

function getModuleSupportedTypes(mod?: ModuleItem | null): Array<'CM' | 'TD' | 'TP'> {
  if (!mod) return ['CM', 'TD', 'TP'];
  const types: Array<'CM' | 'TD' | 'TP'> = [];
  if (mod.has_cm !== false) types.push('CM');
  if (mod.has_td !== false) types.push('TD');
  if (mod.has_tp) types.push('TP');
  return types.length > 0 ? types : ['TD'];
}

export function M0WishesPanel({ userRole, onDataChanged }: Props) {
  const { lang } = useLanguage();
  const labels = WISHES_LABELS[lang];

  const isTeacher = userRole === 'A2_ENSEIGNANT';
  const isN1 = userRole === 'N1_CHEF_DEPT';
  const isN2 = userRole === 'N2_DOYEN';
  const isGovernance = isN1 || isN2 || userRole === 'N3_RECTORAT';

  const [data, setData] = useState<WishesApiPayload | null>(null);
  const [moduleRequests, setModuleRequests] = useState<TeacherModuleRequestItem[]>([]);
  const [deanComments, setDeanComments] = useState<Record<string, string>>({});

  const [govTab, setGovTab] = useState<'approvals' | 'distribution' | 'needs'>(() =>
    isN2 ? 'approvals' : 'distribution'
  );

  const [choices, setChoices] = useState<ChoiceDraft[]>([]);
  const [remarque, setRemarque] = useState('');
  const [besoinsDraft, setBesoinsDraft] = useState<BesoinRow[]>([]);
  const [assignModal, setAssignModal] = useState<{
    module_id: string;
    module_code: string;
    type: 'CM' | 'TD' | 'TP';
    teacherId: string;
    cibleLabel: string;
  } | null>(null);

  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    let active = true;
    async function fetchAll() {
      try {
        const [res, reqRes] = await Promise.all([
          apiRequest<WishesApiPayload>('/wishes', { skipCache: true }),
          apiRequest<{ requests: TeacherModuleRequestItem[] }>(
            '/academic/teacher-module-requests',
            { skipCache: true }
          ).catch(() => ({ requests: [] })),
        ]);
        if (!active) return;
        setData(res);
        setModuleRequests(reqRes.requests ?? []);
        if (res.campaign) {
          setBesoinsDraft(res.campaign.besoins ?? []);
        }

        const existingWish = res.wishes[0];
        if (existingWish && existingWish.choix.length > 0) {
          setChoices((prev) =>
            prev.length > 0
              ? prev
              : existingWish.choix.map((c) => ({
                  module_id: c.module_id,
                  specialite: c.specialite ?? '',
                  niveau: c.niveau ?? 'L3',
                  type: (c.type === 'CM' || c.type === 'TP' ? c.type : 'TD') as 'CM' | 'TD' | 'TP',
                  creneaux_preferes: c.creneaux_preferes?.[0] ?? '',
                  creneaux_indisponibles: c.creneaux_indisponibles?.[0] ?? '',
                  remarque: c.remarque ?? '',
                  showTimePrefs: Boolean(c.creneaux_preferes?.[0] || c.creneaux_indisponibles?.[0]),
                }))
          );
          if (existingWish.remarque) {
            setRemarque((prev) => prev || existingWish.remarque);
          }
        } else if (res.modules.length > 0) {
          setChoices((prev) => {
            if (prev.length > 0) return prev;
            const mod0 = res.modules[0];
            const mod1 = res.modules[1] ?? mod0;
            const mod2 = res.modules[2] ?? mod1;
            const pickType = (m: ModuleItem, preferred: 'CM' | 'TD' | 'TP') => {
              const supported = getModuleSupportedTypes(m);
              return supported.includes(preferred) ? preferred : supported[0];
            };
            return [
              {
                module_id: mod0.id,
                specialite: mod0.specialite ?? '',
                niveau: mod0.niveau ?? 'L3',
                type: pickType(mod0, 'CM'),
                creneaux_preferes: '',
                creneaux_indisponibles: '',
                remarque: '',
                showTimePrefs: false,
              },
              {
                module_id: mod1.id,
                specialite: mod1.specialite ?? '',
                niveau: mod1.niveau ?? 'L3',
                type: pickType(mod1, 'TD'),
                creneaux_preferes: '',
                creneaux_indisponibles: '',
                remarque: '',
                showTimePrefs: false,
              },
              {
                module_id: mod2.id,
                specialite: mod2.specialite ?? '',
                niveau: mod2.niveau ?? 'L3',
                type: pickType(mod2, 'TD'),
                creneaux_preferes: '',
                creneaux_indisponibles: '',
                remarque: '',
                showTimePrefs: false,
              },
            ];
          });
        }
      } catch (e) {
        if (active) setErr(e instanceof ApiError ? e.message : labels.loadError);
      }
    }
    void fetchAll();
    return () => {
      active = false;
    };
  }, [labels.loadError, refreshTick]);

  async function runAction(fn: () => Promise<void>) {
    setErr(null);
    setMsg(null);
    setBusy(true);
    try {
      await fn();
      setRefreshTick((n) => n + 1);
      onDataChanged?.();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : labels.loadError);
    } finally {
      setBusy(false);
    }
  }

  function addChoiceRow() {
    const firstMod = data?.modules[0];
    if (!firstMod) return;
    const supported = getModuleSupportedTypes(firstMod);
    setChoices((prev) => [
      ...prev,
      {
        module_id: firstMod.id,
        specialite: firstMod.specialite ?? '',
        niveau: firstMod.niveau ?? 'L3',
        type: supported[0],
        creneaux_preferes: '',
        creneaux_indisponibles: '',
        remarque: '',
        showTimePrefs: false,
      },
    ]);
  }

  function moveChoice(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= choices.length) return;
    setChoices((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  }

  async function handleSubmitWish(e: React.FormEvent) {
    e.preventDefault();
    if (choices.length < 3) {
      setErr(labels.minThreeError);
      return;
    }
    await runAction(async () => {
      await apiRequest('/wishes', {
        method: 'POST',
        body: JSON.stringify({
          campagne_id: data?.campaign?.id,
          choix: choices.map((c) => ({
            module_id: c.module_id,
            specialite: c.specialite,
            niveau: c.niveau,
            type: c.type,
            creneaux_preferes: c.creneaux_preferes ? [c.creneaux_preferes] : [],
            creneaux_indisponibles: c.creneaux_indisponibles ? [c.creneaux_indisponibles] : [],
            remarque: c.remarque,
          })),
          remarque,
        }),
      });
      setMsg(labels.wishSavedSuccess);
    });
  }

  async function handleDeanDecision(requestId: string, statut: 'APPROUVEE' | 'REFUSEE') {
    const comment = (deanComments[requestId] ?? '').trim();
    await runAction(async () => {
      await apiRequest(`/academic/teacher-module-requests/${encodeURIComponent(requestId)}/decision`, {
        method: 'PATCH',
        body: JSON.stringify({
          statut,
          ...(comment ? { commentaire_decision: comment } : {}),
        }),
      });
      setMsg(statut === 'APPROUVEE' ? labels.approvedToast : labels.refusedToast);
    });
  }

  const campaign = data?.campaign;
  const stats = data?.stats;
  const pendingModuleRequests = useMemo(
    () => moduleRequests.filter((r) => r.statut === 'EN_ATTENTE_DOYEN'),
    [moduleRequests]
  );

  const headerTitle = isTeacher
    ? labels.titleTeacher
    : isN2
      ? labels.titleDean
      : isN1
        ? labels.titleChef
        : labels.titleRectorat;

  const headerSubtitle = isTeacher
    ? labels.subtitleTeacher
    : isN2
      ? labels.subtitleDean
      : labels.subtitleChef;

  const campaignStatusLabel = campaign
    ? campaign.statut === 'VALIDEE'
      ? labels.statusValidated
      : campaign.ouverte
        ? labels.statusOpen
        : labels.statusClosed
    : '';

  const hasSubmittedWish = Boolean(isTeacher && (data?.wishes.length ?? 0) > 0);

  return (
    <div className="space-y-5">
      {/* Apple-Style Calm Overview Header */}
      <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-xl font-bold tracking-tight text-[#1D1D1F]">{headerTitle}</h2>
            <p className="text-sm text-[#6E6E73]">{headerSubtitle}</p>
            {campaign && (
              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-[#6E6E73]">
                <span className="rounded-full bg-[#F5F5F7] px-2.5 py-0.5 font-mono font-semibold text-[#1D1D1F]">
                  {campaign.semestre}
                </span>
                <span>
                  {labels.closingPrefix}{' '}
                  <strong className="font-mono text-[#1D1D1F]">
                    {campaign.date_cloture.slice(0, 10)}
                  </strong>
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {campaign && (
              <StatusBadge
                variant={
                  campaign.statut === 'VALIDEE' || campaign.ouverte ? 'green' : 'orange'
                }
              >
                {campaignStatusLabel}
              </StatusBadge>
            )}
            {isGovernance && stats && (
              <span className="rounded-full bg-[#F5F5F7] px-3 py-1 font-mono text-xs font-semibold text-[#1D1D1F]">
                {labels.submittedProgress}: {stats.submittedCount}/{stats.totalTeachers}
              </span>
            )}
            {isGovernance && (
              <button
                type="button"
                onClick={() =>
                  void apiDownloadBlob('/wishes/pdf', `charges-${campaign?.semestre ?? 'S5'}.pdf`)
                }
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3.5 py-1.5 text-xs font-semibold text-[#1D1D1F] transition hover:bg-[#EAEAEF] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{labels.exportPdf}</span>
              </button>
            )}
          </div>
        </div>

        {/* Simple Minimalist Step Indicator */}
        {isTeacher ? (
          <div className="grid grid-cols-3 gap-2 pt-1">
            {[
              { title: labels.stepChoose, done: choices.length >= 3 },
              { title: labels.stepSubmit, done: hasSubmittedWish },
              { title: labels.stepConfirm, done: campaign?.statut === 'VALIDEE' },
            ].map((st, idx) => (
              <div
                key={st.title}
                className={`flex items-center gap-2 rounded-2xl px-3 py-2 text-xs font-medium transition ${
                  st.done
                    ? 'bg-[#EAF6EE] text-[#005C24]'
                    : 'bg-[#F5F5F7] text-[#6E6E73]'
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold ${
                    st.done ? 'bg-[#00752E] text-white' : 'bg-white text-[#6E6E73]'
                  }`}
                >
                  {st.done ? <Check className="h-3 w-3" /> : idx + 1}
                </span>
                <span className="truncate">{st.title}</span>
              </div>
            ))}
          </div>
        ) : (
          data?.timeline &&
          data.timeline.length > 0 && (
            <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-4">
              {(
                [
                  { step: 'OUVERTURE_CAMPAGNE', title: labels.govStepOpen },
                  { step: 'SAISIE_VOEUX_RELANCE', title: labels.govStepCollect },
                  { step: 'PROPOSITION_VACATAIRES', title: labels.govStepAssign },
                  { step: 'VALIDATION_EDT', title: labels.govStepFinalize },
                ] as const
              ).map((item, idx) => {
                const match = data.timeline.find((t) => t.step === item.step);
                const status = match?.status ?? 'upcoming';
                return (
                  <div
                    key={item.step}
                    className={`flex items-center gap-2 rounded-2xl px-3 py-2 text-xs font-medium ${
                      status === 'completed'
                        ? 'bg-[#EAF6EE] text-[#005C24]'
                        : status === 'current'
                          ? 'bg-[#E0F2FE] text-[#0369A1]'
                          : 'bg-[#F5F5F7] text-[#6E6E73]'
                    }`}
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold ${
                        status === 'completed'
                          ? 'bg-[#00752E] text-white'
                          : status === 'current'
                            ? 'bg-[#0284C7] text-white'
                            : 'bg-white text-[#6E6E73]'
                      }`}
                    >
                      {status === 'completed' ? <Check className="h-3 w-3" /> : idx + 1}
                    </span>
                    <span className="truncate">{item.title}</span>
                  </div>
                );
              })}
            </div>
          )
        )}

        {msg && (
          <div className="flex items-center gap-2 rounded-2xl bg-[#EAF6EE] px-4 py-3 text-xs font-semibold text-[#005C24]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{msg}</span>
          </div>
        )}
        {err && (
          <div className="rounded-2xl bg-[#FDECEB] px-4 py-3 text-xs font-semibold text-[#AC1300]">
            {err}
          </div>
        )}
      </section>

      {/* Teacher Friendly Priority Form */}
      {isTeacher && (
        <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-[#1D1D1F]">{labels.myChoicesTitle}</h3>
              <p className="text-xs text-[#6E6E73]">{labels.minimumChoicesHint}</p>
            </div>
            {data?.currentTeacherStatut === 'VACATAIRE' ? (
              <StatusBadge variant="orange">{labels.vacataireTag}</StatusBadge>
            ) : (
              <span
                className={`rounded-full px-3 py-1 font-mono text-xs font-semibold ${
                  choices.length >= 3
                    ? 'bg-[#EAF6EE] text-[#00752E]'
                    : 'bg-[#FFF8EB] text-[#B45309]'
                }`}
              >
                {choices.length}/3 {choices.length >= 3 ? `· ${labels.minimumMetBadge}` : ''}
              </span>
            )}
          </div>

          {data?.currentTeacherStatut === 'VACATAIRE' ? (
            <div className="rounded-2xl bg-[#FFFBEB] p-4 text-sm leading-relaxed text-[#92400E]">
              {labels.vacataireNotice}
            </div>
          ) : !campaign?.ouverte ? (
            <div className="flex items-center gap-3 rounded-2xl bg-[#F5F5F7] p-4 text-sm text-[#6E6E73]">
              <Lock className="h-4 w-4 shrink-0" />
              <span>{labels.campaignLockedNotice}</span>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmitWish(e)} className="space-y-3">
              {choices.map((ch, idx) => {
                const pickedMod = data?.modules.find((m) => m.id === ch.module_id) ?? null;
                const supportedTypes = getModuleSupportedTypes(pickedMod);
                return (
                  <div
                    key={idx}
                    className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-4 transition hover:border-[#D1D1D6]"
                  >
                    {/* Card top row: Priority pill + Reorder arrows */}
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#00752E] font-mono text-xs font-bold text-white">
                          {idx + 1}
                        </span>
                        <span className="text-xs font-bold text-[#1D1D1F]">
                          {labels.priorityLabel} {idx + 1}
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveChoice(idx, -1)}
                          title={labels.moveUp}
                          className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#6E6E73] shadow-2xs disabled:opacity-30 hover:text-[#1D1D1F] cursor-pointer"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === choices.length - 1}
                          onClick={() => moveChoice(idx, 1)}
                          title={labels.moveDown}
                          className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#6E6E73] shadow-2xs disabled:opacity-30 hover:text-[#1D1D1F] cursor-pointer"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        {choices.length > 3 && (
                          <button
                            type="button"
                            onClick={() => setChoices((prev) => prev.filter((_, i) => i !== idx))}
                            title={labels.removeChoice}
                            className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#DC220B] shadow-2xs hover:bg-[#FDECEB] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Main clean row: Module + Segmented CM/TD/TP */}
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                      <div className="flex-1">
                        <label className="mb-1 block text-[11px] font-medium text-[#6E6E73]">
                          {labels.moduleLabel}
                        </label>
                        <select
                          value={ch.module_id}
                          onChange={(e) => {
                            const mod = data?.modules.find((m) => m.id === e.target.value);
                            const nextSupported = getModuleSupportedTypes(mod);
                            setChoices((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? {
                                      ...row,
                                      module_id: e.target.value,
                                      specialite: mod?.specialite ?? row.specialite,
                                      niveau: mod?.niveau ?? row.niveau,
                                      type: nextSupported.includes(row.type)
                                        ? row.type
                                        : nextSupported[0],
                                    }
                                  : row
                              )
                            );
                          }}
                          className="w-full rounded-xl border border-[#E5E5EA] bg-white px-3 py-2 text-sm font-medium text-[#1D1D1F] outline-none focus:border-[#00752E]"
                        >
                          {data?.modules.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.code} — {m.nom ?? m.intitule}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-[#6E6E73]">
                          {labels.sessionTypeLabel}
                        </label>
                        <div className="inline-flex rounded-xl bg-[#F0F0F5] p-1">
                          {(['CM', 'TD', 'TP'] as const).map((tOpt) => {
                            const supported = supportedTypes.includes(tOpt);
                            const selected = ch.type === tOpt;
                            return (
                              <button
                                key={tOpt}
                                type="button"
                                disabled={!supported}
                                onClick={() =>
                                  setChoices((prev) =>
                                    prev.map((row, i) =>
                                      i === idx ? { ...row, type: tOpt } : row
                                    )
                                  )
                                }
                                className={`rounded-lg px-3.5 py-1.5 font-mono text-xs font-bold transition ${
                                  selected
                                    ? 'bg-white text-[#00752E] shadow-2xs'
                                    : supported
                                      ? 'text-[#6E6E73] hover:text-[#1D1D1F]'
                                      : 'cursor-not-allowed opacity-30'
                                }`}
                              >
                                {tOpt === 'CM' ? 'Cour' : tOpt}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Optional Time Preference Disclosure */}
                    <div className="mt-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          setChoices((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, showTimePrefs: !row.showTimePrefs } : row
                            )
                          )
                        }
                        className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#6E6E73] hover:text-[#1D1D1F] cursor-pointer"
                      >
                        <SlidersHorizontal className="h-3 w-3" />
                        <span>{labels.timePrefsToggle}</span>
                        {(ch.creneaux_preferes || ch.creneaux_indisponibles) && (
                          <span className="h-1.5 w-1.5 rounded-full bg-[#00752E]" />
                        )}
                      </button>

                      {ch.showTimePrefs && (
                        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-[10px] font-medium text-[#6E6E73]">
                              {labels.preferredSlotLabel}
                            </label>
                            <select
                              value={ch.creneaux_preferes}
                              onChange={(e) =>
                                setChoices((prev) =>
                                  prev.map((row, i) =>
                                    i === idx
                                      ? { ...row, creneaux_preferes: e.target.value }
                                      : row
                                  )
                                )
                              }
                              className="w-full rounded-xl border border-[#E5E5EA] bg-white px-2.5 py-1.5 text-xs text-[#1D1D1F]"
                            >
                              <option value="">{labels.noPreference}</option>
                              {SLOTS_OPTIONS.map((sl) => (
                                <option key={sl} value={sl}>
                                  {localizeSlotString(sl, labels.daysMap)}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="mb-1 block text-[10px] font-medium text-[#6E6E73]">
                              {labels.unavailableSlotLabel}
                            </label>
                            <select
                              value={ch.creneaux_indisponibles}
                              onChange={(e) =>
                                setChoices((prev) =>
                                  prev.map((row, i) =>
                                    i === idx
                                      ? { ...row, creneaux_indisponibles: e.target.value }
                                      : row
                                  )
                                )
                              }
                              className="w-full rounded-xl border border-[#E5E5EA] bg-white px-2.5 py-1.5 text-xs text-[#1D1D1F]"
                            >
                              <option value="">{labels.noPreference}</option>
                              {SLOTS_OPTIONS.map((sl) => (
                                <option key={sl} value={sl}>
                                  {localizeSlotString(sl, labels.daysMap)}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              <div className="flex flex-col gap-2.5 pt-2 sm:flex-row sm:items-center">
                <button
                  type="button"
                  onClick={addChoiceRow}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-4 py-2 text-xs font-semibold text-[#1D1D1F] transition hover:bg-[#EAEAEF] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{labels.addChoiceBtn}</span>
                </button>
                <input
                  type="text"
                  value={remarque}
                  onChange={(e) => setRemarque(e.target.value)}
                  placeholder={labels.notePlaceholder}
                  className="flex-1 rounded-full border border-[#E5E5EA] bg-[#FBFBFD] px-4 py-2 text-xs text-[#1D1D1F] outline-none focus:border-[#00752E]"
                />
                <button
                  type="submit"
                  disabled={busy || choices.length < 3}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[#00752E] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#005C24] cursor-pointer disabled:opacity-45"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>
                    {busy
                      ? labels.submitting
                      : hasSubmittedWish
                        ? labels.updateWishesBtn
                        : labels.submitWishesBtn}
                  </span>
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* Teacher Clean Workload Summary + Own Pending Module Changes */}
      {isTeacher && (
        <div className="space-y-4">
          {data?.workloads && data.workloads.length > 0 && (
            <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#1D1D1F]">{labels.myLoadTitle}</h3>
              {data.workloads.map((w) => (
                <div
                  key={w.enseignant_id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#FBFBFD] p-4"
                >
                  <div className="space-y-1">
                    <div className="text-xs text-[#6E6E73]">
                      {labels.assignedModulesLabel}{' '}
                      <strong className="text-[#1D1D1F]">
                        {w.modules_affectes.join(', ') || labels.noModulesYet}
                      </strong>
                    </div>
                    <div className="font-mono text-[11px] text-[#6E6E73]">
                      {w.nb_cm} Cour · {w.nb_td} TD · {w.nb_tp} TP
                    </div>
                  </div>
                  <div className="text-end">
                    <div className="font-mono text-base font-bold text-[#00752E]">
                      {w.volume_hebdo_h} {labels.weeklyHoursUnit}
                    </div>
                    <div className="text-[11px] text-[#6E6E73]">
                      {labels.targetHoursPrefix} {w.charge_reference_h}h
                    </div>
                  </div>
                </div>
              ))}
            </section>
          )}

          {moduleRequests.length > 0 && (
            <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 space-y-2.5">
              <h3 className="text-sm font-bold text-[#1D1D1F]">{labels.deanApprovalsTitle}</h3>
              {moduleRequests.slice(0, 3).map((reqItem) => (
                <div
                  key={reqItem.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#FBFBFD] px-4 py-3 text-xs"
                >
                  <span className="font-mono font-semibold text-[#1D1D1F]">
                    {reqItem.modules_proposes.map((m) => m.code).join(', ') || '—'}
                  </span>
                  <StatusBadge
                    variant={
                      reqItem.statut === 'APPROUVEE'
                        ? 'green'
                        : reqItem.statut === 'REFUSEE'
                          ? 'red'
                          : 'orange'
                    }
                  >
                    {labels.requestStatuses[reqItem.statut]}
                  </StatusBadge>
                </div>
              ))}
            </section>
          )}
        </div>
      )}

      {/* Governance Segmented Workspace (N1 / N2 / N3) */}
      {isGovernance && (
        <div className="space-y-4">
          <div className="inline-flex flex-wrap rounded-2xl bg-[#F5F5F7] p-1">
            {(
              [
                {
                  id: 'approvals' as const,
                  label: labels.tabApprovals,
                  badge: pendingModuleRequests.length,
                },
                { id: 'distribution' as const, label: labels.tabDistribution, badge: 0 },
                ...(isN1
                  ? [{ id: 'needs' as const, label: labels.tabNeeds, badge: stats?.pendingCount ?? 0 }]
                  : []),
              ]
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setGovTab(t.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                  govTab === t.id
                    ? 'bg-white text-[#1D1D1F] shadow-2xs'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                <span>{t.label}</span>
                {t.badge > 0 && (
                  <span className="rounded-full bg-[#00752E] px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                    {t.badge}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Tab 1: Teacher Module Changes (N1 Proposes -> N2 Dean Approves) */}
          {govTab === 'approvals' && (
            <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 sm:p-6 space-y-4">
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#00752E]" />
                <div>
                  <h3 className="text-base font-bold text-[#1D1D1F]">{labels.deanApprovalsTitle}</h3>
                  <p className="text-xs text-[#6E6E73]">{labels.deanApprovalsSubtitle}</p>
                </div>
              </div>

              {moduleRequests.length === 0 ? (
                <div className="rounded-2xl bg-[#FBFBFD] p-8 text-center text-sm text-[#6E6E73]">
                  {labels.noPendingApprovals}
                </div>
              ) : (
                <div className="space-y-3">
                  {moduleRequests.map((reqItem) => {
                    const isPending = reqItem.statut === 'EN_ATTENTE_DOYEN';
                    return (
                      <div
                        key={reqItem.id}
                        className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold text-[#1D1D1F]">
                                {reqItem.enseignant_nom}
                              </span>
                              <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-[#6E6E73]">
                                {reqItem.enseignant_grade}
                              </span>
                              {reqItem.departement_code && (
                                <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[10px] text-[#6E6E73]">
                                  {reqItem.departement_code}
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 text-[11px] text-[#6E6E73]">
                              {labels.proposedByPrefix} {reqItem.propose_par_nom}
                              {reqItem.motif ? ` · ${reqItem.motif}` : ''}
                            </div>
                          </div>

                          <StatusBadge
                            variant={
                              reqItem.statut === 'APPROUVEE'
                                ? 'green'
                                : reqItem.statut === 'REFUSEE'
                                  ? 'red'
                                  : 'orange'
                            }
                          >
                            {labels.requestStatuses[reqItem.statut]}
                          </StatusBadge>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-3 text-xs">
                          <div className="space-y-1">
                            <div className="text-[10px] font-medium text-[#6E6E73]">
                              {labels.currentModulesLabel}
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {reqItem.modules_actuels.length === 0 ? (
                                <span className="text-[#8E8E93]">—</span>
                              ) : (
                                reqItem.modules_actuels.map((m) => (
                                  <span
                                    key={m.id}
                                    className="rounded-full bg-[#F5F5F7] px-2.5 py-0.5 font-mono text-[11px] text-[#6E6E73]"
                                  >
                                    {m.code}
                                  </span>
                                ))
                              )}
                            </div>
                          </div>

                          <ArrowRight className="mx-1 h-4 w-4 text-[#00752E]" />

                          <div className="space-y-1">
                            <div className="text-[10px] font-medium text-[#00752E]">
                              {labels.proposedModulesLabel}
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {reqItem.modules_proposes.length === 0 ? (
                                <span className="text-[#8E8E93]">—</span>
                              ) : (
                                reqItem.modules_proposes.map((m) => (
                                  <span
                                    key={m.id}
                                    className="rounded-full bg-[#EAF6EE] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#00752E]"
                                  >
                                    {m.code}
                                  </span>
                                ))
                              )}
                            </div>
                          </div>
                        </div>

                        {reqItem.commentaire_decision && !isPending && (
                          <div className="text-xs text-[#6E6E73]">
                            {reqItem.valide_par_nom}: {reqItem.commentaire_decision}
                          </div>
                        )}

                        {isN2 && isPending && (
                          <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center">
                            <input
                              type="text"
                              value={deanComments[reqItem.id] ?? ''}
                              onChange={(e) =>
                                setDeanComments((prev) => ({
                                  ...prev,
                                  [reqItem.id]: e.target.value,
                                }))
                              }
                              placeholder={labels.deanCommentPlaceholder}
                              className="flex-1 rounded-full border border-[#E5E5EA] bg-white px-3.5 py-1.5 text-xs outline-none focus:border-[#00752E]"
                            />
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleDeanDecision(reqItem.id, 'REFUSEE')}
                                className="inline-flex items-center gap-1 rounded-full bg-[#FDECEB] px-3.5 py-1.5 text-xs font-semibold text-[#DC220B] hover:bg-[#FAD2CF] cursor-pointer disabled:opacity-50"
                              >
                                <X className="h-3.5 w-3.5" />
                                <span>{labels.refuseBtn}</span>
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleDeanDecision(reqItem.id, 'APPROUVEE')}
                                className="inline-flex items-center gap-1 rounded-full bg-[#00752E] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#005C24] cursor-pointer disabled:opacity-50"
                              >
                                <Check className="h-3.5 w-3.5" />
                                <span>{labels.approveBtn}</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* Tab 2: Coverage & Workloads */}
          {govTab === 'distribution' && (
            <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 sm:p-6 space-y-5">
              {isN1 && (
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void runAction(async () => {
                        await apiRequest('/wishes/allocate', { method: 'POST' });
                        setMsg(labels.autoAssignedToast);
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#0284C7] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{labels.autoAssignBtn}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void runAction(async () => {
                        const r = await apiRequest<{ notifiedTeachers: number }>(
                          '/wishes/validate',
                          { method: 'POST' }
                        );
                        setMsg(`${labels.validatedToastPrefix} (${r.notifiedTeachers})`);
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#00752E] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{labels.validateAllBtn}</span>
                  </button>
                </div>
              )}

              {data?.coverage && data.coverage.length > 0 && (
                <div className="overflow-x-auto rounded-2xl border border-[#E5E5EA]">
                  <table className="w-full text-xs">
                    <thead className="bg-[#F5F5F7] text-[#6E6E73]">
                      <tr>
                        <th className="px-3.5 py-2.5 text-start">{labels.colModule}</th>
                        <th className="px-3.5 py-2.5 text-center">{labels.colNeed}</th>
                        <th className="px-3.5 py-2.5 text-center">{labels.colStatus}</th>
                        <th className="px-3.5 py-2.5 text-start">{labels.colAssigned}</th>
                        {isN1 && <th className="px-3.5 py-2.5 text-end">{labels.colAction}</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0F0F5]">
                      {data.coverage.map((row) => (
                        <tr key={`${row.module_id}-${row.type}`}>
                          <td className="px-3.5 py-2.5 font-bold text-[#1D1D1F]">
                            {row.module_code} · {row.type === 'CM' ? 'Cour' : row.type}
                          </td>
                          <td className="px-3.5 py-2.5 text-center font-mono">
                            {row.assigned} / {row.needed}
                          </td>
                          <td className="px-3.5 py-2.5 text-center">
                            <StatusBadge
                              variant={
                                row.status === 'NON_COUVERT'
                                  ? 'red'
                                  : row.status === 'SUR_COUVERTURE'
                                    ? 'orange'
                                    : 'green'
                              }
                            >
                              {row.status === 'NON_COUVERT'
                                ? `${labels.statusNotCovered} (-${row.missing})`
                                : row.status === 'SUR_COUVERTURE'
                                  ? `${labels.statusOverCovered} (+${row.excess})`
                                  : labels.statusCovered}
                            </StatusBadge>
                          </td>
                          <td className="px-3.5 py-2.5 space-y-1">
                            {row.assigned_targets.length === 0 ? (
                              <span className="text-[#8E8E93]">—</span>
                            ) : (
                              row.assigned_targets.map((t) => (
                                <div
                                  key={t.affectation_id}
                                  className="flex items-center justify-between gap-2"
                                >
                                  <span>
                                    <strong>{t.cible_label}</strong> → {t.enseignant_nom}
                                    {t.statut_enseignant === 'VACATAIRE' && (
                                      <span className="ms-1 rounded bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] text-[#92400E]">
                                        {labels.vacataireTag}
                                      </span>
                                    )}
                                    {t.rang_voeu && (
                                      <span className="ms-1 font-mono text-[10px] text-[#00752E]">
                                        ({labels.wishRankPrefix}
                                        {t.rang_voeu})
                                      </span>
                                    )}
                                  </span>
                                  {isN1 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void runAction(async () => {
                                          const motif =
                                            campaign?.statut === 'VALIDEE'
                                              ? window.prompt(labels.removeMotifPrompt) || 'Ajustement'
                                              : '';
                                          await apiRequest(`/wishes/allocations/${t.affectation_id}`, {
                                            method: 'DELETE',
                                            body: JSON.stringify({ motif }),
                                          });
                                        })
                                      }
                                      className="text-[#DC220B] hover:underline cursor-pointer"
                                    >
                                      {labels.removeAssignBtn}
                                    </button>
                                  )}
                                </div>
                              ))
                            )}
                          </td>
                          {isN1 && (
                            <td className="px-3.5 py-2.5 text-end">
                              <button
                                type="button"
                                onClick={() =>
                                  setAssignModal({
                                    module_id: row.module_id,
                                    module_code: row.module_code,
                                    type: row.type,
                                    teacherId:
                                      data.vacataires[0]?.id ?? data.permanents[0]?.id ?? '',
                                    cibleLabel: `${row.type} G${row.assigned + 1}`,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1 text-[11px] font-semibold text-[#1D1D1F] hover:bg-[#EAF6EE] cursor-pointer"
                              >
                                <UserPlus className="h-3 w-3" />
                                <span>
                                  {row.missing > 0 ? labels.assignTeacherBtn : labels.addAssignBtn}
                                </span>
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {data?.workloads && data.workloads.length > 0 && (
                <div className="overflow-x-auto rounded-2xl border border-[#E5E5EA]">
                  <table className="w-full text-xs">
                    <thead className="bg-[#F5F5F7] text-[#6E6E73]">
                      <tr>
                        <th className="px-3.5 py-2.5 text-start">{labels.colTeacher}</th>
                        <th className="px-3.5 py-2.5 text-center">{labels.colRank}</th>
                        <th className="px-3.5 py-2.5 text-center">{labels.colSessions}</th>
                        <th className="px-3.5 py-2.5 text-center">{labels.colHours}</th>
                        <th className="px-3.5 py-2.5 text-center">{labels.colReference}</th>
                        <th className="px-3.5 py-2.5 text-center">{labels.colLoadStatus}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0F0F5]">
                      {data.workloads.map((w) => (
                        <tr key={w.enseignant_id}>
                          <td className="px-3.5 py-2.5 font-semibold text-[#1D1D1F]">
                            {w.enseignant_nom}
                          </td>
                          <td className="px-3.5 py-2.5 text-center font-mono">{w.grade}</td>
                          <td className="px-3.5 py-2.5 text-center font-mono">
                            {w.nb_cm} / {w.nb_td} / {w.nb_tp}
                          </td>
                          <td className="px-3.5 py-2.5 text-center font-mono font-bold">
                            {w.volume_hebdo_h}h
                          </td>
                          <td className="px-3.5 py-2.5 text-center font-mono">
                            {w.charge_reference_h}h
                          </td>
                          <td className="px-3.5 py-2.5 text-center">
                            <StatusBadge
                              variant={
                                w.statut_charge === 'SURCHARGE'
                                  ? 'red'
                                  : w.statut_charge === 'SOUS_CHARGE'
                                    ? 'orange'
                                    : 'green'
                              }
                            >
                              {w.statut_charge === 'SURCHARGE'
                                ? labels.loadOver
                                : w.statut_charge === 'SOUS_CHARGE'
                                  ? labels.loadUnder
                                  : labels.loadOk}
                            </StatusBadge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* Tab 3: N1 Needs & Late Teachers */}
          {govTab === 'needs' && isN1 && campaign && (
            <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void runAction(async () => {
                      await apiRequest('/wishes/campaign', {
                        method: 'POST',
                        body: JSON.stringify({
                          statut: 'OUVERTE',
                          besoins: besoinsDraft,
                        }),
                      });
                      setMsg(labels.needsSavedToast);
                    })
                  }
                  className="rounded-full border border-[#00752E] bg-[#EAF6EE] px-4 py-1.5 text-xs font-semibold text-[#005C24] cursor-pointer"
                >
                  {labels.saveNeedsNotifyBtn}
                </button>

                {stats && stats.retardataires.length > 0 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void runAction(async () => {
                        const r = await apiRequest<{ remindedCount: number }>(
                          '/wishes/campaign/remind',
                          { method: 'POST' }
                        );
                        setMsg(`${labels.remindedToastPrefix} (${r.remindedCount})`);
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#D97706] px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    <BellRing className="h-3.5 w-3.5" />
                    <span>
                      {labels.remindLateBtn} ({stats.retardataires.length})
                    </span>
                  </button>
                )}

                {campaign.ouverte && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void runAction(async () => {
                        await apiRequest('/wishes/campaign/close', { method: 'POST' });
                        setMsg(labels.closedToast);
                      })
                    }
                    className="rounded-full bg-[#1D1D1F] px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    {labels.closeCampaignBtn}
                  </button>
                )}
              </div>

              <div className="overflow-x-auto rounded-2xl border border-[#E5E5EA]">
                <table className="w-full text-xs">
                  <thead className="bg-[#F5F5F7] text-[#6E6E73]">
                    <tr>
                      <th className="px-3.5 py-2.5 text-start">{labels.moduleLabel}</th>
                      <th className="px-3.5 py-2.5 text-center">Cour</th>
                      <th className="px-3.5 py-2.5 text-center">TD</th>
                      <th className="px-3.5 py-2.5 text-center">TP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0F0F5]">
                    {besoinsDraft.map((b, i) => {
                      const mod = data?.modules.find((m) => m.id === b.module_id);
                      return (
                        <tr key={b.module_id}>
                          <td className="px-3.5 py-2.5 font-semibold text-[#1D1D1F]">
                            {mod?.code} — {mod?.nom ?? mod?.intitule}
                          </td>
                          {(['cm_sections', 'td_groupes', 'tp_groupes'] as const).map((field) => (
                            <td key={field} className="px-3.5 py-2 text-center">
                              <input
                                type="number"
                                min={0}
                                max={12}
                                value={b[field]}
                                onChange={(e) =>
                                  setBesoinsDraft((prev) =>
                                    prev.map((row, idx) =>
                                      idx === i
                                        ? { ...row, [field]: Math.max(0, Number(e.target.value)) }
                                        : row
                                    )
                                  )
                                }
                                className="w-16 rounded-lg border border-[#E5E5EA] px-2 py-1 text-center font-mono"
                              />
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {stats && (
                <div className="flex items-center gap-2 rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] px-4 py-3 text-xs">
                  <Clock className="h-4 w-4 shrink-0 text-[#6E6E73]" />
                  <span>
                    <strong className="text-[#1D1D1F]">{labels.lateTeachersLabel} </strong>
                    {stats.retardataires.length === 0 ? (
                      <span className="font-semibold text-[#00752E]">
                        {labels.allSubmittedText}
                      </span>
                    ) : (
                      <span className="font-semibold text-[#D97706]">
                        {stats.retardataires.map((r) => `${r.nom_complet} (${r.grade})`).join(', ')}
                      </span>
                    )}
                  </span>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* Manual / Vacataire Assignment Modal */}
      {assignModal && data && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md space-y-3 rounded-3xl border border-[#E5E5EA] bg-white p-5 shadow-2xl">
            <h3 className="text-sm font-bold text-[#1D1D1F]">
              {labels.assignModalTitle} · {assignModal.module_code} ({assignModal.type})
            </h3>
            <select
              value={assignModal.teacherId}
              onChange={(e) =>
                setAssignModal({ ...assignModal, teacherId: e.target.value })
              }
              className="w-full rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 text-xs"
            >
              <optgroup label={labels.vacatairesGroup}>
                {data.vacataires.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.nom_complet} ({v.specialite})
                  </option>
                ))}
              </optgroup>
              <optgroup label={labels.permanentsGroup}>
                {data.permanents.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nom_complet} ({p.grade})
                  </option>
                ))}
              </optgroup>
            </select>
            <input
              type="text"
              value={assignModal.cibleLabel}
              onChange={(e) =>
                setAssignModal({ ...assignModal, cibleLabel: e.target.value })
              }
              placeholder={labels.targetInputPlaceholder}
              className="w-full rounded-xl border border-[#E5E5EA] px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAssignModal(null)}
                className="rounded-full bg-[#F5F5F7] px-4 py-1.5 text-xs font-semibold text-[#6E6E73]"
              >
                {labels.cancelBtn}
              </button>
              <button
                type="button"
                onClick={() =>
                  void runAction(async () => {
                    await apiRequest('/wishes/allocations', {
                      method: 'POST',
                      body: JSON.stringify({
                        enseignant_id: assignModal.teacherId,
                        module_id: assignModal.module_id,
                        type: assignModal.type,
                        cible_label: assignModal.cibleLabel,
                        motif:
                          campaign?.statut === 'VALIDEE'
                            ? 'Ajustement'
                            : undefined,
                      }),
                    });
                    setAssignModal(null);
                  })
                }
                className="rounded-full bg-[#00752E] px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                {labels.confirmAssignBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
