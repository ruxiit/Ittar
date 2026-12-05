'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, ChevronRight, ClipboardList, Loader2, Pencil, QrCode, Trash2, Users, UserX, Wrench, X } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { M1Labels } from './labels';
import { ALL_TIME_SLOTS, WORKING_DAYS, formatTimetableError } from './labels';
import type {
  EdtItem,
  EdtMetaResponse,
  SeanceItem,
  SlotAvailabilityResponse,
} from './types';

type EditableField = 'slot' | 'target' | 'room' | 'teacher' | 'module' | null;
type AbsenceFilter = 'ABSENT' | 'JUSTIFIE' | 'PRESENT' | 'ALL';

interface OccurrenceOption {
  id: string;
  seance_id: string;
  date_seance: string;
  creneau_horaire: string;
  statut: string;
  est_rattrapage?: boolean;
}

interface RosterStudent {
  etudiant_id: string;
  nom_complet: string;
  matricule: string | null;
  groupe_code: string | null;
  statut: 'PRESENT' | 'ABSENT' | 'JUSTIFIE' | 'PENDING';
  mode: string | null;
  mode_saisie: string | null;
  horodatage: string | null;
  moduleStats?: {
    totalAbsencesCount: number;
    maxTotalAbsences: number;
    preavisReached?: boolean;
    thresholdExceeded?: boolean;
  };
}

interface SeanceRosterResponse {
  seance_id: string;
  occurrence_id: string | null;
  occurrences: OccurrenceOption[];
  qr_actif: boolean;
  students: RosterStudent[];
  summary: {
    total: number;
    present: number;
    absent: number;
    justified: number;
    pending: number;
  };
}

interface SeanceDetailModalProps {
  seance: SeanceItem;
  edt: EdtItem | null;
  meta: EdtMetaResponse | null;
  labels: M1Labels;
  editable: boolean;
  isPublishedEdit?: boolean;
  weekContext?: { index: number; start: string; end: string } | null;
  canCancel?: boolean;
  isDepartmentHead?: boolean;
  canViewAbsences?: boolean;
  isTeacher: boolean;
  mutating: boolean;
  onClose: () => void;
  onCancelSeance: (id: string) => void;
  onRequestRattrapage?: (seance: SeanceItem) => void;
  onOpenAttendance?: (seance: SeanceItem) => void;
  onUpdated: (updated: SeanceItem, warning?: string | null) => void;
  onError: (err: unknown) => void;
}

const UTC_DAY_NAMES = ['DIMANCHE', 'LUNDI', 'MARDI', 'MERCREDI', 'JEUDI', 'VENDREDI', 'SAMEDI'];

