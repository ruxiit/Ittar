'use client';

import React, { useMemo, useState } from 'react';
import { AlertTriangle, CalendarPlus, CheckCircle2, Radar, ShieldCheck, UserCheck } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { Lang } from '@/i18n/dictionaries';
import { StatusBadge } from '@/components/ui/StatusBadge';
import type { SeanceItem, TeacherAbsenceAlertItem } from './types';

interface TeacherAbsenceAlertsCardProps {
  absences: TeacherAbsenceAlertItem[];
  seances: SeanceItem[];
  isN1: boolean;
  isTeacher: boolean;
  onUpdated: () => void;
  onRequestRattrapage: (seance: SeanceItem) => void;
  onError: (err: unknown) => void;
}

const COPY: Record<
  Lang,
  {
    title: string;
    subtitle: string;
    scanBtn: string;
    scanningBtn: string;
    emptyState: string;
    statusSignale: string;
    statusRattrapage: string;
    statusConfirmee: string;
    statusJustifie: string;
    statusCloture: string;
    confirmBtn: string;
    replacementLabel: string;
    noReplacementOption: string;
    justifyBtn: string;
    closeBtn: string;
    requestMakeupBtn: string;
  }
> = {
  ar: {
    title: 'الكشف التلقائي لغيابات الأساتذة',
    subtitle:
      'يرصد النظام تلقائياً أي حصة منشورة انتهى توقيتها (+15 دقيقة) دون بدء QR أو تسجيل حضور أو طلب استدراك.',
    scanBtn: 'فحص الحصص الآن',
    scanningBtn: 'جاري الفحص...',
    emptyState: 'المراقبة التلقائية نشطة — لا توجد حصص فائتة غير مبررة حالياً.',
    statusSignale: 'أستاذ غائب مفترض (+15د)',
    statusRattrapage: 'تم طلب استدراك',
    statusConfirmee: 'غياب مؤكد',
    statusJustifie: 'غياب مبرّر',
    statusCloture: 'مُغلق',
    confirmBtn: 'تأكيد الغياب',
    replacementLabel: 'أستاذ بديل (اختياري)',
    noReplacementOption: 'بدون بديل',
    justifyBtn: 'تبرير',
    closeBtn: 'إغلاق',
    requestMakeupBtn: 'طلب استدراك / تعويض',
  },
  fr: {
    title: 'Détection automatique des absences enseignants (+15 min)',
    subtitle:
      'Détecte automatiquement les séances sans appel QR ni présence après +15 min et alerte le Chef de Département.',
    scanBtn: 'Analyser maintenant',
    scanningBtn: 'Analyse...',
    emptyState: 'Surveillance automatique active — aucune séance manquée non justifiée.',
    statusSignale: 'Enseignant absent présumé',
    statusRattrapage: 'Rattrapage demandé',
    statusConfirmee: 'Absence confirmée',
    statusJustifie: 'Justifiée',
    statusCloture: 'Clôturée',
    confirmBtn: "Confirmer l'absence",
    replacementLabel: 'Remplaçant (bonus)',
    noReplacementOption: 'Aucun remplaçant',
    justifyBtn: 'Justifier',
    closeBtn: 'Clôturer',
    requestMakeupBtn: 'Demander rattrapage',
  },
  en: {
    title: 'Automatic Teacher Absence Detection (+15 min)',
    subtitle:
      'Automatically flags sessions with no QR call or attendance after +15 min and alerts the Department Head.',
    scanBtn: 'Scan Now',
    scanningBtn: 'Scanning...',
    emptyState: 'Auto-monitoring active — no unaddressed missed sessions detected.',
    statusSignale: 'Presumed Teacher Absence',
    statusRattrapage: 'Makeup Requested',
    statusConfirmee: 'Absence Confirmed',
    statusJustifie: 'Justified',
    statusCloture: 'Closed',
    confirmBtn: 'Confirm Absence',
    replacementLabel: 'Replacement (Bonus)',
    noReplacementOption: 'No replacement',
    justifyBtn: 'Justify',
    closeBtn: 'Close',
    requestMakeupBtn: 'Request Makeup',
  },
};

