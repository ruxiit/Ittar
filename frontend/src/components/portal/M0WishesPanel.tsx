'use client';

import React, { useEffect, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  ClipboardList,
  Download,
  Lock,
  Plus,
  Send,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';
import { ApiError, apiDownloadBlob, apiRequest } from '@/lib/api';
import { StatusBadge } from '@/components/ui/StatusBadge';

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
}

const SLOTS_OPTIONS = [
  'DIMANCHE 08:00-09:30',
  'DIMANCHE 09:30-11:00',
  'LUNDI 08:00-09:30',
  'LUNDI 11:00-12:30',
  'MARDI 09:30-11:00',
  'MERCREDI 11:00-12:30',
  'JEUDI 08:00-09:30',
  'JEUDI 14:30-16:00',
];

export function M0WishesPanel({ userRole, onDataChanged }: Props) {
  const { lang } = useLanguage();
  const isTeacher = userRole === 'A2_ENSEIGNANT';
  const isN1 = userRole === 'N1_CHEF_DEPT';
  const isGovernance = isN1 || userRole === 'N2_DOYEN' || userRole === 'N3_RECTORAT';

  const [data, setData] = useState<{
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
        module_code: string;
        type: string;
        creneaux_preferes: string[];
        creneaux_indisponibles: string[];
      }>;
      remarque: string;
    }>;
    coverage: CoverageRow[];
    workloads: WorkloadRow[];
    permanents: Array<{ id: string; nom_complet: string; grade: string }>;
    vacataires: Array<{ id: string; nom_complet: string; specialite: string }>;
    timeline: Array<{ step: string; label: string; status: string; date: string | null }>;
  } | null>(null);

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
    async function fetchInitial() {
      try {
        const res = await apiRequest<NonNullable<typeof data>>('/wishes', { skipCache: true });
        if (!active) return;
        setData(res);
        if (res.campaign) {
          setBesoinsDraft(res.campaign.besoins ?? []);
        }
        if (res.modules.length > 0) {
          setChoices((prev) =>
            prev.length > 0
              ? prev
              : [
                  {
                    module_id: res.modules[0].id,
                    specialite: res.modules[0].specialite ?? '',
                    niveau: res.modules[0].niveau ?? 'L3',
                    type: 'CM',
                    creneaux_preferes: SLOTS_OPTIONS[0],
                    creneaux_indisponibles: SLOTS_OPTIONS[7],
                    remarque: '',
                  },
                  {
                    module_id: res.modules[0].id,
                    specialite: res.modules[0].specialite ?? '',
                    niveau: res.modules[0].niveau ?? 'L3',
                    type: 'TD',
                    creneaux_preferes: SLOTS_OPTIONS[2],
                    creneaux_indisponibles: '',
                    remarque: '',
                  },
                  {
                    module_id: (res.modules[1] ?? res.modules[0]).id,
                    specialite: (res.modules[1] ?? res.modules[0]).specialite ?? '',
                    niveau: 'L3',
                    type: 'TP',
                    creneaux_preferes: SLOTS_OPTIONS[4],
                    creneaux_indisponibles: '',
                    remarque: '',
                  },
                ]
          );
        }
      } catch (e) {
        if (active) setErr(e instanceof ApiError ? e.message : 'Erreur de chargement M0');
      }
    }
    void fetchInitial();
    return () => {
      active = false;
    };
  }, [refreshTick]);

  async function runAction(fn: () => Promise<void>) {
    setErr(null);
    setMsg(null);
    setBusy(true);
    try {
      await fn();
      setRefreshTick((n) => n + 1);
      onDataChanged?.();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Erreur opération');
    } finally {
      setBusy(false);
    }
  }

  function addChoiceRow() {
    const firstMod = data?.modules[0];
    if (!firstMod) return;
    setChoices((prev) => [
      ...prev,
      {
        module_id: firstMod.id,
        specialite: firstMod.specialite ?? '',
        niveau: firstMod.niveau ?? 'L3',
        type: 'TD',
        creneaux_preferes: '',
        creneaux_indisponibles: '',
        remarque: '',
      },
    ]);
  }

  async function handleSubmitWish(e: React.FormEvent) {
    e.preventDefault();
    if (choices.length < 3) {
      setErr(
        lang === 'ar'
          ? 'يجب إدخال 3 اختيارات على الأقل مرتبة بالأولوية (V-02)'
          : 'Au moins 3 choix classés sont obligatoires (V-02 / RG-17).'
      );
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
      setMsg(
        lang === 'ar'
          ? 'تم إرسال بطاقة الرغبات بنجاح'
          : 'Fiche de vœux enregistrée avec succès.'
      );
    });
  }

  const campaign = data?.campaign;
  const stats = data?.stats;

  return (
    <div className="space-y-5">
      {/* Header + W0 Timeline */}
      <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ClipboardList className="h-5 w-5 text-[#00752E]" />
            <div>
              <h2 className="text-lg font-bold text-[#1D1D1F]">
                {lang === 'ar'
                  ? 'M0 — حملة الرغبات وتوزيع الأعباء والمتعاقدين'
                  : 'M0 — Campagne de vœux, Affectation des charges & Vacataires'}
              </h2>
              {campaign && (
                <p className="font-mono text-xs text-[#6E6E73]">
                  {campaign.titre} · {campaign.semestre} · Clôture : {campaign.date_cloture.slice(0, 10)}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {campaign && (
              <StatusBadge
                variant={
                  campaign.statut === 'VALIDEE' || campaign.ouverte ? 'green' : 'orange'
                }
                mono
              >
                {campaign.statut}
              </StatusBadge>
            )}
            {stats && (
              <StatusBadge variant="green" mono>
                {stats.submittedCount}/{stats.totalTeachers} ({stats.submissionRatePct}%)
              </StatusBadge>
            )}
            {isGovernance && (
              <button
                type="button"
                onClick={() =>
                  void apiDownloadBlob('/wishes/pdf', `charges-${campaign?.semestre ?? 'S5'}.pdf`)
                }
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1.5 text-xs font-semibold text-[#1D1D1F] hover:bg-[#EAEAEF] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>PDF V-08</span>
              </button>
            )}
          </div>
        </div>

        {/* W0 Timeline */}
        {data?.timeline && data.timeline.length > 0 && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {data.timeline.map((step, i) => (
              <div
                key={step.step}
                className={`rounded-2xl border p-3 text-xs ${
                  step.status === 'completed'
                    ? 'border-[#00752E]/25 bg-[#EAF6EE] text-[#005C24]'
                    : step.status === 'current'
                      ? 'border-[#0284C7]/30 bg-[#E0F2FE] text-[#0369A1]'
                      : 'border-[#E5E5EA] bg-[#FBFBFD] text-[#6E6E73]'
                }`}
              >
                <div className="font-mono text-[10px] font-bold">W0.{i + 1}</div>
                <div className="mt-0.5 font-semibold">{step.label}</div>
              </div>
            ))}
          </div>
        )}

        {msg && (
          <div className="rounded-2xl bg-[#EAF6EE] px-4 py-2.5 text-xs font-semibold text-[#005C24]">
            {msg}
          </div>
        )}
        {err && (
          <div className="rounded-2xl bg-[#FDECEB] px-4 py-2.5 text-xs font-semibold text-[#AC1300]">
            {err}
          </div>
        )}
      </section>

      {/* V-02: Permanent Teacher Ranked Wish Form */}
      {isTeacher && (
        <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#1D1D1F]">
              {lang === 'ar'
                ? 'استمارة رغبات الأستاذ الدائم (3 اختيارات على الأقل — V-02)'
                : 'Ma fiche de vœux (minimum 3 choix classés — V-02 / RG-17)'}
            </h3>
            {data?.currentTeacherStatut === 'VACATAIRE' && (
              <StatusBadge variant="orange">Vacataire (RG-22)</StatusBadge>
            )}
          </div>

          {data?.currentTeacherStatut === 'VACATAIRE' ? (
            <div className="rounded-2xl bg-[#FEF3C7] p-4 text-xs text-[#92400E]">
              Les enseignants vacataires ne soumettent pas de fiche de vœux ; le chef de département vous affecte directement sur les besoins non couverts (RG-22).
            </div>
          ) : !campaign?.ouverte ? (
            <div className="flex items-center gap-2 rounded-2xl bg-[#F5F5F7] p-4 text-xs font-medium text-[#6E6E73]">
              <Lock className="h-4 w-4" />
              <span>La campagne est clôturée : votre fiche est verrouillée.</span>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmitWish(e)} className="space-y-3">
              {choices.map((ch, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 gap-2 rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-3 sm:grid-cols-6"
                >
                  <div className="flex items-center justify-between sm:col-span-6">
                    <span className="font-mono text-xs font-bold text-[#00752E]">
                      Choix #{idx + 1} (Priorité {idx + 1})
                    </span>
                    {choices.length > 3 && (
                      <button
                        type="button"
                        onClick={() => setChoices((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-xs text-[#DC220B] hover:underline cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <select
                    value={ch.module_id}
                    onChange={(e) => {
                      const mod = data?.modules.find((m) => m.id === e.target.value);
                      setChoices((prev) =>
                        prev.map((row, i) =>
                          i === idx
                            ? {
                                ...row,
                                module_id: e.target.value,
                                specialite: mod?.specialite ?? row.specialite,
                                niveau: mod?.niveau ?? row.niveau,
                              }
                            : row
                        )
                      );
                    }}
                    className="rounded-xl border border-[#E5E5EA] bg-white px-2.5 py-1.5 text-xs sm:col-span-2"
                  >
                    {data?.modules.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.code} — {m.nom ?? m.intitule}
                      </option>
                    ))}
                  </select>

                  <select
                    value={ch.type}
                    onChange={(e) =>
                      setChoices((prev) =>
                        prev.map((row, i) =>
                          i === idx
                            ? { ...row, type: e.target.value as 'CM' | 'TD' | 'TP' }
                            : row
                        )
                      )
                    }
                    className="rounded-xl border border-[#E5E5EA] bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="CM">CM</option>
                    <option value="TD">TD</option>
                    <option value="TP">TP</option>
                  </select>

                  <select
                    value={ch.creneaux_preferes}
                    onChange={(e) =>
                      setChoices((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, creneaux_preferes: e.target.value } : row
                        )
                      )
                    }
                    className="rounded-xl border border-[#E5E5EA] bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="">Créneau préféré...</option>
                    {SLOTS_OPTIONS.map((sl) => (
                      <option key={sl} value={sl}>
                        {sl}
                      </option>
                    ))}
                  </select>

                  <select
                    value={ch.creneaux_indisponibles}
                    onChange={(e) =>
                      setChoices((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, creneaux_indisponibles: e.target.value } : row
                        )
                      )
                    }
                    className="rounded-xl border border-[#E5E5EA] bg-white px-2.5 py-1.5 text-xs sm:col-span-2"
                  >
                    <option value="">Créneau indisponible (optionnel)...</option>
                    {SLOTS_OPTIONS.map((sl) => (
                      <option key={sl} value={sl}>
                        {sl}
                      </option>
                    ))}
                  </select>
                </div>
              ))}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={addChoiceRow}
                  className="inline-flex items-center gap-1 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1.5 text-xs font-semibold text-[#1D1D1F] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Ajouter un choix</span>
                </button>
                <input
                  type="text"
                  value={remarque}
                  onChange={(e) => setRemarque(e.target.value)}
                  placeholder="Remarques complémentaires..."
                  className="flex-1 rounded-full border border-[#E5E5EA] bg-[#FBFBFD] px-3.5 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#00752E] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#005C24] cursor-pointer disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Soumettre ({choices.length} choix)</span>
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* V-01 & V-03: N1 Campaign Needs + Submission Tracking & J-2 Reminder */}
      {isN1 && campaign && (
        <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#1D1D1F]">
              V-01 / V-03 — Besoins par matière, suivi & relance des retardataires
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void runAction(async () => {
                    const r = await apiRequest<{ notifiedCount: number }>('/wishes/campaign', {
                      method: 'POST',
                      body: JSON.stringify({
                        statut: 'OUVERTE',
                        besoins: besoinsDraft,
                      }),
                    });
                    setMsg(`Besoins enregistrés & ${r.notifiedCount} enseignants permanents notifiés.`);
                  })
                }
                className="rounded-full border border-[#00752E] bg-[#EAF6EE] px-3 py-1.5 text-xs font-semibold text-[#005C24] cursor-pointer"
              >
                Enregistrer besoins & Notifier (V-01)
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
                      setMsg(`Relance J-2 envoyée à ${r.remindedCount} retardataire(s) uniquement.`);
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-full bg-[#D97706] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  <BellRing className="h-3.5 w-3.5" />
                  <span>Relancer retardataires ({stats.retardataires.length})</span>
                </button>
              )}

              {campaign.ouverte && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void runAction(async () => {
                      await apiRequest('/wishes/campaign/close', { method: 'POST' });
                      setMsg('Campagne clôturée : les fiches de vœux sont désormais verrouillées.');
                    })
                  }
                  className="rounded-full bg-[#1D1D1F] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  Clôturer la campagne
                </button>
              )}
            </div>
          </div>

          {/* Besoins editor */}
          <div className="overflow-x-auto rounded-2xl border border-[#E5E5EA]">
            <table className="w-full text-xs">
              <thead className="bg-[#F5F5F7] text-[#6E6E73]">
                <tr>
                  <th className="px-3 py-2 text-start">Matière</th>
                  <th className="px-3 py-2 text-center">Sections CM</th>
                  <th className="px-3 py-2 text-center">Groupes TD</th>
                  <th className="px-3 py-2 text-center">Groupes TP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F0F5]">
                {besoinsDraft.map((b, i) => {
                  const mod = data?.modules.find((m) => m.id === b.module_id);
                  return (
                    <tr key={b.module_id}>
                      <td className="px-3 py-2 font-semibold">
                        {mod?.code} — {mod?.nom ?? mod?.intitule}
                      </td>
                      {(['cm_sections', 'td_groupes', 'tp_groupes'] as const).map((field) => (
                        <td key={field} className="px-3 py-1.5 text-center">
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

          {/* Retardataires */}
          {stats && (
            <div className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-3 text-xs">
              <span className="font-bold text-[#1D1D1F]">Retardataires (non soumis) : </span>
              {stats.retardataires.length === 0 ? (
                <span className="text-[#00752E] font-semibold">Aucun — 100% soumis</span>
              ) : (
                <span className="text-[#D97706] font-semibold">
                  {stats.retardataires.map((r) => `${r.nom_complet} (${r.grade})`).join(', ')}
                </span>
              )}
            </div>
          )}
        </section>
      )}

      {/* V-04, V-05, V-06: Coverage Matrix & Workloads */}
      {isGovernance && (
        <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#1D1D1F]">
                V-04 / V-05 / V-06 — Proposition automatique, Vacataires & Validation
              </h3>
              <p className="text-xs text-[#6E6E73]">
                Formule RG-15 : (CM + TD × {data?.params?.ponderation_td ?? 1} + TP × {data?.params?.ponderation_tp ?? 0.75}) × 1,5h
              </p>
            </div>

            {isN1 && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void runAction(async () => {
                      await apiRequest('/wishes/allocate', { method: 'POST' });
                      setMsg('Proposition automatique générée (V-04). Vérifiez les besoins non couverts.');
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0284C7] px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Proposer affectation auto (V-04)</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void runAction(async () => {
                      const r = await apiRequest<{ validatedCount: number; notifiedTeachers: number }>(
                        '/wishes/validate',
                        { method: 'POST' }
                      );
                      setMsg(
                        `Affectation validée (${r.validatedCount} créneaux) — ${r.notifiedTeachers} enseignants notifiés. Prêt pour M1 EDT (V-07) !`
                      );
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#00752E] px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Valider et notifier (V-06)</span>
                </button>
              </div>
            )}
          </div>

          {/* Needs Coverage Table */}
          {data?.coverage && data.coverage.length > 0 && (
            <div className="overflow-x-auto rounded-2xl border border-[#E5E5EA]">
              <table className="w-full text-xs">
                <thead className="bg-[#F5F5F7] text-[#6E6E73]">
                  <tr>
                    <th className="px-3 py-2 text-start">Matière · Type</th>
                    <th className="px-3 py-2 text-center">Besoin / Affecté</th>
                    <th className="px-3 py-2 text-center">État (V-04)</th>
                    <th className="px-3 py-2 text-start">Enseignants affectés</th>
                    {isN1 && <th className="px-3 py-2 text-end">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F0F5]">
                  {data.coverage.map((row) => (
                    <tr key={`${row.module_id}-${row.type}`}>
                      <td className="px-3 py-2 font-bold">
                        {row.module_code} · {row.type}
                      </td>
                      <td className="px-3 py-2 text-center font-mono">
                        {row.assigned} / {row.needed}
                      </td>
                      <td className="px-3 py-2 text-center">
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
                            ? `NON COUVERT (-${row.missing})`
                            : row.status === 'SUR_COUVERTURE'
                              ? `SUR-COUVERTURE (+${row.excess})`
                              : 'COUVERT'}
                        </StatusBadge>
                      </td>
                      <td className="px-3 py-2 space-y-1">
                        {row.assigned_targets.length === 0 ? (
                          <span className="text-[#AC1300] font-medium">Aucun enseignant</span>
                        ) : (
                          row.assigned_targets.map((t) => (
                            <div key={t.affectation_id} className="flex items-center justify-between gap-2">
                              <span>
                                <strong>{t.cible_label}</strong> → {t.enseignant_nom}
                                {t.statut_enseignant === 'VACATAIRE' && (
                                  <span className="ms-1 rounded bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] text-[#92400E]">
                                    Vacataire
                                  </span>
                                )}
                                {t.rang_voeu && (
                                  <span className="ms-1 font-mono text-[10px] text-[#00752E]">
                                    (Vœu #{t.rang_voeu})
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
                                          ? window.prompt('Motif du retrait (RG-16) :') || 'Ajustement chef'
                                          : '';
                                      await apiRequest(`/wishes/allocations/${t.affectation_id}`, {
                                        method: 'DELETE',
                                        body: JSON.stringify({ motif }),
                                      });
                                    })
                                  }
                                  className="text-[#DC220B] hover:underline cursor-pointer"
                                >
                                  Retirer
                                </button>
                              )}
                            </div>
                          ))
                        )}
                      </td>
                      {isN1 && (
                        <td className="px-3 py-2 text-end">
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
                            className="inline-flex items-center gap-1 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-2.5 py-1 text-[11px] font-semibold text-[#1D1D1F] hover:bg-[#EAF6EE] cursor-pointer"
                          >
                            <UserPlus className="h-3 w-3" />
                            <span>{row.missing > 0 ? 'Vacataire / Affecter' : '+ Ajouter'}</span>
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Teacher Workloads Table (RG-15 & RG-18) */}
          {data?.workloads && data.workloads.length > 0 && (
            <div className="overflow-x-auto rounded-2xl border border-[#E5E5EA]">
              <table className="w-full text-xs">
                <thead className="bg-[#F5F5F7] text-[#6E6E73]">
                  <tr>
                    <th className="px-3 py-2 text-start">Enseignant</th>
                    <th className="px-3 py-2 text-center">Statut · Grade</th>
                    <th className="px-3 py-2 text-center">CM / TD / TP</th>
                    <th className="px-3 py-2 text-center">Volume (RG-15)</th>
                    <th className="px-3 py-2 text-center">Réf. (RG-18)</th>
                    <th className="px-3 py-2 text-center">Statut Charge</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F0F5]">
                  {data.workloads.map((w) => (
                    <tr key={w.enseignant_id}>
                      <td className="px-3 py-2 font-semibold">{w.enseignant_nom}</td>
                      <td className="px-3 py-2 text-center font-mono">
                        {w.statut_enseignant === 'VACATAIRE' ? 'VAC' : 'PERM'} · {w.grade}
                      </td>
                      <td className="px-3 py-2 text-center font-mono">
                        {w.nb_cm} / {w.nb_td} / {w.nb_tp}
                      </td>
                      <td className="px-3 py-2 text-center font-mono font-bold">
                        {w.volume_hebdo_h}h
                      </td>
                      <td className="px-3 py-2 text-center font-mono">{w.charge_reference_h}h</td>
                      <td className="px-3 py-2 text-center">
                        <StatusBadge
                          variant={
                            w.statut_charge === 'SURCHARGE'
                              ? 'red'
                              : w.statut_charge === 'SOUS_CHARGE'
                                ? 'orange'
                                : 'green'
                          }
                        >
                          {w.statut_charge} ({w.ecart_h > 0 ? `+${w.ecart_h}` : w.ecart_h}h)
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

      {/* Manual / Vacataire Assignment Modal */}
      {assignModal && data && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md space-y-3 rounded-3xl border border-[#E5E5EA] bg-white p-5 shadow-2xl">
            <h3 className="text-sm font-bold text-[#1D1D1F]">
              Affecter {assignModal.module_code} ({assignModal.type}) — V-04 / V-05
            </h3>
            <select
              value={assignModal.teacherId}
              onChange={(e) =>
                setAssignModal({ ...assignModal, teacherId: e.target.value })
              }
              className="w-full rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 text-xs"
            >
              <optgroup label="Vacataires (V-05 / RG-22)">
                {data.vacataires.map((v) => (
                  <option key={v.id} value={v.id}>
                    [VACATAIRE] {v.nom_complet} ({v.specialite})
                  </option>
                ))}
              </optgroup>
              <optgroup label="Enseignants Permanents">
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
              placeholder="Cible (ex: TD F05)"
              className="w-full rounded-xl border border-[#E5E5EA] px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAssignModal(null)}
                className="rounded-full bg-[#F5F5F7] px-4 py-1.5 text-xs font-semibold text-[#6E6E73]"
              >
                Annuler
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
                            ? 'Ajustement post-validation'
                            : undefined,
                      }),
                    });
                    setAssignModal(null);
                  })
                }
                className="rounded-full bg-[#00752E] px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                Affecter
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Teacher's own workload summary */}
      {isTeacher && data?.workloads && data.workloads.length > 0 && (
        <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5">
          <h3 className="text-sm font-bold text-[#1D1D1F] mb-2">Ma charge pédagogique (RG-15)</h3>
          {data.workloads.map((w) => (
            <div key={w.enseignant_id} className="flex flex-wrap items-center gap-3 text-xs">
              <StatusBadge variant="green" mono>
                {w.volume_hebdo_h}h / {w.charge_reference_h}h ({w.statut_charge})
              </StatusBadge>
              <span className="text-[#6E6E73]">
                {w.nb_cm} CM · {w.nb_td} TD · {w.nb_tp} TP · Modules : {w.modules_affectes.join(', ') || 'Aucun'}
              </span>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
