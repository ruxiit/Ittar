'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  BellRing,
  CheckCircle2,
  ClipboardList,
  Download,
  GripVertical,
  Lock,
  Plus,
  Send,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { Lang } from '@/i18n/dictionaries';
import { ApiError, apiDownloadBlob, apiRequest } from '@/lib/api';
import { StatusBadge } from '@/components/ui/StatusBadge';

const M0_LABELS: Record<
  Lang,
  {
    title: string;
    deadlinePrefix: string;
    pdfBtn: string;
    loadError: string;
    opError: string;
    wishSavedMsg: string;
    minChoicesErr: string;
    wishFormTitle: string;
    vacataireBadge: string;
    vacataireNotice: string;
    campaignClosedNotice: string;
    choiceNum: string;
    priority: string;
    levelLabel: string;
    dragReorderHint: string;
    addChoiceBtn: string;
    remarksPlaceholder: string;
    submitChoicesPrefix: string;
    choicesUnit: string;
    needsSectionTitle: string;
    saveNeedsNotifyBtn: string;
    needsNotifiedMsg: (count: number) => string;
    remindLateBtn: string;
    remindedMsg: (count: number) => string;
    closeCampaignBtn: string;
    campaignClosedMsg: string;
    colSubject: string;
    colCmSections: string;
    colTdGroups: string;
    colTpGroups: string;
    lateTeachersLabel: string;
    noneAllSubmitted: string;
    allocSectionTitle: string;
    formulaPrefix: string;
    proposeAutoBtn: string;
    autoProposedMsg: string;
    validateNotifyBtn: string;
    validatedMsg: (slots: number, teachers: number) => string;
    colSubjectType: string;
    colNeedAssigned: string;
    colState: string;
    colAssignedTeachers: string;
    colAction: string;
    uncoveredStatus: string;
    overcoveredStatus: string;
    coveredStatus: string;
    noTeacher: string;
    vacataireTag: string;
    wishRankTag: string;
    removePrompt: string;
    defaultRemoveMotif: string;
    removeBtn: string;
    assignVacBtn: string;
    addBtn: string;
    colTeacher: string;
    colStatusGrade: string;
    colCmTdTp: string;
    colVolume: string;
    colRef: string;
    colLoadStatus: string;
    modalTitlePrefix: string;
    vacatairesOptgroup: string;
    permanentsOptgroup: string;
    targetPlaceholder: string;
    cancelBtn: string;
    assignConfirmBtn: string;
    postValAdjustMotif: string;
    myWorkloadTitle: string;
    modulesLabel: string;
    noneModules: string;
    campaignStatuses: Record<string, string>;
    loadStatuses: Record<string, string>;
    timelineSteps: Record<string, string>;
  }
