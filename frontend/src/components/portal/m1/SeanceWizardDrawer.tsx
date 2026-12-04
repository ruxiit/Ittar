'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Check, Loader2, X } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { M1Labels } from './labels';
import { ALL_TIME_SLOTS, WORKING_DAYS, formatTimetableError } from './labels';
import type {
  EdtItem,
  EdtMetaResponse,
  SeanceType,
  SlotAvailabilityResponse,
} from './types';

interface SeanceWizardDrawerProps {
  open: boolean;
  edt: EdtItem;
  meta: EdtMetaResponse;
  labels: M1Labels;
  initialDay: string;
  initialSlot: string;
  onClose: () => void;
  onCreated: (res: { modeDegrade?: boolean; warning?: string | null }) => void;
  onError: (err: unknown) => void;
}

type WizardStep = 'type' | 'module' | 'target' | 'teacher' | 'room';

export function SeanceWizardDrawer({
  open,
  edt,
  meta,
  labels,
  initialDay,
  initialSlot,
  onClose,
  onCreated,
  onError,
}: SeanceWizardDrawerProps) {
  const { lang } = useLanguage();
  const [day, setDay] = useState(initialDay);
  const [slot, setSlot] = useState(initialSlot);
  const [step, setStep] = useState<WizardStep>('type');

  const [type, setType] = useState<SeanceType | null>(null);
  const [moduleId, setModuleId] = useState<string>('');
  const [groupeId, setGroupeId] = useState<string | null>(null);
  const [teacherId, setTeacherId] = useState<string>('');

  const [availability, setAvailability] = useState<SlotAvailabilityResponse | null>(null);
  const [loadedKey, setLoadedKey] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);

  const availKey = `${edt.id}|${day}|${slot}|${moduleId}|${type ?? ''}|${groupeId ?? ''}`;
  const loadingAvail = open && loadedKey !== availKey;

  useEffect(() => {
    if (!open || !edt.id || !day || !slot) return;
    let active = true;

    const params = new URLSearchParams({
      edt_id: edt.id,
      jour_semaine: day,
      creneau_horaire: slot,
    });
    if (moduleId) params.set('module_id', moduleId);
    if (type) params.set('type', type);
    if (groupeId) params.set('groupe_id', groupeId);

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
  }, [open, edt.id, day, slot, moduleId, type, groupeId, availKey]);

  const currentSection = useMemo(
    () => meta.sections.find((s) => s.id === edt.section_id) ?? null,
    [edt.section_id, meta.sections]
  );

  const compatibleModules = useMemo(() => {
    const deptModules = meta.modules.filter(
      (m) => !edt.departement_id || m.departement_id === edt.departement_id
    );
    if (!type) return deptModules;
    return deptModules.filter((m) => {
      if (type === 'CM') return m.has_cm !== false;
      if (type === 'TD') return m.has_td !== false;
      return m.has_tp === true;
    });
  }, [edt.departement_id, meta.modules, type]);

  const selectedModule = useMemo(
    () => meta.modules.find((m) => m.id === moduleId) ?? null,
    [meta.modules, moduleId]
  );

  const selectedGroup = useMemo(
    () => (groupeId ? meta.groupes.find((g) => g.id === groupeId) ?? null : null),
    [groupeId, meta.groupes]
  );

  const selectedTeacher = useMemo(
    () => meta.enseignants.find((t) => t.id === teacherId) ?? null,
    [meta.enseignants, teacherId]
  );

  if (!open) return null;

  const handleSlotChange = (nextDay: string, nextSlot: string) => {
    setDay(nextDay);
    setSlot(nextSlot);
    setAvailability(null);
    setInlineError(null);
    setType(null);
    setModuleId('');
    setGroupeId(null);
    setTeacherId('');
    setStep('type');
  };

  const handleSelectType = (nextType: SeanceType) => {
    setInlineError(null);
    setType(nextType);
    setModuleId('');
    setGroupeId(null);
    setTeacherId('');
    setStep('module');
  };

  const handleSelectModule = (nextModuleId: string) => {
    setInlineError(null);
    setModuleId(nextModuleId);
    setTeacherId('');
    if (type === 'CM') {
      setGroupeId(null);
      setStep('teacher');
    } else {
      setGroupeId(null);
      setStep('target');
    }
  };

  const handleSelectGroup = (nextGroupeId: string) => {
    setInlineError(null);
    setGroupeId(nextGroupeId);
    setTeacherId('');
    setStep('teacher');
  };

  const handleSelectTeacher = (nextTeacherId: string) => {
    setInlineError(null);
    setTeacherId(nextTeacherId);
    setStep('room');
  };

  const handleSelectRoom = async (roomCode: string) => {
    if (!type || !moduleId || !teacherId || saving) return;
    if (type !== 'CM' && !groupeId) return;

    setSaving(true);
    setInlineError(null);
    try {
      const res = await apiRequest<{ modeDegrade?: boolean; warning?: string | null }>(
        '/seances',
        {
          method: 'POST',
          body: JSON.stringify({
            emploi_du_temps_id: edt.id,
            section_id: edt.section_id,
            module_id: moduleId,
            groupe_id: type === 'CM' ? null : groupeId,
            enseignant_id: teacherId,
            salle_code: roomCode,
            type,
            jour_semaine: day,
            creneau_horaire: slot,
          }),
        }
      );
      onCreated(res);
      onClose();
    } catch (err) {
      setInlineError(formatTimetableError(err, lang));
      onError(err);
    } finally {
      setSaving(false);
    }
  };

  const stepsOrder: Array<{ id: WizardStep; label: string; done: boolean }> = [
    { id: 'type', label: labels.stepType, done: Boolean(type) },
    { id: 'module', label: labels.stepModule, done: Boolean(moduleId) },
    ...(type !== 'CM'
      ? [{ id: 'target' as WizardStep, label: labels.stepTarget, done: Boolean(groupeId) }]
      : []),
    { id: 'teacher', label: labels.stepTeacher, done: Boolean(teacherId) },
    { id: 'room', label: labels.stepRoom, done: false },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/25 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={labels.wizardTitle}
    >
      <div className="w-full max-w-lg overflow-hidden rounded-t-3xl border border-[#E5E5EA] bg-white shadow-2xl sm:rounded-3xl">
        {/* Clean Minimal Header */}
        <div className="flex items-center justify-between border-b border-[#F0F0F5] px-5 py-4">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-[#1D1D1F]">{labels.wizardTitle}</h3>
            {currentSection && (
              <div className="mt-0.5 text-xs text-[#6E6E73]">{currentSection.nom}</div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={labels.close}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {inlineError && (
            <div
              role="alert"
              className="whitespace-pre-line rounded-xl border border-[#DC220B]/20 bg-[#FDECEB] px-3 py-2 text-[11px] font-medium text-[#991B1B]"
            >
              {inlineError}
            </div>
          )}

          {/* Slot Selector (Always Editable) */}
          <div className="grid grid-cols-2 gap-2.5">
            <select
              aria-label={labels.colDay}
              value={day}
              onChange={(e) => handleSlotChange(e.target.value, slot)}
              className="rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 text-xs font-semibold text-[#1D1D1F] outline-none focus:border-[#00752E]"
            >
              {WORKING_DAYS.map((d) => (
                <option key={d} value={d}>
                  {labels.days[d] ?? d}
                </option>
              ))}
            </select>
            <select
              aria-label={labels.colTime}
              value={slot}
              onChange={(e) => handleSlotChange(day, e.target.value)}
              className="rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 font-mono text-xs font-semibold text-[#1D1D1F] outline-none focus:border-[#00752E]"
            >
              {ALL_TIME_SLOTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          {/* Minimal Step Breadcrumb */}
          <div className="flex flex-wrap items-center gap-1.5">
            {stepsOrder.map((st, idx) => {
              const active = step === st.id;
              const clickable = st.done || idx === 0;
              return (
                <button
                  key={st.id}
                  type="button"
                  disabled={!clickable}
                  onClick={() => {
                    if (clickable) {
                      setInlineError(null);
                      setStep(st.id);
                    }
                  }}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    active
                      ? 'bg-[#1D1D1F] text-white'
                      : st.done
                        ? 'bg-[#EAF6EE] text-[#00752E]'
                        : 'bg-[#F5F5F7] text-[#8E8E93]'
                  }`}
                >
                  {st.done && !active && <Check className="h-3 w-3" />}
                  <span>{st.label}</span>
                </button>
              );
            })}
            {loadingAvail && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#00752E]" />}
          </div>

          {/* Selected Summary Pills */}
          {(type || selectedModule || selectedGroup || selectedTeacher) && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-[#FBFBFD] px-3 py-2 text-[11px] font-medium text-[#1D1D1F]">
              {type && <span className="rounded-md bg-[#1D1D1F] px-2 py-0.5 font-mono text-white">{labels.sessionTypes[type]}</span>}
              {selectedModule && <span>{selectedModule.code}</span>}
              {type === 'CM' && <span className="text-[#6E6E73]">· {currentSection?.code}</span>}
              {selectedGroup && <span className="text-[#6E6E73]">· {selectedGroup.code}</span>}
              {selectedTeacher && <span className="text-[#6E6E73]">· {selectedTeacher.nom_complet}</span>}
            </div>
          )}

          {/* Step Body */}
          <div className="max-h-72 overflow-y-auto pr-0.5">
            {loadingAvail && (
              <div className="mb-2 flex items-center gap-2 rounded-xl bg-[#F5F5F7] px-3 py-1.5 text-[11px] font-medium text-[#6E6E73]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#00752E]" />
                <span>...</span>
              </div>
            )}

            {step === 'type' && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-3 gap-2.5">
                  {(['CM', 'TD', 'TP'] as SeanceType[]).map((t) => {
                    const validDay = availability?.validDay !== false;
                    const allowed =
                      !loadingAvail &&
                      validDay &&
                      (t === 'CM'
                        ? availability?.cmAllowed !== false
                        : availability?.tdTpAllowed !== false);
                    const reason =
                      t === 'CM'
                        ? availability?.cmBlockedReason
                        : availability?.tdTpBlockedReason;
                    return (
                      <button
                        key={t}
                        type="button"
                        disabled={!allowed}
                        onClick={() => handleSelectType(t)}
                        className={`flex flex-col items-center justify-center rounded-2xl border p-4 text-center transition-all ${
                          allowed
                            ? 'border-[#E5E5EA] bg-[#FBFBFD] hover:border-[#00752E] hover:bg-[#EAF6EE]/50'
                            : 'cursor-not-allowed border-[#F0F0F5] bg-[#F5F5F7] opacity-45'
                        }`}
                      >
                        <span className="font-mono text-base font-bold text-[#1D1D1F]">{labels.sessionTypes[t]}</span>
                        {!loadingAvail && !allowed && reason && (
                          <span className="mt-1 line-clamp-2 rounded-full bg-[#FDECEB] px-2 py-0.5 text-[10px] font-semibold text-[#DC220B]">
                            {labels.busy}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                {!loadingAvail && (availability?.cmBlockedReason || availability?.tdTpBlockedReason) && (
                  <div className="space-y-1 rounded-xl border border-[#D97706]/25 bg-[#FFFBEB] px-3 py-2 text-[11px] text-[#92400E]">
                    {availability?.cmBlockedReason && (
                      <div>
                        <strong className="font-mono">{labels.sessionTypes.CM}:</strong>{' '}
                        {availability.cmBlockedReason}
                      </div>
                    )}
                    {availability?.tdTpBlockedReason && (
                      <div>
                        <strong className="font-mono">{labels.sessionTypes.TD}/{labels.sessionTypes.TP}:</strong>{' '}
                        {availability.tdTpBlockedReason}
                      </div>
                    )}
                  </div>
                )}
                {type === 'CM' && (
                  <p className="text-[11px] text-[#6E6E73]">{labels.cmExclusiveHint}</p>
                )}
              </div>
            )}

            {step === 'module' && (
              <div className="space-y-1.5">
                {compatibleModules.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#6E6E73]">
                    {labels.noModulesForType}
                  </p>
                ) : (
                  compatibleModules.map((mod) => (
                    <button
                      key={mod.id}
                      type="button"
                      disabled={loadingAvail}
                      onClick={() => handleSelectModule(mod.id)}
                      className="flex w-full items-center justify-between rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] px-3.5 py-2.5 text-start transition-colors hover:border-[#00752E] hover:bg-[#EAF6EE]/40 disabled:opacity-50"
                    >
                      <span className="text-xs font-semibold text-[#1D1D1F]">
                        {mod.nom ?? mod.intitule ?? mod.code}
                      </span>
                      <span className="font-mono text-[11px] font-bold text-[#00752E]">
                        {mod.code}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}

            {step === 'target' && (
              <div className="space-y-1.5">
                {(availability?.groups ?? []).map((grp) => (
                  <button
                    key={grp.id}
                    type="button"
                    disabled={loadingAvail || grp.busy}
                    onClick={() => handleSelectGroup(grp.id)}
                    className={`flex w-full items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-start transition-colors ${
                      loadingAvail || grp.busy
                        ? 'cursor-not-allowed border-[#F0F0F5] bg-[#F5F5F7] opacity-45'
                        : 'border-[#E5E5EA] bg-[#FBFBFD] hover:border-[#00752E] hover:bg-[#EAF6EE]/40'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-semibold text-[#1D1D1F]">{grp.code}</div>
                      <div className="text-[11px] text-[#6E6E73]">{grp.nom}</div>
                    </div>
                    {grp.busy ? (
                      <span className="max-w-[55%] truncate rounded-full bg-[#FDECEB] px-2 py-0.5 text-[10px] font-semibold text-[#DC220B]">
                        {labels.busy}
                        {grp.busyReason ? ` · ${grp.busyReason}` : ''}
                      </span>
                    ) : (
                      <span className="font-mono text-[11px] text-[#6E6E73]">
                        {grp.effectif_max}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}

            {step === 'teacher' && (
              <div className="space-y-1.5">
                {!availability || availability.teachers.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#6E6E73]">
                    {labels.noQualifiedTeachers}
                  </p>
                ) : (
                  availability.teachers.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      disabled={loadingAvail || t.busy}
                      onClick={() => handleSelectTeacher(t.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-start transition-colors ${
                        loadingAvail || t.busy
                          ? 'cursor-not-allowed border-[#F0F0F5] bg-[#F5F5F7] opacity-45'
                          : 'border-[#E5E5EA] bg-[#FBFBFD] hover:border-[#00752E] hover:bg-[#EAF6EE]/40'
                      }`}
                    >
                      <span className="text-xs font-semibold text-[#1D1D1F]">
                        {t.nom_complet}
                      </span>
                      {t.busy && (
                        <span className="max-w-[55%] truncate rounded-full bg-[#FDECEB] px-2 py-0.5 text-[10px] font-semibold text-[#DC220B]">
                          {labels.busy}
                          {t.busyReason ? ` · ${t.busyReason}` : ''}
                        </span>
                      )}
                    </button>
                  ))
                )}
              </div>
            )}

            {step === 'room' && (
              <div className="space-y-2">
                {saving && (
                  <div className="flex items-center gap-2 rounded-xl bg-[#EAF6EE] px-3 py-2 text-xs font-semibold text-[#00752E]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>{labels.saving}</span>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  {(availability?.rooms ?? []).map((r) => (
                    <button
                      key={r.code}
                      type="button"
                      disabled={loadingAvail || r.disabled || saving}
                      onClick={() => void handleSelectRoom(r.code)}
                      className={`flex flex-col justify-between rounded-2xl border p-3 text-start transition-colors ${
                        loadingAvail || r.disabled || saving
                          ? 'cursor-not-allowed border-[#F0F0F5] bg-[#F5F5F7] opacity-45'
                          : 'border-[#E5E5EA] bg-[#FBFBFD] hover:border-[#00752E] hover:bg-[#EAF6EE]/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono text-xs font-bold text-[#1D1D1F]">
                          {r.code}
                        </span>
                        <span className="font-mono text-[10px] text-[#6E6E73]">
                          {r.capacite} {labels.seats}
                        </span>
                      </div>
                      <div
                        className={`mt-1 truncate text-[11px] ${
                          r.disabled ? 'font-medium text-[#DC220B]' : 'text-[#6E6E73]'
                        }`}
                      >
                        {r.maintenance ? labels.maintenance : r.disabled ? r.disabledReason : r.nom}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
