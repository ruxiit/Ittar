'use client';

import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Building2,
  Calendar,
  Download,
  FileText,
  Sliders,
  Users,
} from 'lucide-react';
import { ApiError, apiDownloadBlob, apiRequest } from '@/lib/api';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { Lang } from '@/i18n/dictionaries';
import {
  StudentLmdDebtsSection,
  type LmdProgressionResult,
  type RetakeDebtItem,
} from './StudentLmdDebtsSection';

const M6_LABELS: Record<
  Lang,
  {
    loadError: string;
    pdfError: string;
    gridSavedMsg: (type: string) => string;
    gridError: string;
    settingsSavedMsg: string;
    opError: string;
    dashN2Title: string;
    dashN3Title: string;
    dashN1Title: string;
    thresholdPrefix: string;
    tb01Label: string;
    tb02Label: string;
    toMakeupSuffix: string;
    tb03Label: string;
    tb04Label: string;
    m5Title: string;
    allSpecialties: string;
    d01Btn: string;
    d02Btn: string;
    d03Btn: string;
    d04Btn: string;
    d05Btn: string;
    settingsTitle: string;
    saveSettingsBtn: string;
    absenceThresholdLabel: string;
    tdWeightLabel: string;
    tpWeightLabel: string;
    countCmLabel: string;
    absencesCountedTag: string;
    refLoadsTitle: string;
    gridLabelPrefix: string;
    saveGridBtnPrefix: string;
    breakStartLabel: string;
    breakDurationLabel: string;
    roomAllocTitle: string;
    roomAllocSavedMsg: (code: string) => string;
    roomAllocError: string;
    calendarTitle: string;
    saveN3Btn: string;
    calendarSavedMsg: string;
    calendarError: string;
    semester1Label: string;
    ramadanLabel: string;
    emdPeriodLabel: string;
    holidaysLabel: string;
    holidayDefaultLabel: string;
    debtsTitle: string;
    debtTag: string;
    groupTag: string;
    overlapsSuffix: string;
    debtChoiceSavedMsg: (day: string, slot: string) => string;
    debtChoiceError: string;
    chosenTag: string;
  }
