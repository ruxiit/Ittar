'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Building2,
  Calendar,
  Clock,
  Download,
  FileText,
  Sliders,
  Users,
} from 'lucide-react';
import { ApiError, apiDownloadBlob, apiRequest } from '@/lib/api';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useLanguage } from '@/i18n/LanguageProvider';

interface Props {
  userRole: string;
  onDataChanged?: () => void;
}

export function M6DashboardsGovernancePanel({ userRole, onDataChanged }: Props) {
  const { lang } = useLanguage();
  const isN1 = userRole === 'N1_CHEF_DEPT';
  const isN2 = userRole === 'N2_DOYEN';
  const isN3 = userRole === 'N3_RECTORAT';
  const isStudent = userRole === 'A1_ETUDIANT';
  const isGovernance = isN1 || isN2 || isN3;

  const [dashboard, setDashboard] = useState<{
    scope: string;
    departments: Array<{
      departement_id: string;
      departement_code: string;
      departement_nom: string;
      tb01: {
        seuil_absences: number;
        compter_absences_cm: boolean;
        byModule: Array<{ module_code: string; total_absences: number; absences_comptees: boolean; students_over_threshold: number }>;
        byGroup: Array<{ groupe_code: string; total_absences: number; effectif: number }>;
        studentsOverThreshold: Array<{ etudiant_nom: string; module_code: string; absences_comptees: number; seuil: number }>;
      };
      tb02: { totalTeacherAbsences: number; sessionsToReplaceOrMakeup: number; pendingRattrapages: number };
      tb03: { submissionRatePct: number; totalCovered: number; totalNeeded: number; sousChargeCount: number; surchargeCount: number };
      tb04: { avgOccupancyPct: number; rooms: Array<{ salle_code: string; occupied_slots: number; total_slots: number; occupancy_pct: number }> };
    }>;
  } | null>(null);

  const [calendar, setCalendar] = useState<{
    semestre_1_debut: string;
    semestre_1_fin: string;
    ramadan_debut: string;
    ramadan_fin: string;
    periode_emd_debut: string;
    periode_emd_fin: string;
    jours_feries: Array<{ date: string; label: string }>;
  } | null>(null);

  const [settings, setSettings] = useState<{
    params: {
      seuil_absences: number;
      compter_absences_cm: boolean;
      ponderation_td: number;
      ponderation_tp: number;
      charges_reference: Record<string, number>;
    };
    modules: Array<{ id: string; code: string; nom: string; absences_comptees: boolean }>;
  } | null>(null);

  const [roomAllocs, setRoomAllocs] = useState<{
    allocations: Array<{ salle_code: string; departement_id: string }>;
    salles: Array<{ code: string; nom: string; type: string; capacite: number; statut: string }>;
    departements: Array<{ id: string; code: string; nom: string }>;
  } | null>(null);
  const [allocDeptId, setAllocDeptId] = useState('');

  const [debts, setDebts] = useState<
    Array<{
      id: string;
      etudiant_nom: string;
      module_code: string;
      groupe_dette_code: string;
      seance_choisie_id: string | null;
      debt_seances: Array<{ id: string; type: string; jour_semaine: string; creneau_horaire: string; salle_code: string }>;
      overlaps: Array<{ debt_seance_id: string; own_seance_id: string; jour_semaine: string; creneau_horaire: string; debt_label: string; own_label: string }>;
    }>
  >([]);

  const [grids, setGrids] = useState<
    Array<{
      type: 'NORMALE' | 'RAMADAN';
      pause_debut: string;
      pause_duree_min: number;
      creneaux: Array<{ numero: number; debut: string; fin: string; label: string }>;
    }>
  >([]);

  const [meta, setMeta] = useState<{
    enseignants: Array<{ id: string; nom_complet: string }>;
    salles: Array<{ code: string; nom: string }>;
    sections: Array<{ filiere: string }>;
  } | null>(null);
  const [pdfTeacherId, setPdfTeacherId] = useState('');
  const [pdfSalleCode, setPdfSalleCode] = useState('AMPHI-A');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const promises: Array<Promise<unknown>> = [
        apiRequest('/governance/calendar', { skipCache: true }),
        apiRequest('/governance/debts', { skipCache: true }),
        apiRequest('/edt/meta', { skipCache: true }),
      ];
      if (isGovernance) {
        promises.push(apiRequest('/dashboards/overview', { skipCache: true }));
      }
      if (isN1 || isGovernance) {
        promises.push(apiRequest('/governance/settings', { skipCache: true }));
        promises.push(apiRequest('/governance/grids', { skipCache: true }));
      }
      if (isN2 || isN1 || isN3) {
        promises.push(apiRequest('/governance/room-allocations', { skipCache: true }));
      }

      const [calRes, debtRes, metaRes, dashRes, setRes, gridRes, roomRes] =
        await Promise.all(promises);

      setCalendar((calRes as { calendar: typeof calendar }).calendar);
      setDebts((debtRes as { debts: typeof debts }).debts ?? []);
      const m = metaRes as NonNullable<typeof meta>;
      setMeta(m);
      if (m.enseignants?.[0]?.id && !pdfTeacherId) setPdfTeacherId(m.enseignants[0].id);
      if (dashRes) setDashboard(dashRes as NonNullable<typeof dashboard>);
      if (setRes) setSettings(setRes as NonNullable<typeof settings>);
      if (gridRes) setGrids((gridRes as { grids: typeof grids }).grids ?? []);
      if (roomRes) {
        const rr = roomRes as NonNullable<typeof roomAllocs>;
        setRoomAllocs(rr);
        if (!allocDeptId && rr.departements[0]?.id) setAllocDeptId(rr.departements[0].id);
      }
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Erreur chargement');
    }
  }, [allocDeptId, isGovernance, isN1, isN2, isN3, pdfTeacherId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function saveSettings() {
    if (!settings) return;
    setErr(null);
    setMsg(null);
    try {
      await apiRequest('/governance/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          seuil_absences: settings.params.seuil_absences,
          compter_absences_cm: settings.params.compter_absences_cm,
          ponderation_td: settings.params.ponderation_td,
          ponderation_tp: settings.params.ponderation_tp,
          charges_reference: settings.params.charges_reference,
          module_toggles: settings.modules.map((m) => ({
            module_id: m.id,
            absences_comptees: m.absences_comptees,
          })),
        }),
      });
      setMsg(lang === 'ar' ? 'تم حفظ إعدادات القسم وإعادة الحساب' : 'Paramètres enregistrés et compteurs recalculés (P-00 / RG-15).');
      await loadAll();
      onDataChanged?.();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Erreur');
    }
  }

  return (
    <div className="space-y-5">
      {msg && <div className="rounded-2xl bg-[#EAF6EE] px-4 py-2.5 text-xs font-semibold text-[#005C24]">{msg}</div>}
      {err && <div className="rounded-2xl bg-[#FDECEB] px-4 py-2.5 text-xs font-semibold text-[#AC1300]">{err}</div>}

      {/* M6: Dashboards (TB-01 .. TB-06) */}
      {isGovernance && dashboard && (
        <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 space-y-4">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-[#00752E]" />
            <h2 className="text-lg font-bold text-[#1D1D1F]">
              {isN2
                ? 'M6 — Tableau de bord comparatif de la Faculté (TB-05)'
                : isN3
                  ? 'M6 — Supervision Rectorat (TB-06)'
                  : 'M6 — Tableau de bord du Département (TB-01 à TB-04)'}
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {dashboard.departments.map((d) => (
              <div key={d.departement_id} className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-[#1D1D1F]">
                    {d.departement_nom} ({d.departement_code})
                  </span>
                  <StatusBadge variant="green" mono>
                    Seuil : {d.tb01.seuil_absences}
                  </StatusBadge>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl bg-white p-2.5 border border-[#E5E5EA]">
                    <div className="text-[#6E6E73]">TB-01 · Au-delà du seuil</div>
                    <div className="font-mono text-base font-bold text-[#DC220B]">
                      {d.tb01.studentsOverThreshold.length}
                    </div>
                  </div>
                  <div className="rounded-xl bg-white p-2.5 border border-[#E5E5EA]">
                    <div className="text-[#6E6E73]">TB-02 · Absences ens.</div>
                    <div className="font-mono text-base font-bold text-[#D97706]">
                      {d.tb02.totalTeacherAbsences} ({d.tb02.sessionsToReplaceOrMakeup} à rattraper)
                    </div>
                  </div>
                  <div className="rounded-xl bg-white p-2.5 border border-[#E5E5EA]">
                    <div className="text-[#6E6E73]">TB-03 · Vœux / Charges</div>
                    <div className="font-mono text-base font-bold text-[#00752E]">
                      {d.tb03.submissionRatePct}% · {d.tb03.totalCovered}/{d.tb03.totalNeeded}
                    </div>
                  </div>
                  <div className="rounded-xl bg-white p-2.5 border border-[#E5E5EA]">
                    <div className="text-[#6E6E73]">TB-04 · Occupation salles</div>
                    <div className="font-mono text-base font-bold text-[#0284C7]">
                      {d.tb04.avgOccupancyPct}%
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* M5: Official PDF Editions (D-01 .. D-05) */}
      {isGovernance && (
        <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 space-y-3">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-[#00752E]" />
            <h3 className="text-sm font-bold text-[#1D1D1F]">
              M5 — Éditions PDF officielles (D-01 à D-05)
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                void apiDownloadBlob('/editions/edt-specialite.pdf', 'edt-specialite.pdf')
              }
              className="inline-flex items-center gap-1.5 rounded-full bg-[#00752E] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>D-01 EDT Spécialité</span>
            </button>
            <button
              type="button"
              onClick={() =>
                void apiDownloadBlob('/editions/emd-specialite.pdf', 'planning-emd.pdf')
              }
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0284C7] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>D-02 Planning EMD</span>
            </button>

            <select
              value={pdfTeacherId}
              onChange={(e) => setPdfTeacherId(e.target.value)}
              className="rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1.5 text-xs"
            >
              {meta?.enseignants.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nom_complet}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() =>
                void apiDownloadBlob(
                  `/editions/edt-enseignant.pdf?enseignant_id=${encodeURIComponent(pdfTeacherId)}`,
                  'edt-enseignant.pdf'
                )
              }
              className="inline-flex items-center gap-1 rounded-full border border-[#E5E5EA] bg-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>D-03 EDT Enseignant</span>
            </button>
            <button
              type="button"
              onClick={() =>
                void apiDownloadBlob(
                  `/editions/volume-horaire.pdf?enseignant_id=${encodeURIComponent(pdfTeacherId)}`,
                  'volume-horaire.pdf'
                )
              }
              className="inline-flex items-center gap-1 rounded-full border border-[#E5E5EA] bg-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>D-05 Volume RG-15</span>
            </button>

            <select
              value={pdfSalleCode}
              onChange={(e) => setPdfSalleCode(e.target.value)}
              className="rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1.5 text-xs"
            >
              {meta?.salles.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.code}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() =>
                void apiDownloadBlob(
                  `/editions/occupation-salle.pdf?salle_code=${encodeURIComponent(pdfSalleCode)}`,
                  `occupation-${pdfSalleCode}.pdf`
                )
              }
              className="inline-flex items-center gap-1 rounded-full border border-[#E5E5EA] bg-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>D-04 Occupation Salle</span>
            </button>
          </div>
        </section>
      )}

      {/* P-00 / RG-11..RG-18: N1 Department Settings */}
      {isN1 && settings && (
        <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sliders className="h-5 w-5 text-[#00752E]" />
              <h3 className="text-sm font-bold text-[#1D1D1F]">
                P-00 / E-00 — Paramétrage du département (Seuils, CM, Pondérations RG-15/RG-18)
              </h3>
            </div>
            <button
              type="button"
              onClick={() => void saveSettings()}
              className="rounded-full bg-[#00752E] px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              Enregistrer les paramètres
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
            <label className="space-y-1">
              <span className="font-semibold text-[#6E6E73]">Seuil absences (RG-12)</span>
              <input
                type="number"
                min={1}
                value={settings.params.seuil_absences}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    params: { ...settings.params, seuil_absences: Number(e.target.value) },
                  })
                }
                className="w-full rounded-xl border border-[#E5E5EA] px-3 py-1.5 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-[#6E6E73]">Pondération TD (RG-15)</span>
              <input
                type="number"
                step="0.05"
                min={0.1}
                value={settings.params.ponderation_td}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    params: { ...settings.params, ponderation_td: Number(e.target.value) },
                  })
                }
                className="w-full rounded-xl border border-[#E5E5EA] px-3 py-1.5 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-[#6E6E73]">Pondération TP (RG-15)</span>
              <input
                type="number"
                step="0.05"
                min={0.1}
                value={settings.params.ponderation_tp}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    params: { ...settings.params, ponderation_tp: Number(e.target.value) },
                  })
                }
                className="w-full rounded-xl border border-[#E5E5EA] px-3 py-1.5 font-mono"
              />
            </label>
            <label className="flex items-center gap-2 pt-5 font-semibold text-[#1D1D1F]">
              <input
                type="checkbox"
                checked={settings.params.compter_absences_cm}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    params: { ...settings.params, compter_absences_cm: e.target.checked },
                  })
                }
              />
              <span>Compter absences en CM (RG-11)</span>
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            {settings.modules.map((m) => (
              <label
                key={m.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-[#FBFBFD] px-3 py-1 text-xs cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={m.absences_comptees}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      modules: settings.modules.map((x) =>
                        x.id === m.id ? { ...x, absences_comptees: e.target.checked } : x
                      ),
                    })
                  }
                />
                <span className="font-mono font-bold">{m.code}</span>
                <span className="text-[#6E6E73]">(absences comptées)</span>
              </label>
            ))}
          </div>

          {/* Ramadan & Normal Grid preview */}
          {grids.length > 0 && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {grids.map((g) => (
                <div key={g.type} className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-3 text-xs">
                  <div className="flex items-center justify-between font-bold mb-1">
                    <span>Grille {g.type}</span>
                    <span className="font-mono text-[#6E6E73]">
                      Pause {g.pause_debut} ({g.pause_duree_min}m)
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {g.creneaux.map((c) => (
                      <span key={c.numero} className="rounded bg-white px-2 py-0.5 font-mono border border-[#E5E5EA]">
                        {c.label}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* C-02: N2 Room Allocations */}
      {isN2 && roomAllocs && (
        <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-[#D97706]" />
              <h3 className="text-sm font-bold text-[#1D1D1F]">
                C-02 / RG-05 — Attribution des salles et amphis aux départements
              </h3>
            </div>
            <select
              value={allocDeptId}
              onChange={(e) => setAllocDeptId(e.target.value)}
              className="rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1.5 text-xs font-semibold"
            >
              {roomAllocs.departements.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nom} ({d.code})
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            {roomAllocs.salles.map((room) => {
              const allocated = roomAllocs.allocations.some(
                (a) => a.departement_id === allocDeptId && a.salle_code === room.code
              );
              return (
                <button
                  key={room.code}
                  type="button"
                  onClick={async () => {
                    const current = roomAllocs.allocations
                      .filter((a) => a.departement_id === allocDeptId)
                      .map((a) => a.salle_code);
                    const next = allocated
                      ? current.filter((c) => c !== room.code)
                      : [...current, room.code];
                    await apiRequest('/governance/room-allocations', {
                      method: 'PUT',
                      body: JSON.stringify({ departement_id: allocDeptId, salle_codes: next }),
                    });
                    setMsg(`Attribution mise à jour pour ${room.code}`);
                    await loadAll();
                  }}
                  className={`rounded-full border px-3 py-1.5 text-xs font-mono cursor-pointer ${
                    allocated
                      ? 'border-[#00752E] bg-[#00752E] text-white'
                      : 'border-[#E5E5EA] bg-[#F5F5F7] text-[#1D1D1F]'
                  }`}
                >
                  {room.code} ({room.type} · {room.capacite}) {allocated ? '✓' : '+'}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* C-01: University Calendar */}
      {calendar && (
        <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calendar className="h-5 w-5 text-[#0284C7]" />
              <h3 className="text-sm font-bold text-[#1D1D1F]">
                C-01 / RG-19 — Calendrier Universitaire (Semestres, Jours fériés, Ramadan, EMD)
              </h3>
            </div>
            {isN3 && (
              <button
                type="button"
                onClick={async () => {
                  await apiRequest('/governance/calendar', {
                    method: 'PUT',
                    body: JSON.stringify(calendar),
                  });
                  setMsg('Calendrier universitaire enregistré pour tous les départements (C-01).');
                }}
                className="rounded-full bg-[#DC220B] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                Enregistrer (N3)
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
            <div className="rounded-xl bg-[#FBFBFD] p-2.5 border border-[#E5E5EA]">
              <div className="text-[#6E6E73]">Semestre 1</div>
              <div className="font-mono font-bold">{calendar.semestre_1_debut} → {calendar.semestre_1_fin}</div>
            </div>
            <div className="rounded-xl bg-[#FBFBFD] p-2.5 border border-[#E5E5EA]">
              <div className="text-[#6E6E73]">Période Ramadan</div>
              <div className="font-mono font-bold">{calendar.ramadan_debut} → {calendar.ramadan_fin}</div>
            </div>
            <div className="rounded-xl bg-[#FBFBFD] p-2.5 border border-[#E5E5EA]">
              <div className="text-[#6E6E73]">Période EMD</div>
              <div className="font-mono font-bold">{calendar.periode_emd_debut} → {calendar.periode_emd_fin}</div>
            </div>
            <div className="rounded-xl bg-[#FBFBFD] p-2.5 border border-[#E5E5EA]">
              <div className="text-[#6E6E73]">Jours fériés (RG-20)</div>
              <div className="font-mono font-bold">
                {calendar.jours_feries.map((h) => h.date).join(', ')}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* RG-21 / E-10: Indebted Students */}
      {(isStudent || isN1) && debts.length > 0 && (
        <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-[#0F766E]" />
            <h3 className="text-sm font-bold text-[#1D1D1F]">
              E-10 / RG-21 — Matières en dette & choix de séance en cas de chevauchement
            </h3>
          </div>
          <div className="space-y-2">
            {debts.map((d) => (
              <div key={d.id} className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-3 text-xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold">
                    {d.etudiant_nom} — Dette {d.module_code} (Groupe {d.groupe_dette_code})
                  </span>
                  {d.overlaps.length > 0 && (
                    <StatusBadge variant="orange">
                      {d.overlaps.length} chevauchement(s) RG-21
                    </StatusBadge>
                  )}
                </div>
                {isStudent && d.debt_seances.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {d.debt_seances.map((ds) => {
                      const chosen = d.seance_choisie_id === ds.id;
                      return (
                        <button
                          key={ds.id}
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/governance/debts/${d.id}/choose`, {
                              method: 'PATCH',
                              body: JSON.stringify({ seance_choisie_id: ds.id }),
                            });
                            setMsg(`Séance choisie enregistrée (${ds.jour_semaine} ${ds.creneau_horaire}).`);
                            await loadAll();
                          }}
                          className={`rounded-full border px-3 py-1 text-[11px] font-mono cursor-pointer ${
                            chosen
                              ? 'border-[#00752E] bg-[#00752E] text-white'
                              : 'border-[#E5E5EA] bg-white text-[#1D1D1F]'
                          }`}
                        >
                          {ds.type} {ds.jour_semaine} {ds.creneau_horaire} ({ds.salle_code}) {chosen ? '✓ Choisi' : ''}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