> = {
  ar: {
    title: 'M0 — حملة الرغبات وتوزيع الأعباء والمتعاقدين',
    deadlinePrefix: 'آخر أجل:',
    pdfBtn: 'تصدير PDF V-08',
    loadError: 'خطأ في تحميل بيانات M0',
    opError: 'حدث خطأ أثناء العملية',
    wishSavedMsg: 'تم إرسال بطاقة الرغبات بنجاح.',
    minChoicesErr: 'يجب إدخال 3 اختيارات على الأقل مرتبة بالأولوية (V-02 / RG-17).',
    wishFormTitle: 'استمارة رغبات الأستاذ الدائم (3 اختيارات على الأقل — V-02)',
    vacataireBadge: 'أستاذ متعاقد (RG-22)',
    vacataireNotice: 'الأساتذة المتعاقدون لا يملؤون بطاقة الرغبات؛ يوزعهم رئيس القسم مباشرة على الاحتياجات غير المغطاة (RG-22).',
    campaignClosedNotice: 'الحملة مغلقة: بطاقة الرغبات مقفلة حالياً.',
    choiceNum: 'الاختيار #',
    priority: 'الأولوية',
    levelLabel: 'المستوى',
    dragReorderHint: 'اسحب وأفلت البطاقات لإعادة ترتيب الأولويات',
    addChoiceBtn: 'إضافة اختيار',
    remarksPlaceholder: 'ملاحظات إضافية...',
    submitChoicesPrefix: 'إرسال',
    choicesUnit: 'اختيارات',
    needsSectionTitle: 'V-01 / V-03 — الاحتياجات حسب المادة والمتابعة وتذكير المتأخرين',
    saveNeedsNotifyBtn: 'حفظ الاحتياجات وإشعار الأساتذة (V-01)',
    needsNotifiedMsg: (c) => `تم حفظ الاحتياجات وإشعار ${c} أستاذاً دائماً.`,
    remindLateBtn: 'تذكير المتأخرين',
    remindedMsg: (c) => `تم إرسال تذكير J-2 إلى ${c} متأخر(ين) فقط.`,
    closeCampaignBtn: 'غلق الحملة',
    campaignClosedMsg: 'تم غلق الحملة: أصبحت بطاقات الرغبات مقفلة.',
    colSubject: 'المادة',
    colCmSections: 'أقسام المحاضرة CM',
    colTdGroups: 'أفواج TD',
    colTpGroups: 'أفواج TP',
    lateTeachersLabel: 'المتأخرون (لم يرسلوا): ',
    noneAllSubmitted: 'لا يوجد — 100% مكتمل',
    allocSectionTitle: 'V-04 / V-05 / V-06 — الاقتراح الآلي، المتعاقدون والاعتماد',
    formulaPrefix: 'صيغة RG-15:',
    proposeAutoBtn: 'اقتراح توزيع آلي (V-04)',
    autoProposedMsg: 'تم توليد الاقتراح الآلي (V-04). راجع الاحتياجات غير المغطاة.',
    validateNotifyBtn: 'اعتماد وإشعار (V-06)',
    validatedMsg: (s, t) => `تم اعتماد التوزيع (${s} حصة) — إشعار ${t} أستاذاً. جاهز لجدول التوقيت M1 (V-07)!`,
    colSubjectType: 'المادة · النوع',
    colNeedAssigned: 'الاحتياج / المعين',
    colState: 'الحالة (V-04)',
    colAssignedTeachers: 'الأساتذة المعينون',
    colAction: 'إجراء',
    uncoveredStatus: 'غير مغطى',
    overcoveredStatus: 'فائض',
    coveredStatus: 'مغطى',
    noTeacher: 'لا يوجد أستاذ',
    vacataireTag: 'متعاقد',
    wishRankTag: 'رغبة #',
    removePrompt: 'سبب السحب (RG-16):',
    defaultRemoveMotif: 'تعديل رئيس القسم',
    removeBtn: 'سحب',
    assignVacBtn: 'متعاقد / تعيين',
    addBtn: '+ إضافة',
    colTeacher: 'الأستاذ',
    colStatusGrade: 'الصفة · الرتبة',
    colCmTdTp: 'CM / TD / TP',
    colVolume: 'الحجم (RG-15)',
    colRef: 'المرجع (RG-18)',
    colLoadStatus: 'حالة العبء',
    modalTitlePrefix: 'تعيين',
    vacatairesOptgroup: 'المتعاقدون (V-05 / RG-22)',
    permanentsOptgroup: 'الأساتذة الدائمون',
    targetPlaceholder: 'الهدف (مثال: TD F05)',
    cancelBtn: 'إلغاء',
    assignConfirmBtn: 'تعيين',
    postValAdjustMotif: 'تعديل بعد الاعتماد',
    myWorkloadTitle: 'حجمي الساعي البيداغوجي (RG-15)',
    modulesLabel: 'المواد:',
    noneModules: 'لا يوجد',
    campaignStatuses: { OUVERTE: 'مفتوحة', CLOTUREE: 'مغلقة', VALIDEE: 'معتمدة' },
    loadStatuses: { SOUS_CHARGE: 'نقص عبء', CONFORME: 'مطابق', SURCHARGE: 'عبء زائد' },
    timelineSteps: {
      OUVERTURE_CAMPAGNE: 'فتح الحملة والاحتياجات (N1)',
      SAISIE_VOEUX_RELANCE: 'ملء الرغبات والتذكير J-2',
      PROPOSITION_VACATAIRES: 'الاقتراح الآلي والمتعاقدون',
      VALIDATION_EDT: 'الاعتماد النهائي وتغذية EDT',
    },
  },
  fr: {
    title: 'M0 — Campagne de vœux, Affectation des charges & Vacataires',
    deadlinePrefix: 'Clôture :',
    pdfBtn: 'PDF V-08',
    loadError: 'Erreur de chargement M0',
    opError: 'Erreur opération',
    wishSavedMsg: 'Fiche de vœux enregistrée avec succès.',
    minChoicesErr: 'Au moins 3 choix classés sont obligatoires (V-02 / RG-17).',
    wishFormTitle: 'Ma fiche de vœux (minimum 3 choix classés — V-02 / RG-17)',
    vacataireBadge: 'Vacataire (RG-22)',
    vacataireNotice: 'Les enseignants vacataires ne soumettent pas de fiche de vœux ; le chef de département vous affecte directement sur les besoins non couverts (RG-22).',
    campaignClosedNotice: 'La campagne est clôturée : votre fiche est verrouillée.',
    choiceNum: 'Choix #',
    priority: 'Priorité',
    levelLabel: 'Niveau',
    dragReorderHint: 'Glisser-déposer les cartes pour réordonner vos priorités',
    addChoiceBtn: 'Ajouter un choix',
    remarksPlaceholder: 'Remarques complémentaires...',
    submitChoicesPrefix: 'Soumettre',
    choicesUnit: 'choix',
    needsSectionTitle: 'V-01 / V-03 — Besoins par matière, suivi & relance des retardataires',
    saveNeedsNotifyBtn: 'Enregistrer besoins & Notifier (V-01)',
    needsNotifiedMsg: (c) => `Besoins enregistrés & ${c} enseignants permanents notifiés.`,
    remindLateBtn: 'Relancer retardataires',
    remindedMsg: (c) => `Relance J-2 envoyée à ${c} retardataire(s) uniquement.`,
    closeCampaignBtn: 'Clôturer la campagne',
    campaignClosedMsg: 'Campagne clôturée : les fiches de vœux sont désormais verrouillées.',
    colSubject: 'Matière',
    colCmSections: 'Sections CM',
    colTdGroups: 'Groupes TD',
    colTpGroups: 'Groupes TP',
    lateTeachersLabel: 'Retardataires (non soumis) : ',
    noneAllSubmitted: 'Aucun — 100% soumis',
    allocSectionTitle: 'V-04 / V-05 / V-06 — Proposition automatique, Vacataires & Validation',
    formulaPrefix: 'Formule RG-15 :',
    proposeAutoBtn: 'Proposer affectation auto (V-04)',
    autoProposedMsg: 'Proposition automatique générée (V-04). Vérifiez les besoins non couverts.',
    validateNotifyBtn: 'Valider et notifier (V-06)',
    validatedMsg: (s, t) => `Affectation validée (${s} créneaux) — ${t} enseignants notifiés. Prêt pour M1 EDT (V-07) !`,
    colSubjectType: 'Matière · Type',
    colNeedAssigned: 'Besoin / Affecté',
    colState: 'État (V-04)',
    colAssignedTeachers: 'Enseignants affectés',
    colAction: 'Action',
    uncoveredStatus: 'NON COUVERT',
    overcoveredStatus: 'SUR-COUVERTURE',
    coveredStatus: 'COUVERT',
    noTeacher: 'Aucun enseignant',
    vacataireTag: 'Vacataire',
    wishRankTag: 'Vœu #',
    removePrompt: 'Motif du retrait (RG-16) :',
    defaultRemoveMotif: 'Ajustement chef',
    removeBtn: 'Retirer',
    assignVacBtn: 'Vacataire / Affecter',
    addBtn: '+ Ajouter',
    colTeacher: 'Enseignant',
    colStatusGrade: 'Statut · Grade',
    colCmTdTp: 'CM / TD / TP',
    colVolume: 'Volume (RG-15)',
    colRef: 'Réf. (RG-18)',
    colLoadStatus: 'Statut Charge',
    modalTitlePrefix: 'Affecter',
    vacatairesOptgroup: 'Vacataires (V-05 / RG-22)',
    permanentsOptgroup: 'Enseignants Permanents',
    targetPlaceholder: 'Cible (ex: TD F05)',
    cancelBtn: 'Annuler',
    assignConfirmBtn: 'Affecter',
    postValAdjustMotif: 'Ajustement post-validation',
    myWorkloadTitle: 'Ma charge pédagogique (RG-15)',
    modulesLabel: 'Modules :',
    noneModules: 'Aucun',
    campaignStatuses: { OUVERTE: 'OUVERTE', CLOTUREE: 'CLÔTURÉE', VALIDEE: 'VALIDÉE' },
    loadStatuses: { SOUS_CHARGE: 'SOUS-CHARGE', CONFORME: 'CONFORME', SURCHARGE: 'SURCHARGE' },
    timelineSteps: {
      OUVERTURE_CAMPAGNE: 'Ouverture & besoins (N1)',
      SAISIE_VOEUX_RELANCE: 'Fiches de vœux & relance J-2',
      PROPOSITION_VACATAIRES: 'Proposition auto, ajustement & vacataires',
      VALIDATION_EDT: 'Validation définitive & alimentation EDT',
    },
  },
  en: {
    title: 'M0 — Wishes Campaign, Workload Allocation & Part-Time Lecturers',
    deadlinePrefix: 'Deadline:',
    pdfBtn: 'PDF V-08',
    loadError: 'Error loading M0 data',
    opError: 'Operation failed',
    wishSavedMsg: 'Wish form submitted successfully.',
    minChoicesErr: 'At least 3 ranked choices are required (V-02 / RG-17).',
    wishFormTitle: 'My Wish Form (minimum 3 ranked choices — V-02 / RG-17)',
    vacataireBadge: 'Adjunct / Part-Time (RG-22)',
    vacataireNotice: 'Adjunct instructors do not submit wish forms; the department chair assigns you directly to uncovered needs (RG-22).',
    campaignClosedNotice: 'The campaign is closed: your wish form is locked.',
    choiceNum: 'Choice #',
    priority: 'Priority',
    levelLabel: 'Level',
    dragReorderHint: 'Drag & drop cards to reorder priorities',
    addChoiceBtn: 'Add choice',
    remarksPlaceholder: 'Additional remarks...',
    submitChoicesPrefix: 'Submit',
    choicesUnit: 'choices',
    needsSectionTitle: 'V-01 / V-03 — Module Needs, Tracking & Late Reminders',
    saveNeedsNotifyBtn: 'Save Needs & Notify (V-01)',
    needsNotifiedMsg: (c) => `Needs saved & ${c} permanent instructors notified.`,
    remindLateBtn: 'Remind Late Staff',
    remindedMsg: (c) => `J-2 reminder sent only to ${c} late instructor(s).`,
    closeCampaignBtn: 'Close Campaign',
    campaignClosedMsg: 'Campaign closed: wish forms are now locked.',
    colSubject: 'Module',
    colCmSections: 'CM Sections',
    colTdGroups: 'TD Groups',
    colTpGroups: 'TP Groups',
    lateTeachersLabel: 'Late / Pending: ',
    noneAllSubmitted: 'None — 100% submitted',
    allocSectionTitle: 'V-04 / V-05 / V-06 — Auto-Allocation, Adjuncts & Validation',
    formulaPrefix: 'RG-15 Formula:',
    proposeAutoBtn: 'Auto-Propose Loads (V-04)',
    autoProposedMsg: 'Auto-allocation generated (V-04). Review uncovered needs below.',
    validateNotifyBtn: 'Validate & Notify (V-06)',
    validatedMsg: (s, t) => `Allocations validated (${s} slots) — ${t} instructors notified. Ready for M1 EDT (V-07)!`,
    colSubjectType: 'Module · Type',
    colNeedAssigned: 'Assigned / Need',
    colState: 'State (V-04)',
    colAssignedTeachers: 'Assigned Instructors',
    colAction: 'Action',
    uncoveredStatus: 'UNCOVERED',
    overcoveredStatus: 'OVER-COVERED',
    coveredStatus: 'COVERED',
    noTeacher: 'Unassigned',
    vacataireTag: 'Adjunct',
    wishRankTag: 'Wish #',
    removePrompt: 'Removal reason (RG-16):',
    defaultRemoveMotif: 'Chair adjustment',
    removeBtn: 'Remove',
    assignVacBtn: 'Adjunct / Assign',
    addBtn: '+ Add',
    colTeacher: 'Instructor',
    colStatusGrade: 'Status · Rank',
    colCmTdTp: 'CM / TD / TP',
    colVolume: 'Hours (RG-15)',
    colRef: 'Ref. (RG-18)',
    colLoadStatus: 'Load Status',
    modalTitlePrefix: 'Assign',
    vacatairesOptgroup: 'Adjuncts (V-05 / RG-22)',
    permanentsOptgroup: 'Permanent Instructors',
    targetPlaceholder: 'Target (e.g., TD F05)',
    cancelBtn: 'Cancel',
    assignConfirmBtn: 'Assign',
    postValAdjustMotif: 'Post-validation adjustment',
    myWorkloadTitle: 'My Teaching Workload (RG-15)',
    modulesLabel: 'Modules:',
    noneModules: 'None',
    campaignStatuses: { OUVERTE: 'OPEN', CLOTUREE: 'CLOSED', VALIDEE: 'VALIDATED' },
    loadStatuses: { SOUS_CHARGE: 'UNDERLOAD', CONFORME: 'ON TARGET', SURCHARGE: 'OVERLOAD' },
    timelineSteps: {
      OUVERTURE_CAMPAGNE: 'Campaign Opened & Needs (N1)',
      SAISIE_VOEUX_RELANCE: 'Wish Submissions & J-2 Reminder',
      PROPOSITION_VACATAIRES: 'Auto-Proposal, Adjustments & Adjuncts',
      VALIDATION_EDT: 'Final Validation & Feed to M1 EDT',
    },
  },
};