> = {
  ar: {
    loadError: 'خطأ في تحميل البيانات',
    pdfError: 'خطأ أثناء إنشاء ملف PDF',
    gridSavedMsg: (t) => `تم حفظ شبكة التوقيت ${t} بنجاح (E-00 / RG-02).`,
    gridError: 'خطأ في التحقق من شبكة التوقيت',
    settingsSavedMsg: 'تم حفظ إعدادات القسم وإعادة حساب الغيابات (P-00 / RG-15).',
    opError: 'حدث خطأ',
    dashN2Title: 'M6 — لوحة القيادة المقارنة للكلية (TB-05)',
    dashN3Title: 'M6 — الإشراف المركزي لرئاسة الجامعة (TB-06)',
    dashN1Title: 'M6 — لوحة قيادة القسم (TB-01 إلى TB-04)',
    thresholdPrefix: 'العتبة:',
    tb01Label: 'TB-01 · فوق عتبة الغياب',
    tb02Label: 'TB-02 · غيابات الأساتذة',
    toMakeupSuffix: 'للاستدراك',
    tb03Label: 'TB-03 · الرغبات / الأعباء',
    tb04Label: 'TB-04 · استغلال القاعات',
    m5Title: 'M5 — الإصدارات الرسمية PDF (D-01 إلى D-05)',
    allSpecialties: 'كل التخصصات',
    d01Btn: 'D-01 جدول التخصص',
    d02Btn: 'D-02 رزنامة الامتحانات',
    d03Btn: 'D-03 جدول الأستاذ',
    d04Btn: 'D-04 استغلال القاعة',
    d05Btn: 'D-05 الحجم الساعي RG-15',
    settingsTitle: 'P-00 / E-00 — إعدادات القسم (العتبة، المحاضرة CM، المعاملات RG-15/RG-18)',
    saveSettingsBtn: 'حفظ الإعدادات',
    absenceThresholdLabel: 'عتبة الغيابات (RG-12)',
    tdWeightLabel: 'معامل TD (RG-15)',
    tpWeightLabel: 'معامل TP (RG-15)',
    countCmLabel: 'احتساب الغيابات في المحاضرة CM (RG-11)',
    absencesCountedTag: '(غيابات محتسبة)',
    refLoadsTitle: 'الأحجام المرجعية حسب الرتبة (RG-18، ساعة/أسبوع)',
    gridLabelPrefix: 'الشبكة',
    saveGridBtnPrefix: 'حفظ',
    breakStartLabel: 'بداية الاستراحة',
    breakDurationLabel: 'مدة الاستراحة (دقيقة)',
    roomAllocTitle: 'C-02 / RG-05 — تخصيص القاعات والمدرجات للأقسام',
    roomAllocSavedMsg: (c) => `تم تحديث تخصيص القاعة ${c}`,
    roomAllocError: 'خطأ في تخصيص القاعة',
    calendarTitle: 'C-01 / RG-19 — الرزنامة الجامعية (السداسيات، العطل، رمضان، الامتحانات)',
    saveN3Btn: 'حفظ (N3)',
    calendarSavedMsg: 'تم حفظ الرزنامة الجامعية لجميع الأقسام (C-01).',
    calendarError: 'خطأ في حفظ الرزنامة',
    semester1Label: 'السداسي الأول',
    ramadanLabel: 'فترة رمضان',
    emdPeriodLabel: 'فترة الامتحانات EMD',
    holidaysLabel: 'أيام العطل الرسمية (RG-20)',
    holidayDefaultLabel: 'عطلة رسمية',
    debtsTitle: 'E-10 / RG-21 — مواد الديون واختيار الحصة عند التعارض',
    debtTag: 'دين',
    groupTag: 'الفوج',
    overlapsSuffix: 'تداخل(ات) RG-21',
    debtChoiceSavedMsg: (d, s) => `تم حفظ اختيار حصة الدين (${d} ${s}).`,
    debtChoiceError: 'خطأ في حفظ الاختيار',
    chosenTag: '✓ تم الاختيار',
  },
  fr: {
    loadError: 'Erreur chargement',
    pdfError: 'Erreur lors de la génération PDF',
    gridSavedMsg: (t) => `Grille ${t} enregistrée (E-00 / RG-02).`,
    gridError: 'Erreur de validation de grille',
    settingsSavedMsg: 'Paramètres enregistrés et compteurs recalculés (P-00 / RG-15).',
    opError: 'Erreur',
    dashN2Title: 'M6 — Tableau de bord comparatif de la Faculté (TB-05)',
    dashN3Title: 'M6 — Supervision Rectorat (TB-06)',
    dashN1Title: 'M6 — Tableau de bord du Département (TB-01 à TB-04)',
    thresholdPrefix: 'Seuil :',
    tb01Label: 'TB-01 · Au-delà du seuil',
    tb02Label: 'TB-02 · Absences ens.',
    toMakeupSuffix: 'à rattraper',
    tb03Label: 'TB-03 · Vœux / Charges',
    tb04Label: 'TB-04 · Occupation salles',
    m5Title: 'M5 — Éditions PDF officielles (D-01 à D-05)',
    allSpecialties: 'Toutes spécialités',
    d01Btn: 'D-01 EDT Spécialité',
    d02Btn: 'D-02 Planning EMD',
    d03Btn: 'D-03 EDT Enseignant',
    d04Btn: 'D-04 Occupation Salle',
    d05Btn: 'D-05 Volume RG-15',
    settingsTitle: 'P-00 / E-00 — Paramétrage du département (Seuils, CM, Pondérations RG-15/RG-18)',
    saveSettingsBtn: 'Enregistrer les paramètres',
    absenceThresholdLabel: 'Seuil absences (RG-12)',
    tdWeightLabel: 'Pondération TD (RG-15)',
    tpWeightLabel: 'Pondération TP (RG-15)',
    countCmLabel: 'Compter absences en CM (RG-11)',
    absencesCountedTag: '(absences comptées)',
    refLoadsTitle: 'Charges de référence par grade (RG-18, h/semaine)',
    gridLabelPrefix: 'Grille',
    saveGridBtnPrefix: 'Enregistrer',
    breakStartLabel: 'Pause début',
    breakDurationLabel: 'Durée pause (min)',
    roomAllocTitle: 'C-02 / RG-05 — Attribution des salles et amphis aux départements',
    roomAllocSavedMsg: (c) => `Attribution mise à jour pour ${c}`,
    roomAllocError: 'Erreur attribution salle',
    calendarTitle: 'C-01 / RG-19 — Calendrier Universitaire (Semestres, Jours fériés, Ramadan, EMD)',
    saveN3Btn: 'Enregistrer (N3)',
    calendarSavedMsg: 'Calendrier universitaire enregistré pour tous les départements (C-01).',
    calendarError: 'Erreur enregistrement calendrier',
    semester1Label: 'Semestre 1',
    ramadanLabel: 'Période Ramadan',
    emdPeriodLabel: 'Période EMD',
    holidaysLabel: 'Jours fériés (RG-20)',
    holidayDefaultLabel: 'Jour férié',
    debtsTitle: 'E-10 / RG-21 — Matières en dette & choix de séance en cas de chevauchement',
    debtTag: 'Dette',
    groupTag: 'Groupe',
    overlapsSuffix: 'chevauchement(s) RG-21',
    debtChoiceSavedMsg: (d, s) => `Séance choisie enregistrée (${d} ${s}).`,
    debtChoiceError: 'Erreur enregistrement choix',
    chosenTag: '✓ Choisi',
  },
  en: {
    loadError: 'Failed to load data',
    pdfError: 'Error generating PDF',
    gridSavedMsg: (t) => `${t} time grid saved (E-00 / RG-02).`,
    gridError: 'Grid validation error',
    settingsSavedMsg: 'Department settings saved and counters recalculated (P-00 / RG-15).',
    opError: 'Error',
    dashN2Title: 'M6 — Comparative Faculty Dashboard (TB-05)',
    dashN3Title: 'M6 — Rectorate Global Oversight (TB-06)',
    dashN1Title: 'M6 — Department Dashboard (TB-01 to TB-04)',
    thresholdPrefix: 'Threshold:',
    tb01Label: 'TB-01 · Over Threshold',
    tb02Label: 'TB-02 · Staff Absences',
    toMakeupSuffix: 'to make up',
    tb03Label: 'TB-03 · Wishes / Loads',
    tb04Label: 'TB-04 · Room Occupancy',
    m5Title: 'M5 — Official PDF Editions (D-01 to D-05)',
    allSpecialties: 'All specialties',
    d01Btn: 'D-01 Specialty EDT',
    d02Btn: 'D-02 EMD Exam Plan',
    d03Btn: 'D-03 Teacher EDT',
    d04Btn: 'D-04 Room Occupancy',
    d05Btn: 'D-05 RG-15 Hours',
    settingsTitle: 'P-00 / E-00 — Department Settings (Thresholds, Lecture, Weights RG-15/RG-18)',
    saveSettingsBtn: 'Save Settings',
    absenceThresholdLabel: 'Absence Threshold (RG-12)',
    tdWeightLabel: 'TD Weight (RG-15)',
    tpWeightLabel: 'TP Weight (RG-15)',
    countCmLabel: 'Count Lecture (CM) Absences (RG-11)',
    absencesCountedTag: '(counted)',
    refLoadsTitle: 'Reference Teaching Loads by Rank (RG-18, hrs/week)',
    gridLabelPrefix: 'Grid',
    saveGridBtnPrefix: 'Save',
    breakStartLabel: 'Break start',
    breakDurationLabel: 'Break duration (min)',
    roomAllocTitle: 'C-02 / RG-05 — Faculty Room & Hall Allocations',
    roomAllocSavedMsg: (c) => `Updated allocation for ${c}`,
    roomAllocError: 'Room allocation error',
    calendarTitle: 'C-01 / RG-19 — University Academic Calendar (Semesters, Holidays, Ramadan, Exams)',
    saveN3Btn: 'Save (N3)',
    calendarSavedMsg: 'University calendar saved across all departments (C-01).',
    calendarError: 'Failed to save calendar',
    semester1Label: 'Semester 1',
    ramadanLabel: 'Ramadan Period',
    emdPeriodLabel: 'EMD Exam Period',
    holidaysLabel: 'Public Holidays (RG-20)',
    holidayDefaultLabel: 'Public Holiday',
    debtsTitle: 'E-10 / RG-21 — Retake Courses & Overlap Session Selection',
    debtTag: 'Retake',
    groupTag: 'Group',
    overlapsSuffix: 'overlap(s) RG-21',
    debtChoiceSavedMsg: (d, s) => `Selected session saved (${d} ${s}).`,
    debtChoiceError: 'Failed to save selection',
    chosenTag: '✓ Selected',
  },
};