export function TeacherAbsenceAlertsCard({
  absences,
  seances,
  isN1,
  isTeacher,
  onUpdated,
  onRequestRattrapage,
  onError,
}: TeacherAbsenceAlertsCardProps) {
  const { lang } = useLanguage();
  const c = COPY[lang];
  const [scanning, setScanning] = useState(false);
  const [busyOccId, setBusyOccId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [candidatesBySeance, setCandidatesBySeance] = useState<
    Record<string, Array<{ id: string; nom_complet: string; specialite: string }>>
  >({});
  const [selectedReplacement, setSelectedReplacement] = useState<Record<string, string>>({});

  const seancesById = useMemo(() => new Map(seances.map((s) => [s.id, s])), [seances]);
  const INITIAL_VISIBLE_COUNT = 10;
  const visibleAbsences = showAll ? absences : absences.slice(0, INITIAL_VISIBLE_COUNT);

  if (!isN1 && absences.length === 0) {
    return null;
  }

  const handleScan = async () => {
    setScanning(true);
    try {
      await apiRequest('/rattrapages/teacher-absences/scan', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      onUpdated();
    } catch (err) {
      onError(err);
    } finally {
      setScanning(false);
    }
  };

  const loadReplacementCandidates = async (seanceId: string) => {
    if (candidatesBySeance[seanceId]) return;
    try {
      const res = await apiRequest<{
        candidates: Array<{ id: string; nom_complet: string; specialite: string }>;
      }>(`/rattrapages/teacher-absences/${encodeURIComponent(seanceId)}/replacement-candidates`);
      setCandidatesBySeance((prev) => ({ ...prev, [seanceId]: res.candidates ?? [] }));
    } catch {
      setCandidatesBySeance((prev) => ({ ...prev, [seanceId]: [] }));
    }
  };

  const handleResolve = async (
    occurrenceId: string,
    statut: 'CONFIRMEE' | 'JUSTIFIE' | 'CLOTURE',
    remplacantId?: string
  ) => {
    setBusyOccId(occurrenceId);
    try {
      await apiRequest(
        `/rattrapages/teacher-absences/${encodeURIComponent(occurrenceId)}/resolve`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            statut,
            ...(remplacantId ? { remplacant_id: remplacantId } : {}),
          }),
        }
      );
      onUpdated();
    } catch (err) {
      onError(err);
    } finally {
      setBusyOccId(null);
    }
  };

  const statusBadge = (statut: string) => {
    if (statut === 'CONFIRMEE') return { variant: 'red' as const, label: c.statusConfirmee };
    if (statut === 'JUSTIFIE') return { variant: 'green' as const, label: c.statusJustifie };
    if (statut === 'CLOTURE') return { variant: 'green' as const, label: c.statusCloture };
    if (statut === 'RATTRAPAGE_DEMANDE') {
      return { variant: 'orange' as const, label: c.statusRattrapage };
    }
    return { variant: 'red' as const, label: c.statusSignale };
  };

  return (
    <div className="space-y-3 rounded-3xl border border-[#E5E5EA] bg-[#FBFBFD] p-4 print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Radar className="h-4 w-4 shrink-0 text-[#00752E]" />
            <h3 className="text-xs font-bold text-[#1D1D1F]">{c.title}</h3>
          </div>
          <p className="mt-0.5 text-[11px] text-[#6E6E73]">{c.subtitle}</p>
        </div>

        <button
          type="button"
          disabled={scanning}
          onClick={() => void handleScan()}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#1D1D1F] hover:border-[#00752E]/40 hover:text-[#00752E] disabled:opacity-50 cursor-pointer"
        >
          <Radar className={`h-3.5 w-3.5 ${scanning ? 'animate-spin text-[#00752E]' : ''}`} />
          <span>{scanning ? c.scanningBtn : c.scanBtn}</span>
        </button>
      </div>

      {absences.length === 0 ? (
        <div className="flex items-center gap-2 rounded-2xl border border-[#E5E5EA] bg-white px-3.5 py-2.5 text-[11px] text-[#6E6E73]">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#00752E]" />
          <span>{c.emptyState}</span>
        </div>
      ) : (
        <div className="space-y-2">
          {visibleAbsences.map((ab) => {
            const badge = statusBadge(ab.statut);
            const matchedSeance = seancesById.get(ab.seance_id) ?? null;
            const isBusy = busyOccId === ab.occurrence_id;
            const isOpen = ab.statut === 'SIGNALE' || ab.statut === 'RATTRAPAGE_DEMANDE';

            return (
              <div
                key={ab.id}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-[#E5E5EA] bg-white p-3 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge variant={badge.variant}>{badge.label}</StatusBadge>
                    <span className="font-mono text-xs font-bold text-[#1D1D1F]">
                      {ab.module_code} ({ab.seance_type})
                    </span>
                    <span className="text-xs font-medium text-[#1D1D1F]">
                      {ab.enseignant_nom}
                    </span>
                    {ab.groupe_code && (
                      <span className="rounded-md bg-[#F5F5F7] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#6E6E73]">
                        {ab.groupe_code}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#6E6E73]">
                    <AlertTriangle className="h-3 w-3 text-[#D97706]" />
                    <span className="font-mono">
                      {ab.date_seance} · {ab.creneau_horaire} · {ab.salle_code}
                    </span>
                    {ab.motif_resolution && (
                      <span className="text-[#1D1D1F]">· {ab.motif_resolution}</span>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  {isTeacher && ab.statut === 'SIGNALE' && matchedSeance && (
                    <button
                      type="button"
                      onClick={() => onRequestRattrapage(matchedSeance)}
                      className="inline-flex items-center gap-1 rounded-full bg-[#00752E] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#005C24] cursor-pointer"
                    >
                      <CalendarPlus className="h-3.5 w-3.5" />
                      <span>{c.requestMakeupBtn}</span>
                    </button>
                  )}

                  {isN1 && isOpen && (
                    <>
                      <select
                        value={selectedReplacement[ab.occurrence_id] ?? ''}
                        onFocus={() => void loadReplacementCandidates(ab.seance_id)}
                        onMouseEnter={() => void loadReplacementCandidates(ab.seance_id)}
                        onChange={(e) =>
                          setSelectedReplacement((prev) => ({
                            ...prev,
                            [ab.occurrence_id]: e.target.value,
                          }))
                        }
                        aria-label={c.replacementLabel}
                        className="rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-2.5 py-1 text-[11px] font-medium text-[#1D1D1F]"
                      >
                        <option value="">{c.noReplacementOption}</option>
                        {(candidatesBySeance[ab.seance_id] ?? []).map((cand) => (
                          <option key={cand.id} value={cand.id}>
                            {cand.nom_complet}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void handleResolve(
                            ab.occurrence_id,
                            'CONFIRMEE',
                            selectedReplacement[ab.occurrence_id] || undefined
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-[#DC220B]/30 bg-[#FDECEB] px-3 py-1.5 text-[11px] font-semibold text-[#AC1300] hover:bg-[#DC220B] hover:text-white disabled:opacity-50 cursor-pointer"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        <span>{c.confirmBtn}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleResolve(ab.occurrence_id, 'JUSTIFIE')}
                        className="inline-flex items-center gap-1 rounded-full border border-[#00752E]/30 bg-[#EAF6EE] px-3 py-1.5 text-[11px] font-semibold text-[#00752E] hover:bg-[#00752E] hover:text-white disabled:opacity-50 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{c.justifyBtn}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleResolve(ab.occurrence_id, 'CLOTURE')}
                        className="inline-flex items-center gap-1 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1.5 text-[11px] font-semibold text-[#6E6E73] hover:text-[#1D1D1F] disabled:opacity-50 cursor-pointer"
                      >
                        <span>{c.closeBtn}</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
          {absences.length > INITIAL_VISIBLE_COUNT && (
            <button
              type="button"
              onClick={() => setShowAll((prev) => !prev)}
              className="w-full rounded-2xl border border-[#E5E5EA] bg-white px-3 py-2 text-center text-xs font-semibold text-[#00752E] transition-colors hover:bg-[#EAF6EE] cursor-pointer"
            >
              {showAll
                ? lang === 'ar'
                  ? 'عرض أقل'
                  : lang === 'fr'
                    ? 'Afficher moins'
                    : 'Show less'
                : lang === 'ar'
                  ? `عرض الكل (${absences.length})`
                  : lang === 'fr'
                    ? `Afficher tout (${absences.length})`
                    : `Show all (${absences.length})`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