interface Props {
  userRole: string;
  delegatedPermissions?: string[];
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
  uid: string;
  module_id: string;
  specialite: string;
  niveau: string;
  type: 'CM' | 'TD' | 'TP';
  remarque: string;
}

const LEVEL_OPTIONS = ['L1', 'L2', 'L3', 'M1', 'M2'] as const;

export function M0WishesPanel({
  userRole,
  delegatedPermissions = [],
  onDataChanged,
}: Props) {
  const { lang } = useLanguage();
  const L = M0_LABELS[lang];
  const isTeacher = userRole === 'A2_ENSEIGNANT';
  const isN1 = userRole === 'N1_CHEF_DEPT';
  const isGovernance =
    isN1 ||
    userRole === 'N2_DOYEN' ||
    userRole === 'N3_RECTORAT' ||
    (userRole === 'R2_ADJOINT' && delegatedPermissions.includes('APPROVE_MODULE_REQUESTS'));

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

  const nextUidRef = useRef(1);
  const makeChoiceUid = () => `choice-${nextUidRef.current++}`;

  const [choices, setChoices] = useState<ChoiceDraft[]>([]);
  const [draggingUid, setDraggingUid] = useState<string | null>(null);
  const [dropTargetUid, setDropTargetUid] = useState<string | null>(null);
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
                    uid: makeChoiceUid(),
                    module_id: res.modules[0].id,
                    specialite: res.modules[0].specialite ?? '',
                    niveau: res.modules[0].niveau ?? 'L3',
                    type: 'CM',
                    remarque: '',
                  },
                  {
                    uid: makeChoiceUid(),
                    module_id: res.modules[0].id,
                    specialite: res.modules[0].specialite ?? '',
                    niveau: res.modules[0].niveau ?? 'L3',
                    type: 'TD',
                    remarque: '',
                  },
                  {
                    uid: makeChoiceUid(),
                    module_id: (res.modules[1] ?? res.modules[0]).id,
                    specialite: (res.modules[1] ?? res.modules[0]).specialite ?? '',
                    niveau: (res.modules[1] ?? res.modules[0]).niveau ?? 'L3',
                    type: 'TP',
                    remarque: '',
                  },
                ]
          );
        }
      } catch (e) {
        if (active) setErr(e instanceof ApiError ? e.message : L.loadError);
      }
    }
    void fetchInitial();
    return () => {
      active = false;
    };
  }, [L.loadError, refreshTick]);

  async function runAction(fn: () => Promise<void>) {
    setErr(null);
    setMsg(null);
    setBusy(true);
    try {
      await fn();
      setRefreshTick((n) => n + 1);
      onDataChanged?.();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : L.opError);
    } finally {
      setBusy(false);
    }
  }

  function addChoiceRow() {
    const firstMod = data?.modules[0];
    if (!firstMod) return;
    setChoices((prev) => {
      if (prev.length >= 4) return prev;
      return [
        ...prev,
        {
          uid: makeChoiceUid(),
          module_id: firstMod.id,
          specialite: firstMod.specialite ?? '',
          niveau: firstMod.niveau ?? 'L3',
          type: 'TD',
          remarque: '',
        },
      ];
    });
  }

  function reorderChoiceByUid(sourceUid: string, targetUid: string) {
    if (!sourceUid || sourceUid === targetUid) return;
    setChoices((prev) => {
      const fromIdx = prev.findIndex((c) => c.uid === sourceUid);
      const toIdx = prev.findIndex((c) => c.uid === targetUid);
      if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  }

  async function handleSubmitWish(e: React.FormEvent) {
    e.preventDefault();
    if (choices.length < 3 || choices.length > 4) {
      setErr(L.minChoicesErr);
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
            creneaux_preferes: [],
            creneaux_indisponibles: [],
            remarque: c.remarque,
          })),
          remarque,
        }),
      });
      setMsg(L.wishSavedMsg);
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
              <h2 className="text-lg font-bold text-[#1D1D1F]">{L.title}</h2>
              {campaign && (
                <p className="font-mono text-xs text-[#6E6E73]">
                  {campaign.titre} · {campaign.semestre} · {L.deadlinePrefix} {campaign.date_cloture.slice(0, 10)}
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
                {L.campaignStatuses[campaign.statut] ?? campaign.statut}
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
                <span>{L.pdfBtn}</span>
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
                <div className="mt-0.5 font-semibold">{L.timelineSteps[step.step] ?? step.label}</div>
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
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#1D1D1F]">{L.wishFormTitle}</h3>
              {data?.currentTeacherStatut !== 'VACATAIRE' && campaign?.ouverte && (
                <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[#6E6E73]">
                  <GripVertical className="h-3 w-3 text-[#8E8E93]" />
                  <span>{L.dragReorderHint}</span>
                </p>
              )}
            </div>
            {data?.currentTeacherStatut === 'VACATAIRE' && (
              <StatusBadge variant="orange">{L.vacataireBadge}</StatusBadge>
            )}
          </div>

          {data?.currentTeacherStatut === 'VACATAIRE' ? (
            <div className="rounded-2xl bg-[#FEF3C7] p-4 text-xs text-[#92400E]">
              {L.vacataireNotice}
            </div>
          ) : !campaign?.ouverte ? (
            <div className="flex items-center gap-2 rounded-2xl bg-[#F5F5F7] p-4 text-xs font-medium text-[#6E6E73]">
              <Lock className="h-4 w-4" />
              <span>{L.campaignClosedNotice}</span>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmitWish(e)} className="space-y-3">
              {choices.map((ch, idx) => {
                const isDragging = draggingUid === ch.uid;
                const isDropTarget = Boolean(
                  draggingUid && draggingUid !== ch.uid && dropTargetUid === ch.uid
                );
                return (
                <motion.div
                  key={ch.uid}
                  layout
                  transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                >
                  <div
                    draggable
                    onDragStart={(e) => {
                      const tag = (e.target as HTMLElement | null)?.tagName;
                      if (tag === 'SELECT' || tag === 'INPUT' || tag === 'OPTION') {
                        e.preventDefault();
                        return;
                      }
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', ch.uid);
                      setDraggingUid(ch.uid);
                    }}
                    onDragEnd={() => {
                      setDraggingUid(null);
                      setDropTargetUid(null);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      e.dataTransfer.dropEffect = 'move';
                      if (draggingUid && draggingUid !== ch.uid && dropTargetUid !== ch.uid) {
                        setDropTargetUid(ch.uid);
                      }
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node | null) && dropTargetUid === ch.uid) {
                        setDropTargetUid(null);
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const sourceUid = draggingUid || e.dataTransfer.getData('text/plain') || '';
                      setDraggingUid(null);
                      setDropTargetUid(null);
                      if (sourceUid && sourceUid !== ch.uid) {
                        reorderChoiceByUid(sourceUid, ch.uid);
                      }
                    }}
                    className={`group grid grid-cols-1 gap-2 rounded-2xl border p-3 transition-all sm:grid-cols-4 cursor-grab active:cursor-grabbing ${
                      isDragging
                        ? 'scale-[0.98] border-[#E5E5EA] bg-[#F5F5F7] opacity-40'
                        : isDropTarget
                          ? 'scale-[1.01] border-[#0284C7] bg-[#EFF6FF] ring-2 ring-[#0284C7]/60 shadow-md'
                          : 'border-[#E5E5EA] bg-[#FBFBFD] hover:-translate-y-0.5 hover:border-[#00752E]/40 hover:shadow-sm'
                    }`}
                  >
                  <div className="flex items-center justify-between sm:col-span-4">
                    <div className="flex items-center gap-1.5">
                      <GripVertical className="h-4 w-4 shrink-0 text-[#8E8E93] transition-colors group-hover:text-[#00752E]" />
                      <span className="font-mono text-xs font-bold text-[#00752E]">
                        {L.choiceNum}{idx + 1} ({L.priority} {idx + 1})
                      </span>
                    </div>
                    {choices.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setChoices((prev) => prev.filter((_, i) => i !== idx))}
                        className="flex h-6 w-6 items-center justify-center rounded-lg text-xs text-[#DC220B] hover:bg-[#FDECEB] cursor-pointer"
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
                    aria-label={L.levelLabel}
                    value={ch.niveau}
                    onChange={(e) =>
                      setChoices((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, niveau: e.target.value } : row
                        )
                      )
                    }
                    className="rounded-xl border border-[#E5E5EA] bg-white px-2.5 py-1.5 text-xs font-semibold"
                  >
                    {LEVEL_OPTIONS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {L.levelLabel} : {lvl}
                      </option>
                    ))}
                  </select>
                  </div>
                </motion.div>
                );
              })}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={choices.length >= 4}
                  onClick={addChoiceRow}
                  className="inline-flex items-center gap-1 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1.5 text-xs font-semibold text-[#1D1D1F] cursor-pointer disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{L.addChoiceBtn} ({choices.length}/4)</span>
                </button>
                <input
                  type="text"
                  value={remarque}
                  onChange={(e) => setRemarque(e.target.value)}
                  placeholder={L.remarksPlaceholder}
                  className="flex-1 rounded-full border border-[#E5E5EA] bg-[#FBFBFD] px-3.5 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#00752E] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#005C24] cursor-pointer disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{L.submitChoicesPrefix} ({choices.length} {L.choicesUnit})</span>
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
            <h3 className="text-sm font-bold text-[#1D1D1F]">{L.needsSectionTitle}</h3>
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
                    setMsg(L.needsNotifiedMsg(r.notifiedCount));
                  })
                }
                className="rounded-full border border-[#00752E] bg-[#EAF6EE] px-3 py-1.5 text-xs font-semibold text-[#005C24] cursor-pointer"
              >
                {L.saveNeedsNotifyBtn}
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
                      setMsg(L.remindedMsg(r.remindedCount));
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-full bg-[#D97706] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  <BellRing className="h-3.5 w-3.5" />
                  <span>{L.remindLateBtn} ({stats.retardataires.length})</span>
                </button>
              )}

              {campaign.ouverte && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void runAction(async () => {
                      await apiRequest('/wishes/campaign/close', { method: 'POST' });
                      setMsg(L.campaignClosedMsg);
                    })
                  }
                  className="rounded-full bg-[#1D1D1F] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  {L.closeCampaignBtn}
                </button>
              )}
            </div>
          </div>

          {/* Besoins editor */}
          <div className="overflow-x-auto rounded-2xl border border-[#E5E5EA]">
            <table className="w-full text-xs">
              <thead className="bg-[#F5F5F7] text-[#6E6E73]">
                <tr>
                  <th className="px-3 py-2 text-start">{L.colSubject}</th>
                  <th className="px-3 py-2 text-center">{L.colCmSections}</th>
                  <th className="px-3 py-2 text-center">{L.colTdGroups}</th>
                  <th className="px-3 py-2 text-center">{L.colTpGroups}</th>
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
              <span className="font-bold text-[#1D1D1F]">{L.lateTeachersLabel}</span>
              {stats.retardataires.length === 0 ? (
                <span className="text-[#00752E] font-semibold">{L.noneAllSubmitted}</span>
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
              <h3 className="text-sm font-bold text-[#1D1D1F]">{L.allocSectionTitle}</h3>
              <p className="text-xs text-[#6E6E73]">
                {L.formulaPrefix} (CM + TD × {data?.params?.ponderation_td ?? 1} + TP × {data?.params?.ponderation_tp ?? 0.75}) × 1,5h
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
                      setMsg(L.autoProposedMsg);
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0284C7] px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{L.proposeAutoBtn}</span>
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
                      setMsg(L.validatedMsg(r.validatedCount, r.notifiedTeachers));
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#00752E] px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{L.validateNotifyBtn}</span>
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
                    <th className="px-3 py-2 text-start">{L.colSubjectType}</th>
                    <th className="px-3 py-2 text-center">{L.colNeedAssigned}</th>
                    <th className="px-3 py-2 text-center">{L.colState}</th>
                    <th className="px-3 py-2 text-start">{L.colAssignedTeachers}</th>
                    {isN1 && <th className="px-3 py-2 text-end">{L.colAction}</th>}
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
                            ? `${L.uncoveredStatus} (-${row.missing})`
                            : row.status === 'SUR_COUVERTURE'
                              ? `${L.overcoveredStatus} (+${row.excess})`
                              : L.coveredStatus}
                        </StatusBadge>
                      </td>
                      <td className="px-3 py-2 space-y-1">
                        {row.assigned_targets.length === 0 ? (
                          <span className="text-[#AC1300] font-medium">{L.noTeacher}</span>
                        ) : (
                          row.assigned_targets.map((t) => (
                            <div key={t.affectation_id} className="flex items-center justify-between gap-2">
                              <span>
                                <strong>{t.cible_label}</strong> → {t.enseignant_nom}
                                {t.statut_enseignant === 'VACATAIRE' && (
                                  <span className="ms-1 rounded bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] text-[#92400E]">
                                    {L.vacataireTag}
                                  </span>
                                )}
                                {t.rang_voeu && (
                                  <span className="ms-1 font-mono text-[10px] text-[#00752E]">
                                    ({L.wishRankTag}{t.rang_voeu})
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
                                          ? window.prompt(L.removePrompt) || L.defaultRemoveMotif
                                          : '';
                                      await apiRequest(`/wishes/allocations/${t.affectation_id}`, {
                                        method: 'DELETE',
                                        body: JSON.stringify({ motif }),
                                      });
                                    })
                                  }
                                  className="text-[#DC220B] hover:underline cursor-pointer"
                                >
                                  {L.removeBtn}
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
                            <span>{row.missing > 0 ? L.assignVacBtn : L.addBtn}</span>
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
                    <th className="px-3 py-2 text-start">{L.colTeacher}</th>
                    <th className="px-3 py-2 text-center">{L.colStatusGrade}</th>
                    <th className="px-3 py-2 text-center">{L.colCmTdTp}</th>
                    <th className="px-3 py-2 text-center">{L.colVolume}</th>
                    <th className="px-3 py-2 text-center">{L.colRef}</th>
                    <th className="px-3 py-2 text-center">{L.colLoadStatus}</th>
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
                          {L.loadStatuses[w.statut_charge] ?? w.statut_charge} ({w.ecart_h > 0 ? `+${w.ecart_h}` : w.ecart_h}h)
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
              {L.modalTitlePrefix} {assignModal.module_code} ({assignModal.type}) — V-04 / V-05
            </h3>
            <select
              value={assignModal.teacherId}
              onChange={(e) =>
                setAssignModal({ ...assignModal, teacherId: e.target.value })
              }
              className="w-full rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 text-xs"
            >
              <optgroup label={L.vacatairesOptgroup}>
                {data.vacataires.map((v) => (
                  <option key={v.id} value={v.id}>
                    [{L.vacataireTag.toUpperCase()}] {v.nom_complet} ({v.specialite})
                  </option>
                ))}
              </optgroup>
              <optgroup label={L.permanentsOptgroup}>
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
              placeholder={L.targetPlaceholder}
              className="w-full rounded-xl border border-[#E5E5EA] px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAssignModal(null)}
                className="rounded-full bg-[#F5F5F7] px-4 py-1.5 text-xs font-semibold text-[#6E6E73]"
              >
                {L.cancelBtn}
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
                            ? L.postValAdjustMotif
                            : undefined,
                      }),
                    });
                    setAssignModal(null);
                  })
                }
                className="rounded-full bg-[#00752E] px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                {L.assignConfirmBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Teacher's own workload summary */}
      {isTeacher && data?.workloads && data.workloads.length > 0 && (
        <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5">
          <h3 className="text-sm font-bold text-[#1D1D1F] mb-2">{L.myWorkloadTitle}</h3>
          {data.workloads.map((w) => (
            <div key={w.enseignant_id} className="flex flex-wrap items-center gap-3 text-xs">
              <StatusBadge variant="green" mono>
                {w.volume_hebdo_h}h / {w.charge_reference_h}h ({L.loadStatuses[w.statut_charge] ?? w.statut_charge})
              </StatusBadge>
              <span className="text-[#6E6E73]">
                {w.nb_cm} CM · {w.nb_td} TD · {w.nb_tp} TP · {L.modulesLabel} {w.modules_affectes.join(', ') || L.noneModules}
              </span>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