interface Props {
  userRole: string;
  delegatedPermissions?: string[];
  onDataChanged?: () => void;
}

export function M6DashboardsGovernancePanel({
  userRole,
  delegatedPermissions = [],
  onDataChanged,
}: Props) {
  const { lang } = useLanguage();
  const L = M6_LABELS[lang];
  const isN1 = userRole === 'N1_CHEF_DEPT';
  const isN2 = userRole === 'N2_DOYEN';
  const isN3 = userRole === 'N3_RECTORAT';
  const isR2 = userRole === 'R2_ADJOINT';
  const isStudent = userRole === 'A1_ETUDIANT';
  const canViewDashboards =
    isN1 || isN2 || isN3 || (isR2 && delegatedPermissions.includes('VIEW_DASHBOARDS_PDF'));
  const canAllocateRooms =
    isN2 || (isR2 && delegatedPermissions.includes('ALLOCATE_ROOMS'));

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

  const [debts, setDebts] = useState<RetakeDebtItem[]>([]);
  const [lmdProgression, setLmdProgression] = useState<LmdProgressionResult | null>(null);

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
  const [pdfFiliere, setPdfFiliere] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    let active = true;
    async function fetchAll() {
      try {
        const [calRes, debtRes, metaRes, dashRes, setRes, gridRes, roomRes] = await Promise.all([
          apiRequest<{ calendar: typeof calendar }>('/governance/calendar', { skipCache: true }),
          apiRequest<{ debts: RetakeDebtItem[]; lmdProgression?: LmdProgressionResult | null }>(
            '/governance/debts',
            { skipCache: true }
          ),
          apiRequest<NonNullable<typeof meta>>('/edt/meta', { skipCache: true }),
          canViewDashboards
            ? apiRequest<NonNullable<typeof dashboard>>('/dashboards/overview', { skipCache: true })
            : Promise.resolve(null),
          canViewDashboards || canAllocateRooms
            ? apiRequest<NonNullable<typeof settings>>('/governance/settings', { skipCache: true })
            : Promise.resolve(null),
          isN1 || canViewDashboards
            ? apiRequest<{ grids: typeof grids }>('/governance/grids', { skipCache: true })
            : Promise.resolve(null),
          canAllocateRooms || isN1 || isN3 || canViewDashboards
            ? apiRequest<NonNullable<typeof roomAllocs>>('/governance/room-allocations', { skipCache: true })
            : Promise.resolve(null),
        ]);

        if (!active) return;
        setCalendar(calRes.calendar);
        setDebts(debtRes.debts ?? []);
        setLmdProgression(debtRes.lmdProgression ?? null);
        setMeta(metaRes);
        if (metaRes.enseignants?.[0]?.id) {
          setPdfTeacherId((prev) => prev || metaRes.enseignants[0].id);
        }
        if (metaRes.salles?.[0]?.code) {
          setPdfSalleCode((prev) => prev || metaRes.salles[0].code);
        }
        if (dashRes) setDashboard(dashRes);
        if (setRes) setSettings(setRes);
        if (gridRes) setGrids(gridRes.grids ?? []);
        if (roomRes) {
          setRoomAllocs(roomRes);
          if (roomRes.departements[0]?.id) {
            setAllocDeptId((prev) => prev || roomRes.departements[0].id);
          }
        }
      } catch (e) {
        if (active) setErr(e instanceof ApiError ? e.message : L.loadError);
      }
    }
    void fetchAll();
    return () => {
      active = false;
    };
  }, [L.loadError, canAllocateRooms, canViewDashboards, isN1, isN3, refreshTick]);

  async function downloadPdfSafe(path: string, filename: string) {
    setErr(null);
    try {
      await apiDownloadBlob(path, filename);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : L.pdfError);
    }
  }

  async function saveGrid(grid: {
    type: 'NORMALE' | 'RAMADAN';
    pause_debut: string;
    pause_duree_min: number;
    creneaux: Array<{ numero: number; debut: string; fin: string; label: string }>;
  }) {
    setErr(null);
    setMsg(null);
    try {
      await apiRequest('/governance/grids', {
        method: 'PUT',
        body: JSON.stringify(grid),
      });
      setMsg(L.gridSavedMsg(grid.type));
      setRefreshTick((n) => n + 1);
      onDataChanged?.();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : L.gridError);
    }
  }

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
      setMsg(L.settingsSavedMsg);
      setRefreshTick((n) => n + 1);
      onDataChanged?.();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : L.opError);
    }
  }

  return (
    <div className="space-y-5">
      {msg && <div className="rounded-2xl bg-[#EAF6EE] px-4 py-2.5 text-xs font-semibold text-[#005C24]">{msg}</div>}
      {err && <div className="rounded-2xl bg-[#FDECEB] px-4 py-2.5 text-xs font-semibold text-[#AC1300]">{err}</div>}

      {/* Student Portal LMD Progression, Credits & Debts (Ministerial Decree No. 1165) */}
      {isStudent && (
        <StudentLmdDebtsSection
          lang={lang}
          lmdProgression={lmdProgression}
          debts={debts}
          onChooseSession={async (debtId, seanceId, day, slot) => {
            setErr(null);
            try {
              await apiRequest(`/governance/debts/${debtId}/choose`, {
                method: 'PATCH',
                body: JSON.stringify({ seance_choisie_id: seanceId }),
              });
              setMsg(L.debtChoiceSavedMsg(day, slot));
              setRefreshTick((n) => n + 1);
              onDataChanged?.();
            } catch (e) {
              setErr(e instanceof ApiError ? e.message : L.debtChoiceError);
            }
          }}
        />
      )}

      {/* M6: Dashboards (TB-01 .. TB-06) */}
      {canViewDashboards && dashboard && (
        <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 space-y-4">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-[#00752E]" />
            <h2 className="text-lg font-bold text-[#1D1D1F]">
              {isN2 || isR2 ? L.dashN2Title : isN3 ? L.dashN3Title : L.dashN1Title}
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
                    {L.thresholdPrefix} {d.tb01.seuil_absences}
                  </StatusBadge>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl bg-white p-2.5 border border-[#E5E5EA]">
                    <div className="text-[#6E6E73]">{L.tb01Label}</div>
                    <div className="font-mono text-base font-bold text-[#DC220B]">
                      {d.tb01.studentsOverThreshold.length}
                    </div>
                  </div>
                  <div className="rounded-xl bg-white p-2.5 border border-[#E5E5EA]">
                    <div className="text-[#6E6E73]">{L.tb02Label}</div>
                    <div className="font-mono text-base font-bold text-[#D97706]">
                      {d.tb02.totalTeacherAbsences} ({d.tb02.sessionsToReplaceOrMakeup} {L.toMakeupSuffix})
                    </div>
                  </div>
                  <div className="rounded-xl bg-white p-2.5 border border-[#E5E5EA]">
                    <div className="text-[#6E6E73]">{L.tb03Label}</div>
                    <div className="font-mono text-base font-bold text-[#00752E]">
                      {d.tb03.submissionRatePct}% · {d.tb03.totalCovered}/{d.tb03.totalNeeded}
                    </div>
                  </div>
                  <div className="rounded-xl bg-white p-2.5 border border-[#E5E5EA]">
                    <div className="text-[#6E6E73]">{L.tb04Label}</div>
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
      {canViewDashboards && (
        <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 space-y-3">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-[#00752E]" />
            <h3 className="text-sm font-bold text-[#1D1D1F]">{L.m5Title}</h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {Array.from(new Set((meta?.sections ?? []).map((s) => s.filiere).filter(Boolean))).length > 0 && (
              <select
                value={pdfFiliere}
                onChange={(e) => setPdfFiliere(e.target.value)}
                className="rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1.5 text-xs"
              >
                <option value="">{L.allSpecialties}</option>
                {Array.from(new Set((meta?.sections ?? []).map((s) => s.filiere).filter(Boolean))).map((fil) => (
                  <option key={fil} value={fil}>
                    {fil}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() =>
                void downloadPdfSafe(
                  `/editions/edt-specialite.pdf${pdfFiliere ? `?specialite=${encodeURIComponent(pdfFiliere)}` : ''}`,
                  'edt-specialite.pdf'
                )
              }
              className="inline-flex items-center gap-1.5 rounded-full bg-[#00752E] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{L.d01Btn}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                void downloadPdfSafe(
                  `/editions/emd-specialite.pdf${pdfFiliere ? `?specialite=${encodeURIComponent(pdfFiliere)}` : ''}`,
                  'planning-emd.pdf'
                )
              }
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0284C7] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{L.d02Btn}</span>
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
                void downloadPdfSafe(
                  `/editions/edt-enseignant.pdf?enseignant_id=${encodeURIComponent(pdfTeacherId)}`,
                  'edt-enseignant.pdf'
                )
              }
              className="inline-flex items-center gap-1 rounded-full border border-[#E5E5EA] bg-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{L.d03Btn}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                void downloadPdfSafe(
                  `/editions/volume-horaire.pdf?enseignant_id=${encodeURIComponent(pdfTeacherId)}`,
                  'volume-horaire.pdf'
                )
              }
              className="inline-flex items-center gap-1 rounded-full border border-[#E5E5EA] bg-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{L.d05Btn}</span>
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
                void downloadPdfSafe(
                  `/editions/occupation-salle.pdf?salle_code=${encodeURIComponent(pdfSalleCode)}`,
                  `occupation-${pdfSalleCode}.pdf`
                )
              }
              className="inline-flex items-center gap-1 rounded-full border border-[#E5E5EA] bg-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{L.d04Btn}</span>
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
              <h3 className="text-sm font-bold text-[#1D1D1F]">{L.settingsTitle}</h3>
            </div>
            <button
              type="button"
              onClick={() => void saveSettings()}
              className="rounded-full bg-[#00752E] px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              {L.saveSettingsBtn}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
            <label className="space-y-1">
              <span className="font-semibold text-[#6E6E73]">{L.absenceThresholdLabel}</span>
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
              <span className="font-semibold text-[#6E6E73]">{L.tdWeightLabel}</span>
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
              <span className="font-semibold text-[#6E6E73]">{L.tpWeightLabel}</span>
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
              <span>{L.countCmLabel}</span>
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
                <span className="text-[#6E6E73]">{L.absencesCountedTag}</span>
              </label>
            ))}
          </div>

          {/* RG-18 Reference Loads per Grade */}
          <div className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-3 text-xs space-y-2">
            <div className="font-bold text-[#1D1D1F]">{L.refLoadsTitle}</div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {Object.entries(settings.params.charges_reference).map(([grade, hours]) => (
                <label key={grade} className="space-y-1">
                  <span className="font-mono font-semibold text-[#6E6E73]">{grade}</span>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    step="0.5"
                    value={hours}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        params: {
                          ...settings.params,
                          charges_reference: {
                            ...settings.params.charges_reference,
                            [grade]: Math.max(1, Number(e.target.value)),
                          },
                        },
                      })
                    }
                    className="w-full rounded-lg border border-[#E5E5EA] bg-white px-2 py-1 font-mono"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Ramadan & Normal Grid Editor (E-00 / RG-02) */}
          {grids.length > 0 && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {grids.map((g) => (
                <div key={g.type} className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-3 text-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                    <span>{L.gridLabelPrefix} {g.type} (E-00)</span>
                    <button
                      type="button"
                      onClick={() => void saveGrid(g)}
                      className="rounded-full bg-[#1D1D1F] px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer hover:bg-[#3A3A3C]"
                    >
                      {L.saveGridBtnPrefix} {g.type}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-0.5">
                      <span className="text-[11px] text-[#6E6E73]">{L.breakStartLabel}</span>
                      <input
                        type="time"
                        value={g.pause_debut}
                        onChange={(e) =>
                          setGrids((prev) =>
                            prev.map((x) => (x.type === g.type ? { ...x, pause_debut: e.target.value } : x))
                          )
                        }
                        className="w-full rounded-lg border border-[#E5E5EA] bg-white px-2 py-1 font-mono text-[11px]"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[11px] text-[#6E6E73]">{L.breakDurationLabel}</span>
                      <input
                        type="number"
                        min={0}
                        max={120}
                        value={g.pause_duree_min}
                        onChange={(e) =>
                          setGrids((prev) =>
                            prev.map((x) =>
                              x.type === g.type ? { ...x, pause_duree_min: Number(e.target.value) } : x
                            )
                          )
                        }
                        className="w-full rounded-lg border border-[#E5E5EA] bg-white px-2 py-1 font-mono text-[11px]"
                      />
                    </label>
                  </div>
                  <div className="space-y-1">
                    {g.creneaux.map((c, idx) => (
                      <div key={c.numero} className="flex items-center gap-1.5 font-mono text-[11px]">
                        <span className="w-6 text-[#6E6E73]">C{c.numero}</span>
                        <input
                          type="time"
                          value={c.debut}
                          onChange={(e) =>
                            setGrids((prev) =>
                              prev.map((x) =>
                                x.type === g.type
                                  ? {
                                      ...x,
                                      creneaux: x.creneaux.map((slot, sIdx) =>
                                        sIdx === idx
                                          ? { ...slot, debut: e.target.value, label: `${e.target.value}-${slot.fin}` }
                                          : slot
                                      ),
                                    }
                                  : x
                              )
                            )
                          }
                          className="rounded border border-[#E5E5EA] bg-white px-1.5 py-0.5"
                        />
                        <span>→</span>
                        <input
                          type="time"
                          value={c.fin}
                          onChange={(e) =>
                            setGrids((prev) =>
                              prev.map((x) =>
                                x.type === g.type
                                  ? {
                                      ...x,
                                      creneaux: x.creneaux.map((slot, sIdx) =>
                                        sIdx === idx
                                          ? { ...slot, fin: e.target.value, label: `${slot.debut}-${e.target.value}` }
                                          : slot
                                      ),
                                    }
                                  : x
                              )
                            )
                          }
                          className="rounded border border-[#E5E5EA] bg-white px-1.5 py-0.5"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* C-02: N2 (or Delegated R2) Room Allocations */}
      {canAllocateRooms && roomAllocs && (
        <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-[#D97706]" />
              <h3 className="text-sm font-bold text-[#1D1D1F]">{L.roomAllocTitle}</h3>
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
                    setErr(null);
                    setMsg(null);
                    try {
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
                      setMsg(L.roomAllocSavedMsg(room.code));
                      setRefreshTick((n) => n + 1);
                      onDataChanged?.();
                    } catch (e) {
                      setErr(e instanceof ApiError ? e.message : L.roomAllocError);
                    }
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

      {/* C-01: University Calendar (hidden from Student Debts tab) */}
      {!isStudent && calendar && (
        <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calendar className="h-5 w-5 text-[#0284C7]" />
              <h3 className="text-sm font-bold text-[#1D1D1F]">{L.calendarTitle}</h3>
            </div>
            {isN3 && (
              <button
                type="button"
                onClick={async () => {
                  setErr(null);
                  setMsg(null);
                  try {
                    await apiRequest('/governance/calendar', {
                      method: 'PUT',
                      body: JSON.stringify(calendar),
                    });
                    setMsg(L.calendarSavedMsg);
                    setRefreshTick((n) => n + 1);
                    onDataChanged?.();
                  } catch (e) {
                    setErr(e instanceof ApiError ? e.message : L.calendarError);
                  }
                }}
                className="rounded-full bg-[#DC220B] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                {L.saveN3Btn}
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
            <div className="rounded-xl bg-[#FBFBFD] p-2.5 border border-[#E5E5EA] space-y-1">
              <div className="text-[#6E6E73]">{L.semester1Label}</div>
              {isN3 ? (
                <div className="flex flex-col gap-1 font-mono">
                  <input
                    type="date"
                    value={calendar.semestre_1_debut}
                    onChange={(e) => setCalendar({ ...calendar, semestre_1_debut: e.target.value })}
                    className="rounded border border-[#E5E5EA] bg-white px-2 py-0.5"
                  />
                  <input
                    type="date"
                    value={calendar.semestre_1_fin}
                    onChange={(e) => setCalendar({ ...calendar, semestre_1_fin: e.target.value })}
                    className="rounded border border-[#E5E5EA] bg-white px-2 py-0.5"
                  />
                </div>
              ) : (
                <div className="font-mono font-bold">{calendar.semestre_1_debut} → {calendar.semestre_1_fin}</div>
              )}
            </div>
            <div className="rounded-xl bg-[#FBFBFD] p-2.5 border border-[#E5E5EA] space-y-1">
              <div className="text-[#6E6E73]">{L.ramadanLabel}</div>
              {isN3 ? (
                <div className="flex flex-col gap-1 font-mono">
                  <input
                    type="date"
                    value={calendar.ramadan_debut ?? ''}
                    onChange={(e) => setCalendar({ ...calendar, ramadan_debut: e.target.value })}
                    className="rounded border border-[#E5E5EA] bg-white px-2 py-0.5"
                  />
                  <input
                    type="date"
                    value={calendar.ramadan_fin ?? ''}
                    onChange={(e) => setCalendar({ ...calendar, ramadan_fin: e.target.value })}
                    className="rounded border border-[#E5E5EA] bg-white px-2 py-0.5"
                  />
                </div>
              ) : (
                <div className="font-mono font-bold">{calendar.ramadan_debut} → {calendar.ramadan_fin}</div>
              )}
            </div>
            <div className="rounded-xl bg-[#FBFBFD] p-2.5 border border-[#E5E5EA] space-y-1">
              <div className="text-[#6E6E73]">{L.emdPeriodLabel}</div>
              {isN3 ? (
                <div className="flex flex-col gap-1 font-mono">
                  <input
                    type="date"
                    value={calendar.periode_emd_debut ?? ''}
                    onChange={(e) => setCalendar({ ...calendar, periode_emd_debut: e.target.value })}
                    className="rounded border border-[#E5E5EA] bg-white px-2 py-0.5"
                  />
                  <input
                    type="date"
                    value={calendar.periode_emd_fin ?? ''}
                    onChange={(e) => setCalendar({ ...calendar, periode_emd_fin: e.target.value })}
                    className="rounded border border-[#E5E5EA] bg-white px-2 py-0.5"
                  />
                </div>
              ) : (
                <div className="font-mono font-bold">{calendar.periode_emd_debut} → {calendar.periode_emd_fin}</div>
              )}
            </div>
            <div className="rounded-xl bg-[#FBFBFD] p-2.5 border border-[#E5E5EA] space-y-1">
              <div className="text-[#6E6E73]">{L.holidaysLabel}</div>
              {isN3 ? (
                <input
                  type="text"
                  value={calendar.jours_feries.map((h) => h.date).join(', ')}
                  onChange={(e) =>
                    setCalendar({
                      ...calendar,
                      jours_feries: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean)
                        .map((date, i) => ({
                          date,
                          label: calendar.jours_feries[i]?.label ?? L.holidayDefaultLabel,
                        })),
                    })
                  }
                  placeholder="YYYY-MM-DD, YYYY-MM-DD"
                  className="w-full rounded border border-[#E5E5EA] bg-white px-2 py-1 font-mono"
                />
              ) : (
                <div className="font-mono font-bold">
                  {calendar.jours_feries.map((h) => h.date).join(', ')}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* RG-21 / E-10: Indebted Students Overview for N1 */}
      {isN1 && debts.length > 0 && (
        <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-[#0F766E]" />
            <h3 className="text-sm font-bold text-[#1D1D1F]">{L.debtsTitle}</h3>
          </div>
          <div className="space-y-2">
            {debts.map((d) => (
              <div key={d.id} className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-3 text-xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold">
                    {d.etudiant_nom} — {L.debtTag} {d.module_code} ({L.groupTag} {d.groupe_dette_code})
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {d.lmd_summary && (
                      <StatusBadge
                        variant={
                          d.lmd_summary.decision === 'Admis' || d.lmd_summary.decision === 'Diplômé'
                            ? 'green'
                            : d.lmd_summary.decision === 'Admis avec dettes'
                              ? 'orange'
                              : 'red'
                        }
                        mono
                      >
                        {d.lmd_summary.level} · {d.lmd_summary.decision} ({d.lmd_summary.yearEarnedCredits}/60)
                      </StatusBadge>
                    )}
                    {d.overlaps.length > 0 && (
                      <StatusBadge variant="orange">
                        {d.overlaps.length} {L.overlapsSuffix}
                      </StatusBadge>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
