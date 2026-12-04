'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Check, Loader2, X } from 'lucide-react';
import { ApiError, apiRequest } from '@/lib/api';
import type { M1Labels } from './labels';
import { ALL_TIME_SLOTS, WORKING_DAYS } from './labels';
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
  weekContext?: { index: number; start: string; end: string } | null;
  onClose: () => void;
  onCreated: (res: { modeDegrade?: boolean; warning?: string | null }) => void;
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

type WizardStep = 'type' | 'module' | 'target' | 'teacher' | 'room';

export function SeanceWizardDrawer({
  open,
  edt,
  meta,
  labels,
  initialDay,
  initialSlot,
  weekContext = null,
  onClose,
  onCreated,
  onError,
}: SeanceWizardDrawerProps) {
  const [day, setDay] = useState(initialDay);
  const [slot, setSlot] = useState(initialSlot);
  const [step, setStep] = useState<WizardStep>('type');

  const [type, setType] = useState<SeanceType | null>(null);
  const [moduleId, setModuleId] = useState<string>('');
  const [groupeId, setGroupeId] = useState<string | null>(null);
  const [teacherId, setTeacherId] = useState<string>('');
  const [weekMotif, setWeekMotif] = useState<string>('');

  const [availability, setAvailability] = useState<SlotAvailabilityResponse | null>(null);
  const [loadedKey, setLoadedKey] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [resolutions, setResolutions] = useState<
    Array<{
      id: string;
      jour_semaine: string;
      creneau_horaire: string;
      salle_code: string;
      label: string;
    }>
  >([]);
  const [conflictMsg, setConflictMsg] = useState<string | null>(null);

  const weekDate = useMemo(
    () => (weekContext ? computeWeekDate(weekContext.start, day) : null),
    [day, weekContext]
  );

  const availKey = `${edt.id}|${day}|${slot}|${moduleId}|${type ?? ''}|${groupeId ?? ''}|${weekDate ?? ''}`;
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
    if (weekDate) params.set('date_seance', weekDate);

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
  }, [open, edt.id, day, slot, moduleId, type, groupeId, weekDate, availKey]);

  const currentSection = useMemo(
    () => meta.sections.find((s) => s.id === edt.section_id) ?? null,
    [edt.section_id, meta.sections]
  );

  const compatibleModules = useMemo(() => {
    const semModIds =
      edt.semestre_id && (meta.semestre_modules?.length ?? 0) > 0
        ? new Set(
            meta.semestre_modules!
              .filter((sm) => sm.semestre_id === edt.semestre_id)
              .map((sm) => sm.module_id)
          )
        : null;

    const deptModules = meta.modules.filter((m) => {
      if (edt.departement_id && m.departement_id !== edt.departement_id) return false;
      if (semModIds && semModIds.size > 0 && !semModIds.has(m.id)) return false;
      return true;
    });
    if (!type) return deptModules;
    return deptModules.filter((m) => {
      if (type === 'EMD') return true;
      if (type === 'CM') return m.has_cm !== false;
      if (type === 'TD') return m.has_td !== false;
      return m.has_tp === true;
    });
  }, [edt.departement_id, edt.semestre_id, meta.modules, meta.semestre_modules, type]);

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

  const resetSelectionsOnSlotChange = () => {
    setType(null);
    setModuleId('');
    setGroupeId(null);
    setTeacherId('');
    setResolutions([]);
    setConflictMsg(null);
    setStep('type');
  };

  const handleSelectType = (nextType: SeanceType) => {
    setType(nextType);
    setModuleId('');
    setGroupeId(null);
    setTeacherId('');
    setResolutions([]);
    setConflictMsg(null);
    setStep('module');
  };

  const handleSelectModule = (nextModuleId: string) => {
    setModuleId(nextModuleId);
    setTeacherId('');
    if (type === 'CM' || type === 'EMD') {
      setGroupeId(null);
      setStep('teacher');
    } else {
      setGroupeId(null);
      setStep('target');
    }
  };

  const handleSelectGroup = (nextGroupeId: string) => {
    setGroupeId(nextGroupeId);
    setTeacherId('');
    setStep('teacher');
  };

  const handleSelectTeacher = (nextTeacherId: string) => {
    setTeacherId(nextTeacherId);
    setStep('room');
  };

  const submitSeance = async (targetDay: string, targetSlot: string, roomCode: string) => {
    if (!type || !moduleId || !teacherId || saving) return;
    if (type !== 'CM' && type !== 'EMD' && !groupeId) return;

    setSaving(true);
    setConflictMsg(null);
    setResolutions([]);
    try {
      const targetEndpoint = weekContext
        ? `/edt/${encodeURIComponent(edt.id)}/week-seances`
        : '/seances';
      const payload = weekContext
        ? {
            date_seance: computeWeekDate(weekContext.start, targetDay),
            week_start: weekContext.start,
            week_end: weekContext.end,
            jour_semaine: targetDay,
            creneau_horaire: targetSlot,
            module_id: moduleId,
            type,
            groupe_id: type === 'CM' || type === 'EMD' ? null : groupeId,
            enseignant_id: teacherId,
            salle_code: roomCode,
            ...(weekMotif.trim() ? { motif_modification: weekMotif.trim() } : {}),
          }
        : {
            emploi_du_temps_id: edt.id,
            section_id: edt.section_id,
            module_id: moduleId,
            groupe_id: type === 'CM' || type === 'EMD' ? null : groupeId,
            enseignant_id: teacherId,
            salle_code: roomCode,
            type,
            jour_semaine: targetDay,
            creneau_horaire: targetSlot,
          };

      const res = await apiRequest<{ modeDegrade?: boolean; warning?: string | null }>(
        targetEndpoint,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      onCreated(res);
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && Array.isArray(err.data?.resolutions)) {
        setConflictMsg(err.message);
        setResolutions(
          err.data.resolutions as Array<{
            id: string;
            jour_semaine: string;
            creneau_horaire: string;
            salle_code: string;
            label: string;
          }>
        );
      } else {
        onError(err);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSelectRoom = async (roomCode: string) => {
    await submitSeance(day, slot, roomCode);
  };

  const stepsOrder: Array<{ id: WizardStep; label: string; done: boolean }> = [
    { id: 'type', label: labels.stepType, done: Boolean(type) },
    { id: 'module', label: labels.stepModule, done: Boolean(moduleId) },
    ...(type !== 'CM' && type !== 'EMD'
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
          {/* Slot Selector (Always Editable) */}
          <div className="grid grid-cols-2 gap-2.5">
            <select
              aria-label={labels.colDay}
              value={day}
              onChange={(e) => {
                setDay(e.target.value);
                resetSelectionsOnSlotChange();
              }}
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
              onChange={(e) => {
                setSlot(e.target.value);
                resetSelectionsOnSlotChange();
              }}
              className="rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 font-mono text-xs font-semibold text-[#1D1D1F] outline-none focus:border-[#00752E]"
            >
              {ALL_TIME_SLOTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          {weekContext && (
            <div className="space-y-2 rounded-2xl border border-[#00752E]/20 bg-[#EAF6EE]/60 p-3">
              <div className="text-[11px] font-semibold text-[#005C24]">
                {labels.weekLabel} S{weekContext.index} ({weekDate}) — {labels.weekAddBanner}
              </div>
              <input
                type="text"
                value={weekMotif}
                onChange={(e) => setWeekMotif(e.target.value)}
                placeholder={labels.weekMotifLabel}
                className="w-full rounded-xl border border-[#E5E5EA] bg-white px-3 py-1.5 text-xs text-[#1D1D1F] outline-none focus:border-[#00752E]"
              />
            </div>
          )}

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
                  onClick={() => clickable && setStep(st.id)}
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
              {(type === 'CM' || type === 'EMD') && <span className="text-[#6E6E73]">· {currentSection?.code}</span>}
              {selectedGroup && <span className="text-[#6E6E73]">· {selectedGroup.code}</span>}
              {selectedTeacher && <span className="text-[#6E6E73]">· {selectedTeacher.nom_complet}</span>}
            </div>
          )}

          {/* Step Body */}
          <div className="max-h-72 overflow-y-auto pr-0.5">
            {step === 'type' && (
              <div className="space-y-2">
                <div className="grid grid-cols-4 gap-2">
                  {(['CM', 'TD', 'TP', 'EMD'] as SeanceType[]).map((t) => {
                    const allowed =
                      t === 'CM' || t === 'EMD'
                        ? availability?.cmAllowed !== false
                        : availability?.tdTpAllowed !== false;
                    const reason =
                      t === 'CM' || t === 'EMD'
                        ? availability?.cmBlockedReason
                        : availability?.tdTpBlockedReason;
                    return (
                      <button
                        key={t}
                        type="button"
                        disabled={!allowed || loadingAvail}
                        onClick={() => handleSelectType(t)}
                        className={`flex flex-col items-center justify-center rounded-2xl border p-4 text-center transition-all ${
                          allowed
                            ? 'border-[#E5E5EA] bg-[#FBFBFD] hover:border-[#00752E] hover:bg-[#EAF6EE]/50'
                            : 'cursor-not-allowed border-[#F0F0F5] bg-[#F5F5F7] opacity-45'
                        }`}
                      >
                        <span className="font-mono text-base font-bold text-[#1D1D1F]">{labels.sessionTypes[t]}</span>
                        {!allowed && reason && (
                          <span className="mt-1 line-clamp-2 text-[10px] text-[#DC220B]">
                            {labels.busy}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                {(type === 'CM' || type === 'EMD') && (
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
                      onClick={() => handleSelectModule(mod.id)}
                      className="flex w-full items-center justify-between rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] px-3.5 py-2.5 text-start transition-colors hover:border-[#00752E] hover:bg-[#EAF6EE]/40"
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
                    disabled={grp.busy || loadingAvail}
                    onClick={() => handleSelectGroup(grp.id)}
                    className={`flex w-full items-center justify-between rounded-2xl border px-3.5 py-2.5 text-start transition-colors ${
                      grp.busy
                        ? 'cursor-not-allowed border-[#F0F0F5] bg-[#F5F5F7] opacity-45'
                        : 'border-[#E5E5EA] bg-[#FBFBFD] hover:border-[#00752E] hover:bg-[#EAF6EE]/40'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-semibold text-[#1D1D1F]">{grp.code}</div>
                      <div className="text-[11px] text-[#6E6E73]">{grp.nom}</div>
                    </div>
                    {grp.busy ? (
                      <span className="rounded-full bg-[#FDECEB] px-2 py-0.5 text-[10px] font-semibold text-[#DC220B]">
                        {labels.busy}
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
                  availability.teachers.map((t) => {
                    const forbiddenByRank = t.rankAllowed === false;
                    const disabled = t.busy || forbiddenByRank || loadingAvail;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => handleSelectTeacher(t.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-start transition-colors ${
                          disabled
                            ? 'cursor-not-allowed border-[#F0F0F5] bg-[#F5F5F7] opacity-50'
                            : 'border-[#E5E5EA] bg-[#FBFBFD] hover:border-[#00752E] hover:bg-[#EAF6EE]/40'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="truncate text-xs font-semibold text-[#1D1D1F]">
                            {t.nom_complet}
                          </span>
                          {t.grade && (
                            <span className="shrink-0 rounded bg-[#F5F5F7] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#6E6E73]">
                              {t.grade}
                            </span>
                          )}
                        </div>
                        {forbiddenByRank ? (
                          <span className="max-w-[50%] truncate rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-semibold text-[#92400E]">
                            {t.rankReason ?? labels.teacherRankLabel}
                          </span>
                        ) : t.busy ? (
                          <span className="max-w-[50%] truncate rounded-full bg-[#FDECEB] px-2 py-0.5 text-[10px] font-semibold text-[#DC220B]">
                            {labels.busy} · {t.busyReason}
                          </span>
                        ) : null}
                      </button>
                    );
                  })
                )}
              </div>
            )}

            {step === 'room' && (
              <div className="space-y-3">
                {conflictMsg && (
                  <div className="rounded-2xl border border-[#DC220B]/25 bg-[#FDECEB] p-3 text-xs text-[#991B1B] space-y-2">
                    <div className="font-semibold">{conflictMsg}</div>
                    {resolutions.length > 0 && (
                      <div className="space-y-1">
                        <div className="font-bold text-[#1D1D1F]">
                          {labels.colStatus === 'الحالة'
                            ? 'مقترحات الحل E-04 (بنقرة واحدة):'
                            : labels.colStatus === 'Status'
                              ? 'E-04 Resolution Proposals (1-click):'
                              : 'Propositions E-04 (1 clic) :'}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {resolutions.map((prop) => (
                            <button
                              key={prop.id}
                              type="button"
                              disabled={saving}
                              onClick={() => void submitSeance(prop.jour_semaine, prop.creneau_horaire, prop.salle_code)}
                              className="rounded-full bg-[#00752E] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#005C24] cursor-pointer"
                            >
                              {prop.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                {(availability?.rooms ?? []).map((r) => (
                  <button
                    key={r.code}
                    type="button"
                    disabled={r.disabled || saving || loadingAvail}
                    onClick={() => void handleSelectRoom(r.code)}
                    className={`flex flex-col justify-between rounded-2xl border p-3 text-start transition-colors ${
                      r.disabled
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
                    <div className="mt-1 truncate text-[11px] text-[#6E6E73]">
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