function computeWeekDate(weekStart: string, jourSemaine: string): string {
  const startMs = Date.parse(`${weekStart.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(startMs)) return weekStart.slice(0, 10);
  const target = jourSemaine.toUpperCase();
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(startMs + i * 86400000);
    if (UTC_DAY_NAMES[d.getUTCDay()] === target) {
      return d.toISOString().slice(0, 10);
    }
  }
  return weekStart.slice(0, 10);
}

function getTypePill(type: string): string {
  const upper = type.toUpperCase();
  if (upper === 'CM') return 'bg-[#00752E] text-white';
  if (upper === 'TP') return 'bg-[#D97706] text-white';
  return 'bg-[#0284C7] text-white';
}

export function SeanceDetailModal({
  seance,
  edt,
  meta,
  labels,
  editable,
  isPublishedEdit = false,
  weekContext = null,
  canCancel = editable,
  isDepartmentHead = false,
  canViewAbsences = false,
  isTeacher,
  mutating,
  onClose,
  onCancelSeance,
  onRequestRattrapage,
  onOpenAttendance,
  onUpdated,
  onError,
}: SeanceDetailModalProps) {
  const { lang } = useLanguage();
  const [draft, setDraft] = useState<SeanceItem>(seance);
  const [activeField, setActiveField] = useState<EditableField>(null);
  const [slotDay, setSlotDay] = useState<string>(seance.jour_semaine);
  const [slotTime, setSlotTime] = useState<string>(seance.creneau_horaire);
  const [weekMotif, setWeekMotif] = useState<string>(seance.motif_modification ?? '');
  const [publishedMotif, setPublishedMotif] = useState<string>(
    'Déplacement séance publiée (E-08)'
  );

  const [availability, setAvailability] = useState<SlotAvailabilityResponse | null>(null);
  const [loadedKey, setLoadedKey] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);
  const [inlineError, setInlineError] = useState<string | null>(null);

  const isPublishedOrRattrapage =
    draft.statut.toUpperCase() === 'PUBLIEE' || draft.statut.toUpperCase() === 'RATTRAPAGE';
  const canShowAbsences = Boolean(canViewAbsences && isPublishedOrRattrapage);

  const [showAbsenceLog, setShowAbsenceLog] = useState<boolean>(
    Boolean(isDepartmentHead && canViewAbsences && isPublishedOrRattrapage)
  );
  const [selectedOccId, setSelectedOccId] = useState<string>(draft.occurrence_id ?? '');
  const [roster, setRoster] = useState<SeanceRosterResponse | null>(null);
  const [rosterLoading, setRosterLoading] = useState<boolean>(false);
  const [rosterError, setRosterError] = useState<string | null>(null);
  const [absenceFilter, setAbsenceFilter] = useState<AbsenceFilter>('ABSENT');

  const isCm = (draft.type ?? '').toUpperCase() === 'CM' || !draft.groupe_id;
  const isMaintenanceDisabled = Boolean(draft.room_maintenance_disabled);
  const edtId = edt?.id || draft.emploi_du_temps_id;
  const weekDate = useMemo(() => {
    if (!weekContext) return null;
    if (draft.date_seance) return draft.date_seance.slice(0, 10);
    return computeWeekDate(weekContext.start, draft.jour_semaine);
  }, [draft.date_seance, draft.jour_semaine, weekContext]);
  const availKey = `${edtId}|${draft.jour_semaine}|${draft.creneau_horaire}|${draft.module_id}|${draft.type}|${draft.groupe_id ?? ''}|${draft.id}|${weekDate ?? ''}`;
  const loadingAvail = Boolean(editable && activeField && loadedKey !== availKey);

  useEffect(() => {
    if (!canShowAbsences || !showAbsenceLog) return;
    let active = true;
    setRosterLoading(true);
    setRosterError(null);

    const qs = selectedOccId ? `?occurrence_id=${encodeURIComponent(selectedOccId)}` : '';
    apiRequest<SeanceRosterResponse>(`/presences/seances/${encodeURIComponent(draft.id)}/roster${qs}`)
      .then((res) => {
        if (!active) return;
        if (!selectedOccId && weekDate && res.occurrences.length > 0) {
          const weekMatch = res.occurrences.find((occ) => occ.date_seance === weekDate);
          if (weekMatch && weekMatch.id !== res.occurrence_id) {
            setSelectedOccId(weekMatch.id);
            return;
          }
        }
        setRoster(res);
        if (!selectedOccId && res.occurrence_id) {
          setSelectedOccId(res.occurrence_id);
        }
      })
      .catch((err) => {
        if (!active) return;
        setRoster(null);
        setRosterError(formatTimetableError(err, lang));
      })
      .finally(() => {
        if (active) setRosterLoading(false);
      });

    return () => {
      active = false;
    };
  }, [canShowAbsences, showAbsenceLog, draft.id, selectedOccId, weekDate, lang]);

  const filteredRosterStudents = useMemo(() => {
    const list = roster?.students ?? [];
    if (absenceFilter === 'ALL') return list;
    return list.filter((s) => s.statut === absenceFilter);
  }, [roster, absenceFilter]);

  useEffect(() => {
    if (!editable || !activeField || !edtId) return;
    let active = true;

    const params = new URLSearchParams({
      edt_id: edtId,
      jour_semaine: draft.jour_semaine,
      creneau_horaire: draft.creneau_horaire,
      module_id: draft.module_id,
      type: String(draft.type || 'CM'),
      exclude_seance_id: draft.id,
    });
    if (draft.groupe_id) params.set('groupe_id', draft.groupe_id);
    if (weekDate) params.set('date_seance', weekDate);
    if (draft.occurrence_id) params.set('exclude_occurrence_id', draft.occurrence_id);

    apiRequest<SlotAvailabilityResponse>(`/seances/availability?${params.toString()}`)
      .then((res) => {
        if (active) setAvailability(res);
      })
      .catch(() => {
        if (active) setAvailability(null);
      })
      .finally(() => {
        if (active) setLoadedKey(availKey);
      });

    return () => {
      active = false;
    };
  }, [
    activeField,
    availKey,
    draft.creneau_horaire,
    draft.groupe_id,
    draft.id,
    draft.jour_semaine,
    draft.module_id,
    draft.occurrence_id,
    draft.type,
    editable,
    edtId,
    weekDate,
  ]);

  const compatibleModules = useMemo(() => {
    if (!meta) return [];
    const semModIds =
      edt?.semestre_id && (meta.semestre_modules?.length ?? 0) > 0
        ? new Set(
            meta.semestre_modules!
              .filter((sm) => sm.semestre_id === edt.semestre_id)
              .map((sm) => sm.module_id)
          )
        : null;
    const seanceType = (draft.type ?? 'CM').toUpperCase();
    return meta.modules.filter((m) => {
      if (edt?.departement_id && m.departement_id !== edt.departement_id) return false;
      if (semModIds && semModIds.size > 0 && !semModIds.has(m.id) && m.id !== draft.module_id) {
        return false;
      }
      if (seanceType === 'EMD') return true;
      if (seanceType === 'CM') return m.has_cm !== false;
      if (seanceType === 'TD') return m.has_td !== false;
      return m.has_tp === true;
    });
  }, [draft.module_id, draft.type, edt, meta]);

  const patchField = async (
    payload: Partial<
      Pick<
        SeanceItem,
        'jour_semaine' | 'creneau_horaire' | 'module_id' | 'groupe_id' | 'enseignant_id' | 'salle_code' | 'statut'
      >
    >
  ) => {
    if (!editable || saving) return;
    setSaving(true);
    setInlineError(null);
    try {
      if (weekContext && edtId) {
        const nextDay = payload.jour_semaine ?? draft.jour_semaine;
        const nextDate = computeWeekDate(weekContext.start, nextDay);
        const origDate =
          draft.original_date ??
          draft.date_seance?.slice(0, 10) ??
          computeWeekDate(weekContext.start, seance.jour_semaine);

        const res = await apiRequest<{ seance: SeanceItem }>(
          `/edt/${encodeURIComponent(edtId)}/week-seance`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              occurrence_id: draft.occurrence_id ?? undefined,
              seance_id: draft.id,
              original_date: origDate,
              week_start: weekContext.start,
              week_end: weekContext.end,
              date_seance: nextDate,
              ...(payload.jour_semaine ? { jour_semaine: payload.jour_semaine } : {}),
              ...(payload.creneau_horaire ? { creneau_horaire: payload.creneau_horaire } : {}),
              ...(payload.salle_code ? { salle_code: payload.salle_code } : {}),
              ...(payload.enseignant_id ? { enseignant_id: payload.enseignant_id } : {}),
              ...(payload.statut ? { statut: payload.statut } : {}),
              ...(weekMotif.trim() ? { motif_modification: weekMotif.trim() } : {}),
            }),
          }
        );
        setDraft(res.seance);
        setSlotDay(res.seance.jour_semaine);
        setSlotTime(res.seance.creneau_horaire);
        setLoadedKey('');
        onUpdated(res.seance, labels.weekOverrideSavedSuccess);
        if (payload.statut === 'ANNULEE') {
          onClose();
        }
        return;
      }

      const res = await apiRequest<{
        seance: SeanceItem;
        modeDegrade?: boolean;
        warning?: string | null;
      }>(`/seances/${encodeURIComponent(draft.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...payload,
          ...(isPublishedEdit
            ? {
                allowPublishedEdit: true,
                motif: publishedMotif.trim() || 'Déplacement séance publiée (E-08)',
              }
            : {}),
        }),
      });
      setDraft(res.seance);
      setSlotDay(res.seance.jour_semaine);
      setSlotTime(res.seance.creneau_horaire);
      setLoadedKey('');
      onUpdated(res.seance, res.warning);
    } catch (err) {
      const msg = formatTimetableError(err, lang);
      setInlineError(msg);
      onError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleField = (field: EditableField) => {
    if (!editable) return;
    setInlineError(null);
    setActiveField((prev) => (prev === field ? null : field));
  };

  const handleSelectModule = (nextModuleId: string) => {
    if (!meta) return;
    const isCurrentTeacherQualified = meta.module_enseignants.some(
      (me) => me.module_id === nextModuleId && me.enseignant_id === draft.enseignant_id
    );
    if (isCurrentTeacherQualified) {
      void patchField({ module_id: nextModuleId });
    } else {
      const nextMod = meta.modules.find((m) => m.id === nextModuleId);
      setDraft((prev) => ({
        ...prev,
        module_id: nextModuleId,
        module_code: nextMod?.code ?? prev.module_code,
        module_nom: nextMod?.nom ?? nextMod?.intitule ?? prev.module_nom,
      }));
      setActiveField('teacher');
    }
  };

  const handleSelectTeacher = (nextTeacherId: string) => {
    if (draft.module_id !== seance.module_id) {
      void patchField({ module_id: draft.module_id, enseignant_id: nextTeacherId });
    } else {
      void patchField({ enseignant_id: nextTeacherId });
    }
  };

  const tileClass = (field: EditableField, disabled = false) => {
    const isActive = activeField === field;
    if (!editable || disabled) {
      return 'rounded-2xl bg-[#FBFBFD] px-3.5 py-2.5 text-start';
    }
    return `group/tile relative cursor-pointer rounded-2xl border px-3.5 py-2.5 text-start transition-all ${
      isActive
        ? 'border-[#00752E] bg-[#EAF6EE]/50 ring-2 ring-[#00752E]/20'
        : 'border-[#E5E5EA]/70 bg-[#FBFBFD] hover:border-[#00752E]/50 hover:bg-white'
    }`;
  };

  const sidebarTitle =
    activeField === 'room'
      ? labels.stepRoom
      : activeField === 'teacher'
        ? labels.stepTeacher
        : activeField === 'target'
          ? labels.stepTarget
          : activeField === 'module'
            ? labels.stepModule
            : labels.stepSlot;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-3 backdrop-blur-[3px] sm:p-4 print:hidden"
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-4xl flex-col items-stretch justify-center gap-3 sm:flex-row"
      >
        {/* Main Expanded Seance Card */}
        <motion.div
          layout
          initial={{ opacity: 0, scale: 0.94, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 6 }}
          transition={{ type: 'spring', stiffness: 360, damping: 28 }}
          className="flex w-full flex-col justify-between overflow-y-auto rounded-3xl border border-[#E5E5EA] bg-white p-5 shadow-2xl sm:w-[410px]"
        >
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-bold ${getTypePill(
                      draft.type
                    )}`}
                  >
                    {labels.sessionTypes[(draft.type ?? 'CM').toUpperCase() as 'CM' | 'TD' | 'TP' | 'EMD'] ?? draft.type}
                  </span>
                  <StatusBadge
                    variant={
                      draft.statut.toUpperCase() === 'PUBLIEE'
                        ? 'green'
                        : draft.statut.toUpperCase() === 'ANNULEE'
                          ? 'red'
                          : 'orange'
                    }
                  >
                    {labels.statuses[draft.statut] ?? draft.statut}
                  </StatusBadge>
                  <span className="font-mono text-xs font-bold text-[#00752E]">
                    {draft.module_code}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={!editable || Boolean(weekContext)}
                  onClick={() => handleToggleField('module')}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl text-start ${
                    editable && !weekContext ? 'cursor-pointer hover:text-[#00752E]' : ''
                  }`}
                >
                  <h3 className="text-base font-bold text-[#1D1D1F]">
                    {draft.module_nom ?? draft.module_code}
                  </h3>
                  {editable && !weekContext && <Pencil className="h-3.5 w-3.5 shrink-0 text-[#8E8E93]" />}
                </button>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label={labels.close}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!weekContext && isPublishedEdit && editable && (
              <div className="mt-3 space-y-1.5 rounded-2xl border border-[#D97706]/30 bg-[#FFFBEB] px-3 py-2.5">
                <div className="text-[11px] font-semibold text-[#92400E]">
                  {lang === 'ar'
                    ? 'تعديل حصة منشورة (E-08) — يُبلَّغ الأستاذ والطلبة المعنيون فقط'
                    : lang === 'fr'
                      ? 'Déplacement séance publiée (E-08) — seuls l’enseignant et les étudiants concernés seront notifiés'
                      : 'Move published session (E-08) — only concerned teacher & students will be notified'}
                </div>
                <input
                  type="text"
                  value={publishedMotif}
                  onChange={(e) => setPublishedMotif(e.target.value)}
                  placeholder="Motif du déplacement (E-08)"
                  className="w-full rounded-xl border border-[#E5E5EA] bg-white px-2.5 py-1.5 text-xs text-[#1D1D1F] outline-none focus:border-[#D97706]"
                />
              </div>
            )}

            {weekContext && editable && (
              <div className="mt-3 space-y-2 rounded-2xl border border-[#00752E]/20 bg-[#EAF6EE]/60 px-3 py-2.5">
                <div className="text-[11px] font-semibold text-[#005C24]">
                  {labels.weekLabel} S{weekContext.index} ({weekDate}) — {labels.weekEditBanner}
                </div>
                <input
                  type="text"
                  value={weekMotif}
                  onChange={(e) => setWeekMotif(e.target.value)}
                  placeholder={labels.weekMotifLabel}
                  className="w-full rounded-xl border border-[#E5E5EA] bg-white px-2.5 py-1.5 text-xs text-[#1D1D1F] outline-none focus:border-[#00752E]"
                />
              </div>
            )}

            {isMaintenanceDisabled && (
              <div className="mt-3 flex items-start justify-between gap-2 rounded-2xl border border-[#D97706]/35 bg-[#FEF3C7] px-3 py-2.5 text-[11px] text-[#92400E]">
                <div className="flex items-start gap-2">
                  <Wrench className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D97706]" />
                  <span className="font-medium leading-snug">
                    {editable ? labels.maintenanceEditableHint : labels.maintenanceReadonlyHint}
                  </span>
                </div>
                {editable && (
                  <button
                    type="button"
                    onClick={() => setActiveField('room')}
                    className="shrink-0 rounded-full bg-[#D97706] px-2.5 py-1 text-[10px] font-bold text-white hover:bg-[#B45309]"
                  >
                    {labels.reassignRoomBtn}
                  </button>
                )}
              </div>
            )}

            {inlineError && (
              <div className="mt-3 whitespace-pre-line rounded-xl bg-[#FDECEB] px-3 py-2 text-[11px] font-medium text-[#991B1B]">
                {inlineError}
              </div>
            )}

            {/* Interactive Detail Tiles */}
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={!editable}
                onClick={() => handleToggleField('slot')}
                className={`col-span-2 flex items-center justify-between gap-2 ${tileClass('slot')}`}
              >
                <div className="flex items-center gap-4">
                  <div>
                    <div className="text-[10px] font-medium text-[#8E8E93]">{labels.colDay}</div>
                    <div className="mt-0.5 text-xs font-bold text-[#1D1D1F]">
                      {labels.days[draft.jour_semaine] ?? draft.jour_semaine}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-medium text-[#8E8E93]">{labels.colTime}</div>
                    <div className="mt-0.5 font-mono text-xs font-bold text-[#1D1D1F]">
                      {draft.creneau_horaire}
                    </div>
                  </div>
                </div>
                {editable && <ChevronRight className="h-4 w-4 text-[#8E8E93]" />}
              </button>

              <button
                type="button"
                disabled={!editable || isCm}
                onClick={() => handleToggleField('target')}
                className={tileClass('target', isCm)}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-medium text-[#8E8E93]">{labels.colTarget}</span>
                  {editable && !isCm && <ChevronRight className="h-3.5 w-3.5 text-[#8E8E93]" />}
                </div>
                <div className="mt-0.5 text-xs font-bold text-[#1D1D1F]">
                  {draft.groupe_code ?? labels.sectionWide}
                </div>
                {(draft.groupe_nom || draft.section_code) && (
                  <div className="mt-0.5 truncate text-[10px] text-[#6E6E73]">
                    {draft.groupe_nom ?? draft.section_code}
                  </div>
                )}
              </button>

              <button
                type="button"
                disabled={!editable}
                onClick={() => handleToggleField('room')}
                className={`${tileClass('room')} ${
                  isMaintenanceDisabled && activeField !== 'room'
                    ? '!border-dashed !border-[#D97706] !bg-[#FFFBEB]'
                    : ''
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-medium text-[#8E8E93]">{labels.colRoom}</span>
                  {editable && <ChevronRight className="h-3.5 w-3.5 text-[#8E8E93]" />}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5">
                  <span
                    className={`font-mono text-xs font-bold ${
                      isMaintenanceDisabled ? 'line-through text-[#B45309]' : 'text-[#1D1D1F]'
                    }`}
                  >
                    {draft.salle_code}
                  </span>
                  {!weekContext && isPublishedEdit && editable && (
              <div className="mt-3 space-y-1.5 rounded-2xl border border-[#D97706]/30 bg-[#FFFBEB] px-3 py-2.5">
                <div className="text-[11px] font-semibold text-[#92400E]">
                  {lang === 'ar'
                    ? 'تعديل حصة منشورة (E-08) — يُبلَّغ الأستاذ والطلبة المعنيون فقط'
                    : lang === 'fr'
                      ? 'Déplacement séance publiée (E-08) — seuls l’enseignant et les étudiants concernés seront notifiés'
                      : 'Move published session (E-08) — only concerned teacher & students will be notified'}
                </div>
                <input
                  type="text"
                  value={publishedMotif}
                  onChange={(e) => setPublishedMotif(e.target.value)}
                  placeholder="Motif du déplacement (E-08)"
                  className="w-full rounded-xl border border-[#E5E5EA] bg-white px-2.5 py-1.5 text-xs text-[#1D1D1F] outline-none focus:border-[#D97706]"
                />
              </div>
            )}

            {weekContext && editable && (
              <div className="mt-3 space-y-2 rounded-2xl border border-[#00752E]/20 bg-[#EAF6EE]/60 px-3 py-2.5">
                <div className="text-[11px] font-semibold text-[#005C24]">
                  {labels.weekLabel} S{weekContext.index} ({weekDate}) — {labels.weekEditBanner}
                </div>
                <input
                  type="text"
                  value={weekMotif}
                  onChange={(e) => setWeekMotif(e.target.value)}
                  placeholder={labels.weekMotifLabel}
                  className="w-full rounded-xl border border-[#E5E5EA] bg-white px-2.5 py-1.5 text-xs text-[#1D1D1F] outline-none focus:border-[#00752E]"
                />
              </div>
            )}

            {isMaintenanceDisabled && (
                    <span className="rounded bg-[#FEF3C7] px-1.5 py-0.5 text-[9px] font-bold text-[#92400E]">
                      {labels.maintenance}
                    </span>
                  )}
                </div>
                {(draft.salle_nom || draft.salle_batiment) && (
                  <div className="mt-0.5 truncate text-[10px] text-[#6E6E73]">
                    {[draft.salle_nom, draft.salle_batiment].filter(Boolean).join(' · ')}
                  </div>
                )}
              </button>

              <button
                type="button"
                disabled={!editable}
                onClick={() => handleToggleField('teacher')}
                className={`col-span-2 flex items-center justify-between gap-2 ${tileClass(
                  'teacher'
                )}`}
              >
                <div>
                  <div className="text-[10px] font-medium text-[#8E8E93]">{labels.colTeacher}</div>
                  <div className="mt-0.5 text-xs font-bold text-[#1D1D1F]">
                    {draft.enseignant_nom ?? draft.enseignant_id}
                  </div>
                </div>
                {editable && <ChevronRight className="h-4 w-4 text-[#8E8E93]" />}
              </button>
            </div>
          </div>

          {(canCancel ||
            (Boolean(weekContext) && editable) ||
            canShowAbsences ||
            (isTeacher &&
              !isMaintenanceDisabled &&
              (draft.statut === 'PUBLIEE' || draft.statut === 'RATTRAPAGE') &&
              (onRequestRattrapage || onOpenAttendance))) && (
            <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-[#F0F0F5] pt-3">
              {!weekContext && isPublishedEdit && editable && (
              <div className="mt-3 space-y-1.5 rounded-2xl border border-[#D97706]/30 bg-[#FFFBEB] px-3 py-2.5">
                <div className="text-[11px] font-semibold text-[#92400E]">
                  {lang === 'ar'
                    ? 'تعديل حصة منشورة (E-08) — يُبلَّغ الأستاذ والطلبة المعنيون فقط'
                    : lang === 'fr'
                      ? 'Déplacement séance publiée (E-08) — seuls l’enseignant et les étudiants concernés seront notifiés'
                      : 'Move published session (E-08) — only concerned teacher & students will be notified'}
                </div>
                <input
                  type="text"
                  value={publishedMotif}
                  onChange={(e) => setPublishedMotif(e.target.value)}
                  placeholder="Motif du déplacement (E-08)"
                  className="w-full rounded-xl border border-[#E5E5EA] bg-white px-2.5 py-1.5 text-xs text-[#1D1D1F] outline-none focus:border-[#D97706]"
                />
              </div>
            )}

            {weekContext && editable && (
                <button
                  type="button"
                  disabled={mutating || saving}
                  onClick={() => void patchField({ statut: 'ANNULEE' })}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#FDECEB] px-4 py-1.5 text-xs font-semibold text-[#DC220B] hover:bg-[#FAD2CF]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{labels.cancel} ({labels.weekLabel} S{weekContext.index})</span>
                </button>
              )}
              {canCancel && (
                <button
                  type="button"
                  disabled={mutating || saving}
                  onClick={() => {
                    const id = draft.id;
                    onClose();
                    onCancelSeance(id);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#FDECEB] px-4 py-1.5 text-xs font-semibold text-[#DC220B] hover:bg-[#FAD2CF]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{labels.cancel}</span>
                </button>
              )}
              {canShowAbsences && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveField(null);
                    setShowAbsenceLog((prev) => !prev);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    showAbsenceLog && !activeField
                      ? 'bg-[#1D1D1F] text-white'
                      : 'bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#E5E5EA]'
                  }`}
                >
                  <ClipboardList className="h-3.5 w-3.5" />
                  <span>
                    {lang === 'ar'
                      ? 'سجل الغيابات'
                      : lang === 'fr'
                        ? 'Registre absences'
                        : 'Absence Log'}
                  </span>
                </button>
              )}
              {isTeacher &&
                !isMaintenanceDisabled &&
                (draft.statut === 'PUBLIEE' || draft.statut === 'RATTRAPAGE') &&
                onOpenAttendance && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAttendance(draft);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#00752E] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#005C24] cursor-pointer"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    <span>{lang === 'ar' ? 'الحضور / QR' : lang === 'fr' ? 'Appel QR' : 'QR Attendance'}</span>
                  </button>
                )}
              {isTeacher &&
                !isMaintenanceDisabled &&
                (draft.statut === 'PUBLIEE' || draft.statut === 'RATTRAPAGE') &&
                onRequestRattrapage && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onRequestRattrapage(draft);
                    }}
                    className="rounded-full bg-[#0284C7] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#0369A1]"
                  >
                    {labels.rattrapageBtn}
                  </button>
                )}
            </div>
          )}
        </motion.div>

        {/* Contextual Edit Sidebar Beside the Card */}
        {editable && activeField && (
          <motion.aside
            initial={{ opacity: 0, x: 16, scale: 0.97 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 12, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            className="flex w-full flex-col overflow-hidden rounded-3xl border border-[#E5E5EA] bg-white p-4 shadow-2xl sm:w-[320px]"
          >
            <div className="flex items-center justify-between border-b border-[#F0F0F5] pb-2.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#1D1D1F]">{sidebarTitle}</span>
                {(loadingAvail || saving) && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#00752E]" />
                )}
              </div>
              <button
                type="button"
                onClick={() => setActiveField(null)}
                aria-label={labels.close}
                className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="mt-3 max-h-[55vh] space-y-1.5 overflow-y-auto pr-0.5">
              {activeField === 'room' &&
                (availability?.rooms ?? []).map((r) => {
                  const isCurrent = r.code.toUpperCase() === draft.salle_code.toUpperCase();
                  return (
                    <button
                      key={r.code}
                      type="button"
                      disabled={r.disabled || saving || loadingAvail}
                      onClick={() => !isCurrent && void patchField({ salle_code: r.code })}
                      className={`flex w-full items-center justify-between rounded-2xl border px-3 py-2 text-start transition-colors ${
                        isCurrent
                          ? 'border-[#00752E] bg-[#EAF6EE] text-[#005C24]'
                          : r.disabled
                            ? 'cursor-not-allowed border-[#F0F0F5] bg-[#F5F5F7] opacity-45'
                            : 'border-[#E5E5EA] bg-[#FBFBFD] hover:border-[#00752E]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-mono text-xs font-bold text-[#1D1D1F]">
                          <span>{r.code}</span>
                          {isCurrent && <Check className="h-3.5 w-3.5 text-[#00752E]" />}
                        </div>
                        <div
                          className={`truncate text-[10px] ${
                            !isCurrent && r.disabled ? 'font-medium text-[#DC220B]' : 'text-[#6E6E73]'
                          }`}
                        >
                          {r.maintenance ? labels.maintenance : r.disabled ? r.disabledReason : r.nom}
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-[10px] text-[#6E6E73]">
                        {r.capacite} {labels.seats}
                      </span>
                    </button>
                  );
                })}

              {activeField === 'teacher' &&
                (availability?.teachers.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#6E6E73]">
                    {labels.noQualifiedTeachers}
                  </p>
                ) : (
                  (availability?.teachers ?? []).map((t) => {
                    const isCurrent = t.id === draft.enseignant_id;
                    const forbiddenByRank = t.rankAllowed === false;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        disabled={t.busy || forbiddenByRank || saving || loadingAvail}
                        onClick={() => handleSelectTeacher(t.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-start transition-colors ${
                          isCurrent
                            ? 'border-[#00752E] bg-[#EAF6EE] text-[#005C24]'
                            : t.busy || forbiddenByRank
                              ? 'cursor-not-allowed border-[#F0F0F5] bg-[#F5F5F7] opacity-45'
                              : 'border-[#E5E5EA] bg-[#FBFBFD] hover:border-[#00752E]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate text-xs font-semibold text-[#1D1D1F]">
                            {t.nom_complet}
                          </span>
                          {t.grade && (
                            <span className="shrink-0 rounded bg-[#F5F5F7] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#6E6E73]">
                              {t.grade}
                            </span>
                          )}
                          {isCurrent && <Check className="h-3.5 w-3.5 shrink-0 text-[#00752E]" />}
                        </div>
                        {forbiddenByRank ? (
                          <span className="shrink-0 rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-semibold text-[#92400E]">
                            {t.rankReason ?? labels.teacherRankLabel}
                          </span>
                        ) : t.busy ? (
                          <span className="shrink-0 rounded-full bg-[#FDECEB] px-2 py-0.5 text-[10px] font-semibold text-[#DC220B]">
                            {labels.busy}
                          </span>
                        ) : null}
                      </button>
                    );
                  })
                ))}

              {activeField === 'target' &&
                (availability?.groups ?? []).map((g) => {
                  const isCurrent = g.id === draft.groupe_id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      disabled={g.busy || saving || loadingAvail}
                      onClick={() => !isCurrent && void patchField({ groupe_id: g.id })}
                      className={`flex w-full items-center justify-between rounded-2xl border px-3 py-2.5 text-start transition-colors ${
                        isCurrent
                          ? 'border-[#00752E] bg-[#EAF6EE] text-[#005C24]'
                          : g.busy
                            ? 'cursor-not-allowed border-[#F0F0F5] bg-[#F5F5F7] opacity-45'
                            : 'border-[#E5E5EA] bg-[#FBFBFD] hover:border-[#00752E]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[#1D1D1F]">
                          <span>{g.code}</span>
                          {isCurrent && <Check className="h-3.5 w-3.5 text-[#00752E]" />}
                        </div>
                        <div className="truncate text-[10px] text-[#6E6E73]">{g.nom}</div>
                      </div>
                      {g.busy && (
                        <span className="shrink-0 rounded-full bg-[#FDECEB] px-2 py-0.5 text-[10px] font-semibold text-[#DC220B]">
                          {labels.busy}
                        </span>
                      )}
                    </button>
                  );
                })}

              {activeField === 'module' &&
                compatibleModules.map((m) => {
                  const isCurrent = m.id === draft.module_id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      disabled={saving}
                      onClick={() => !isCurrent && handleSelectModule(m.id)}
                      className={`flex w-full items-center justify-between rounded-2xl border px-3 py-2.5 text-start transition-colors ${
                        isCurrent
                          ? 'border-[#00752E] bg-[#EAF6EE]'
                          : 'border-[#E5E5EA] bg-[#FBFBFD] hover:border-[#00752E]'
                      }`}
                    >
                      <span className="truncate text-xs font-semibold text-[#1D1D1F]">
                        {m.nom ?? m.intitule ?? m.code}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] font-bold text-[#00752E]">
                        {m.code}
                      </span>
                    </button>
                  );
                })}

              {activeField === 'slot' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-1.5">
                    {WORKING_DAYS.map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setSlotDay(d)}
                        className={`rounded-xl py-1.5 text-xs font-semibold transition-colors ${
                          slotDay === d
                            ? 'bg-[#1D1D1F] text-white'
                            : 'bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F]'
                        }`}
                      >
                        {labels.days[d] ?? d}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {ALL_TIME_SLOTS.map((sl) => (
                      <button
                        key={sl}
                        type="button"
                        onClick={() => setSlotTime(sl)}
                        className={`rounded-xl py-1.5 font-mono text-[11px] font-semibold transition-colors ${
                          slotTime === sl
                            ? 'bg-[#00752E] text-white'
                            : 'bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F]'
                        }`}
                      >
                        {sl}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      void patchField({ jour_semaine: slotDay, creneau_horaire: slotTime })
                    }
                    className="w-full rounded-full bg-[#00752E] py-2 text-xs font-semibold text-white hover:bg-[#005C24] disabled:opacity-50"
                  >
                    {saving ? labels.saving : labels.save}
                  </button>
                </div>
              )}
            </div>
          </motion.aside>
        )}

        {/* Absence Log Sidebar Beside the Card */}
        {!(editable && activeField) && canShowAbsences && showAbsenceLog && (
          <motion.aside
            initial={{ opacity: 0, x: 16, scale: 0.97 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 12, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            className="flex w-full flex-col overflow-hidden rounded-3xl border border-[#E5E5EA] bg-white p-4 shadow-2xl sm:w-[370px]"
          >
            <div className="flex items-center justify-between border-b border-[#F0F0F5] pb-2.5">
              <div className="flex items-center gap-2">
                <UserX className="h-4 w-4 text-[#DC220B]" />
                <span className="text-xs font-bold text-[#1D1D1F]">
                  {lang === 'ar'
                    ? 'سجل الغيابات'
                    : lang === 'fr'
                      ? 'Registre des absences'
                      : 'Absence Log'}
                </span>
                {rosterLoading && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#00752E]" />
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowAbsenceLog(false)}
                aria-label={labels.close}
                className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Session Date Selector */}
            <div className="mt-3">
              <label className="mb-1 block text-[11px] font-semibold text-[#6E6E73]">
                {lang === 'ar'
                  ? 'تاريخ الحصة'
                  : lang === 'fr'
                    ? 'Date de la séance'
                    : 'Session Date'}
              </label>
              {roster && roster.occurrences.length > 0 ? (
                <select
                  value={selectedOccId || roster.occurrence_id || ''}
                  onChange={(e) => setSelectedOccId(e.target.value)}
                  className="w-full rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 font-mono text-xs text-[#1D1D1F] outline-none focus:border-[#00752E] focus:bg-white"
                >
                  {roster.occurrences.map((occ) => (
                    <option key={occ.id} value={occ.id}>
                      {occ.date_seance} ({occ.creneau_horaire})
                      {occ.statut === 'EFFECTUEE' ? ' ✓' : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 text-[11px] text-[#6E6E73]">
                  {rosterLoading
                    ? lang === 'ar'
                      ? 'جاري التحميل...'
                      : lang === 'fr'
                        ? 'Chargement...'
                        : 'Loading...'
                    : lang === 'ar'
                      ? 'لا توجد تواريخ مجدولة لهذه الحصة'
                      : lang === 'fr'
                        ? 'Aucune date planifiée pour cette séance'
                        : 'No scheduled dates for this session'}
                </div>
              )}
            </div>

            {/* Filter Pills */}
            {roster && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {(
                  [
                    {
                      id: 'ABSENT' as const,
                      label: lang === 'ar' ? 'الغائبون' : lang === 'fr' ? 'Absents' : 'Absent',
                      count: roster.summary.absent,
                      activeClass: 'bg-[#DC220B] text-white',
                    },
                    {
                      id: 'JUSTIFIE' as const,
                      label: lang === 'ar' ? 'مبرر' : lang === 'fr' ? 'Justifiés' : 'Justified',
                      count: roster.summary.justified,
                      activeClass: 'bg-[#0284C7] text-white',
                    },
                    {
                      id: 'PRESENT' as const,
                      label: lang === 'ar' ? 'الحاضرون' : lang === 'fr' ? 'Présents' : 'Present',
                      count: roster.summary.present,
                      activeClass: 'bg-[#00752E] text-white',
                    },
                    {
                      id: 'ALL' as const,
                      label: lang === 'ar' ? 'الكل' : lang === 'fr' ? 'Tous' : 'All',
                      count: roster.summary.total,
                      activeClass: 'bg-[#1D1D1F] text-white',
                    },
                  ]
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setAbsenceFilter(pill.id)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      absenceFilter === pill.id
                        ? pill.activeClass
                        : 'bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F]'
                    }`}
                  >
                    {pill.label} ({pill.count})
                  </button>
                ))}
              </div>
            )}

            {/* Roster / Absence List */}
            <div className="mt-3 max-h-[48vh] flex-1 space-y-1.5 overflow-y-auto pr-0.5">
              {rosterError ? (
                <div className="rounded-2xl bg-[#FDECEB] px-3 py-2.5 text-[11px] font-medium text-[#991B1B]">
                  {rosterError}
                </div>
              ) : rosterLoading && !roster ? (
                <div className="flex items-center justify-center py-8 text-xs text-[#6E6E73]">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#00752E]" />
                  <span>
                    {lang === 'ar'
                      ? 'جاري تحميل قائمة الغيابات...'
                      : lang === 'fr'
                        ? 'Chargement des absences...'
                        : 'Loading absences...'}
                  </span>
                </div>
              ) : roster && filteredRosterStudents.length === 0 ? (
                <div className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] px-3 py-6 text-center text-xs text-[#6E6E73]">
                  <Users className="mx-auto mb-1.5 h-5 w-5 text-[#8E8E93]" />
                  {absenceFilter === 'ABSENT' && roster.summary.pending > 0
                    ? lang === 'ar'
                      ? 'لم تُنهَ الحصة بعد أو لم يُسجَّل غياب لهذا التاريخ.'
                      : lang === 'fr'
                        ? 'Séance non clôturée ou aucune absence enregistrée pour cette date.'
                        : 'Session not finalized yet or no absences recorded for this date.'
                    : lang === 'ar'
                      ? 'لا توجد غيابات مسجلة في هذه الحصة.'
                      : lang === 'fr'
                        ? 'Aucun étudiant dans cette catégorie.'
                        : 'No students in this category.'}
                </div>
              ) : (
                filteredRosterStudents.map((st) => {
                  const badgeStyle =
                    st.statut === 'ABSENT'
                      ? 'bg-[#FDECEB] text-[#DC220B]'
                      : st.statut === 'JUSTIFIE'
                        ? 'bg-[#E0F2FE] text-[#0369A1]'
                        : st.statut === 'PRESENT'
                          ? 'bg-[#EAF6EE] text-[#00752E]'
                          : 'bg-[#F5F5F7] text-[#6E6E73]';
                  const badgeLabel =
                    st.statut === 'ABSENT'
                      ? lang === 'ar'
                        ? 'غائب'
                        : lang === 'fr'
                          ? 'Absent'
                          : 'Absent'
                      : st.statut === 'JUSTIFIE'
                        ? lang === 'ar'
                          ? 'مبرر'
                          : lang === 'fr'
                            ? 'Justifié'
                            : 'Justified'
                        : st.statut === 'PRESENT'
                          ? lang === 'ar'
                            ? 'حاضر'
                            : lang === 'fr'
                              ? 'Présent'
                              : 'Present'
                          : lang === 'ar'
                            ? 'قيد الانتظار'
                            : lang === 'fr'
                              ? 'En attente'
                              : 'Pending';

                  return (
                    <div
                      key={st.etudiant_id}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-[#1D1D1F]">
                          {st.nom_complet}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[#6E6E73]">
                          {st.matricule && <span className="font-mono">{st.matricule}</span>}
                          {st.groupe_code && (
                            <span className="rounded bg-[#F0F0F5] px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[#1D1D1F]">
                              {st.groupe_code}
                            </span>
                          )}
                          {st.moduleStats?.thresholdExceeded && (
                            <span className="rounded bg-[#FDECEB] px-1.5 py-0.5 text-[9px] font-bold text-[#DC220B]">
                              {lang === 'ar'
                                ? 'تجاوز العتبة'
                                : lang === 'fr'
                                  ? 'Seuil dépassé'
                                  : 'Threshold'}
                            </span>
                          )}
                          {!st.moduleStats?.thresholdExceeded && st.moduleStats?.preavisReached && (
                            <span className="rounded bg-[#FEF3C7] px-1.5 py-0.5 text-[9px] font-bold text-[#92400E]">
                              {lang === 'ar'
                                ? 'إنذار'
                                : lang === 'fr'
                                  ? 'Préavis'
                                  : 'Warning'}
                            </span>
                          )}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${badgeStyle}`}
                      >
                        {badgeLabel}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </motion.aside>
        )}
      </div>
    </motion.div>
  );
}
