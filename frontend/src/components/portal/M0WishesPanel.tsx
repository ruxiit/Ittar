'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, Reorder, useDragControls } from 'framer-motion';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { Lang } from '@/i18n/dictionaries';
import { ApiError, apiDownloadBlob, apiRequest } from '@/lib/api';

/* ─── Filled Apple SF-Symbols-style Icons (no stars, solid fill) ─────────── */

function SolidClipboardIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M9 2a2 2 0 0 0-2 2H5.5A2.5 2.5 0 0 0 3 6.5v13A2.5 2.5 0 0 0 5.5 22h13a2.5 2.5 0 0 0 2.5-2.5v-13A2.5 2.5 0 0 0 18.5 4H17a2 2 0 0 0-2-2H9Zm0 1.8h6a.4.4 0 0 1 .4.4v1.1a.4.4 0 0 1-.4.4H9a.4.4 0 0 1-.4-.4V4.2a.4.4 0 0 1 .4-.4Zm6.53 7.47a.85.85 0 0 1 0 1.2l-4.25 4.25a.85.85 0 0 1-1.2 0l-2.1-2.1a.85.85 0 1 1 1.2-1.2l1.5 1.5 3.65-3.65a.85.85 0 0 1 1.2 0Z" />
    </svg>
  );
}

function SolidTeacherCapIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M11.34 3.35a1.5 1.5 0 0 1 1.32 0l8.5 4.12a.95.95 0 0 1 0 1.72l-8.5 4.12a1.5 1.5 0 0 1-1.32 0l-8.5-4.12a.95.95 0 0 1 0-1.72l8.5-4.12ZM5.5 12.1l5.19 2.52a3 3 0 0 0 2.62 0l5.19-2.52v3.32c0 1.77-2.91 3.33-6.5 3.33s-6.5-1.56-6.5-3.33V12.1Zm14.75-1.85a.75.75 0 0 1 .75.75v4.5a.75.75 0 0 1-1.5 0V11a.75.75 0 0 1 .75-.75Z" />
    </svg>
  );
}

function SolidUsersIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M9.5 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8Zm0 9.75c3.47 0 6.5 1.78 6.5 4.12V19a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-1.13c0-2.34 3.03-4.12 6.5-4.12Zm7-7.75a3 3 0 1 1 0 6 3 3 0 0 1 0-6Zm.9 7.56c2.2.34 3.6 1.52 3.6 3.06V19a1 1 0 0 1-1 1h-2.54v-2.13c0-1.69-.7-3.19-1.88-4.24.59-.08 1.21-.11 1.82-.07Z" />
    </svg>
  );
}

function SolidBookIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M6.5 3A2.5 2.5 0 0 0 4 5.5v13A2.5 2.5 0 0 0 6.5 21H19a1 1 0 0 0 1-1v-1.5a.5.5 0 0 0-.5-.5H6.75a1.25 1.25 0 1 1 0-2.5H19a1 1 0 0 0 1-1V4a1 1 0 0 0-1-1H6.5Z" />
    </svg>
  );
}

function SolidDownloadIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 3a1 1 0 0 1 1 1v8.1l2.3-2.3a1 1 0 1 1 1.4 1.42l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 1.4-1.42L11 12.1V4a1 1 0 0 1 1-1ZM5 17a1 1 0 0 1 1 1v1h12v-1a1 1 0 1 1 2 0v1.5A1.5 1.5 0 0 1 18.5 21h-13A1.5 1.5 0 0 1 4 19.5V18a1 1 0 0 1 1-1Z" />
    </svg>
  );
}

function SolidBellIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 2.5a1.5 1.5 0 0 1 1.5 1.5v.41A6.5 6.5 0 0 1 18.5 10.7v4.14l1.28 1.92a.9.9 0 0 1-.75 1.4H4.97a.9.9 0 0 1-.75-1.4L5.5 14.84V10.7a6.5 6.5 0 0 1 5-6.29V4A1.5 1.5 0 0 1 12 2.5Zm-2.5 17h5a2.5 2.5 0 0 1-5 0Z" />
    </svg>
  );
}

function SolidLockIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 2.5A4.5 4.5 0 0 0 7.5 7v2.5H6.5A2.5 2.5 0 0 0 4 12v7.5A2.5 2.5 0 0 0 6.5 22h11a2.5 2.5 0 0 0 2.5-2.5V12a2.5 2.5 0 0 0-2.5-2.5h-1V7A4.5 4.5 0 0 0 12 2.5Zm-2.5 7V7a2.5 2.5 0 0 1 5 0v2.5h-5Zm2.5 4.25a1.5 1.5 0 0 1 .75 2.8V18a.75.75 0 0 1-1.5 0v-1.45a1.5 1.5 0 0 1 .75-2.8Z" />
    </svg>
  );
}

function SolidWandIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M16.17 3.17a2.25 2.25 0 0 1 3.18 0l1.48 1.48a2.25 2.25 0 0 1 0 3.18L8.17 20.49a2.25 2.25 0 0 1-3.18 0L3.51 19a2.25 2.25 0 0 1 0-3.18L16.17 3.17Zm-.65 2.91 2.4 2.4 1.5-1.5a.25.25 0 0 0 0-.35L17.94 5.15a.25.25 0 0 0-.35 0l-2.07 2.07ZM6 4a1 1 0 0 1 1 1v1h1a1 1 0 1 1 0 2H7v1a1 1 0 1 1-2 0V8H4a1 1 0 1 1 0-2h1V5a1 1 0 0 1 1-1Zm12 11a1 1 0 0 1 1 1v1h1a1 1 0 1 1 0 2h-1v1a1 1 0 1 1-2 0v-1h-1a1 1 0 1 1 0-2h1v-1a1 1 0 0 1 1-1Z" />
    </svg>
  );
}

function SolidCheckCircleIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 2.25a9.75 9.75 0 1 0 0 19.5 9.75 9.75 0 0 0 0-19.5Zm4.28 7.97-4.8 4.8a.9.9 0 0 1-1.27 0l-2.2-2.2a.9.9 0 1 1 1.27-1.27l1.57 1.56 4.16-4.16a.9.9 0 1 1 1.27 1.27Z" />
    </svg>
  );
}

function SolidSendIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M3.4 4.13a1.2 1.2 0 0 1 1.3-.18l16.1 7.15a1.1 1.1 0 0 1 0 2.01L4.7 20.26a1.2 1.2 0 0 1-1.64-1.45l1.62-5.36 7.82-.95a.5.5 0 0 0 0-1l-7.82-.95-1.62-5.36a1.2 1.2 0 0 1 .34-1.06Z" />
    </svg>
  );
}

function SolidPlusIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 4a1.2 1.2 0 0 1 1.2 1.2v5.6h5.6a1.2 1.2 0 1 1 0 2.4h-5.6v5.6a1.2 1.2 0 1 1-2.4 0v-5.6H5.2a1.2 1.2 0 1 1 0-2.4h5.6V5.2A1.2 1.2 0 0 1 12 4Z" />
    </svg>
  );
}

function SolidMinusIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M5.2 10.8h13.6a1.2 1.2 0 1 1 0 2.4H5.2a1.2 1.2 0 1 1 0-2.4Z" />
    </svg>
  );
}

function SolidTrashIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M9.5 3a1.5 1.5 0 0 0-1.41 1H5a1 1 0 1 0 0 2h14a1 1 0 1 0 0-2h-3.09A1.5 1.5 0 0 0 14.5 3h-5ZM6 7.5h12l-.86 11.16A2.5 2.5 0 0 1 14.65 21h-5.3a2.5 2.5 0 0 1-2.49-2.34L6 7.5Z" />
    </svg>
  );
}

function SolidGripIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <circle cx="9" cy="6" r="1.6" />
      <circle cx="15" cy="6" r="1.6" />
      <circle cx="9" cy="12" r="1.6" />
      <circle cx="15" cy="12" r="1.6" />
      <circle cx="9" cy="18" r="1.6" />
      <circle cx="15" cy="18" r="1.6" />
    </svg>
  );
}

function SolidChevronUpIcon({ className = 'w-3.5 h-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12.71 7.29a1 1 0 0 0-1.42 0l-6 6a1 1 0 0 0 1.42 1.42L12 9.41l5.29 5.3a1 1 0 0 0 1.42-1.42l-6-6Z" />
    </svg>
  );
}

function SolidChevronDownIcon({ className = 'w-3.5 h-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M11.29 16.71a1 1 0 0 0 1.42 0l6-6a1 1 0 0 0-1.42-1.42L12 14.59l-5.29-5.3a1 1 0 0 0-1.42 1.42l6 6Z" />
    </svg>
  );
}

function SolidXCircleIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 2.25a9.75 9.75 0 1 0 0 19.5 9.75 9.75 0 0 0 0-19.5Zm3.35 11.7a.9.9 0 0 1-1.27 1.27L12 13.15l-2.08 2.07a.9.9 0 0 1-1.27-1.27L10.72 12 8.65 9.93a.9.9 0 1 1 1.27-1.28L12 10.73l2.08-2.08a.9.9 0 1 1 1.27 1.28L13.28 12l2.07 2.07Z" />
    </svg>
  );
}

/* ─── Minimal Trilingual Labels ──────────────────────────────────────────── */

const M0_LABELS: Record<
  Lang,
  {
    title: string;
    pdfBtn: string;
    loadError: string;
    opError: string;
    wishSavedMsg: string;
    wishSubmittedBtn: string;
    wishSubmittedLockedMsg: string;
    minChoicesErr: string;
    statusOpen: string;
    statusClosed: string;
    statusValidated: string;
    vacataireBadge: string;
    vacataireNote: string;
    closedBadge: string;
    addChoiceBtn: string;
    remarksPlaceholder: string;
    submitChoicesBtn: string;
    myWorkload: string;
    tabCoverage: string;
    tabWorkloads: string;
    tabNeeds: string;
    filterAll: string;
    filterMissing: string;
    filterExcess: string;
    wishesToggle: string;
    modulesWishTitle: string;
    teacherUnit: string;
    endCampaignBtn: string;
    saveNeedsBtn: string;
    remindBtn: string;
    closeCampaignBtn: string;
    coveredLabel: string;
    missingLabel: string;
    excessLabel: string;
    conformeLabel: string;
    sousChargeLabel: string;
    surchargeLabel: string;
    pendingTeachers: string;
    assignTitle: string;
    teacherField: string;
    permanentsGroup: string;
    vacatairesGroup: string;
    targetField: string;
    reasonPlaceholder: string;
    reasonPrompt: string;
    assignBtn: string;
    cancelBtn: string;
    removeTitle: string;
    needsSavedMsg: string;
    notifiedUnit: string;
    remindedMsg: string;
    campaignClosedMsg: string;
    autoProposedMsg: string;
    validatedMsg: string;
    assignedMsg: string;
    removedMsg: string;
    permanentTag: string;
    vacataireTag: string;
    emptyList: string;
    noCampaign: string;
    noCampaignTeacherDesc: string;
    createCampaignBtn: string;
    editCampaignBtn: string;
    campaignModalTitle: string;
    campaignTitleLabel: string;
    semesterLabel: string;
    startDateLabel: string;
    endDateLabel: string;
    quickDurationLabel: string;
    daysUnit: string;
    launchCampaignBtn: string;
    campaignCreatedMsg: string;
    invalidDatesErr: string;
    pastCampaignsTitle: string;
    currentCampaignBadge: string;
    backToCurrentBtn: string;
    viewingArchivedMsg: string;
    deleteCampaignBtn: string;
    campaignDeletedMsg: string;
    confirmDeleteCampaign: string;
  }
> = {
  ar: {
    title: 'الرغبات والأعباء',
    pdfBtn: 'PDF',
    loadError: 'تعذر التحميل',
    opError: 'تعذر التنفيذ',
    wishSavedMsg: 'تم إرسال الرغبات',
    wishSubmittedBtn: 'تم إرسال الرغبات',
    wishSubmittedLockedMsg: 'تم حفظ وإرسال رغباتك بنجاح — لا يمكن التعديل أو الإرسال مرة أخرى.',
    minChoicesErr: 'اختر 3 رغبات على الأقل',
    statusOpen: 'مفتوحة',
    statusClosed: 'مغلقة',
    statusValidated: 'معتمدة',
    vacataireBadge: 'متعاقد',
    vacataireNote: 'التعيين يتم من طرف رئيس القسم',
    closedBadge: 'انتهت المهلة',
    addChoiceBtn: 'إضافة رغبة',
    remarksPlaceholder: 'ملاحظة...',
    submitChoicesBtn: 'إرسال الرغبات',
    myWorkload: 'حجمي الساعي',
    tabCoverage: 'التغطية',
    tabWorkloads: 'الأحمال',
    tabNeeds: 'الاحتياجات',
    filterAll: 'الكل',
    filterMissing: 'عجز',
    filterExcess: 'فائض',
    wishesToggle: 'رغبات الأساتذة',
    modulesWishTitle: 'الرغبات حسب المقياس',
    teacherUnit: 'أستاذ',
    endCampaignBtn: 'إنهاء الحملة',
    saveNeedsBtn: 'حفظ وإشعار',
    remindBtn: 'تذكير',
    closeCampaignBtn: 'إغلاق',
    coveredLabel: 'مغطى',
    missingLabel: 'عجز',
    excessLabel: 'فائض',
    conformeLabel: 'متطابق',
    sousChargeLabel: 'نقص',
    surchargeLabel: 'فائض',
    pendingTeachers: 'بانتظار الإرسال',
    assignTitle: 'تعيين أستاذ',
    teacherField: 'الأستاذ',
    permanentsGroup: 'دائمون',
    vacatairesGroup: 'متعاقدون',
    targetField: 'المجموعة / المدرج',
    reasonPlaceholder: 'السبب (اختياري)',
    reasonPrompt: 'سبب التعديل بعد الاعتماد:',
    assignBtn: 'تعيين',
    cancelBtn: 'إلغاء',
    removeTitle: 'حذف',
    needsSavedMsg: 'تم الحفظ',
    notifiedUnit: 'إشعار',
    remindedMsg: 'تم التذكير',
    campaignClosedMsg: 'تم إغلاق الحملة',
    autoProposedMsg: 'تم توليد التوزيع التلقائي',
    validatedMsg: 'تم الاعتماد',
    assignedMsg: 'تم التعيين',
    removedMsg: 'تم الحذف',
    permanentTag: 'دائم',
    vacataireTag: 'متعاقد',
    emptyList: 'لا توجد بيانات',
    noCampaign: 'لا توجد حملة حالية',
    noCampaignTeacherDesc: 'لا توجد حملة رغبات مفتوحة حالياً. ستتمكن من إرسال رغباتك فور إطلاق حملة جديدة من طرف القسم.',
    createCampaignBtn: 'إنشاء حملة',
    editCampaignBtn: 'تعديل الفترة',
    campaignModalTitle: 'حملة الرغبات البيداغوجية',
    campaignTitleLabel: 'عنوان الحملة',
    semesterLabel: 'السداسي',
    startDateLabel: 'تاريخ البداية',
    endDateLabel: 'تاريخ النهاية',
    quickDurationLabel: 'مدة سريعة',
    daysUnit: 'يوم',
    launchCampaignBtn: 'حفظ وإطلاق الحملة',
    campaignCreatedMsg: 'تم إطلاق الحملة وإشعار الأساتذة',
    invalidDatesErr: 'تاريخ النهاية يجب أن يكون بعد تاريخ البداية',
    pastCampaignsTitle: 'الحملات المحفوظة (الأرشيف)',
    currentCampaignBadge: 'الحالية',
    backToCurrentBtn: 'العودة للحملة الحالية',
    viewingArchivedMsg: 'عرض حملة مؤرشفة:',
    deleteCampaignBtn: 'حذف الحملة',
    campaignDeletedMsg: 'تم حذف الحملة نهائياً',
    confirmDeleteCampaign: 'هل أنت متأكد من حذف هذه الحملة وجميع رغباتها نهائياً؟',
  },
  fr: {
    title: 'Vœux & Charges',
    pdfBtn: 'PDF',
    loadError: 'Erreur de chargement',
    opError: 'Opération échouée',
    wishSavedMsg: 'Vœux envoyés',
    wishSubmittedBtn: 'Vœux envoyés',
    wishSubmittedLockedMsg: 'Vos vœux ont été enregistrés et envoyés — modification et nouvel envoi verrouillés.',
    minChoicesErr: 'Au moins 3 vœux requis',
    statusOpen: 'Ouverte',
    statusClosed: 'Clôturée',
    statusValidated: 'Validée',
    vacataireBadge: 'Vacataire',
    vacataireNote: 'Affectation gérée par le chef de département',
    closedBadge: 'Campagne clôturée',
    addChoiceBtn: 'Ajouter',
    remarksPlaceholder: 'Remarque...',
    submitChoicesBtn: 'Envoyer mes vœux',
    myWorkload: 'Ma charge',
    tabCoverage: 'Couverture',
    tabWorkloads: 'Charges',
    tabNeeds: 'Besoins',
    filterAll: 'Tout',
    filterMissing: 'Manque',
    filterExcess: 'Excès',
    wishesToggle: 'Vœux des enseignants',
    modulesWishTitle: 'Vœux par module',
    teacherUnit: 'enseignant(s)',
    endCampaignBtn: 'Clôturer la campagne',
    saveNeedsBtn: 'Enregistrer',
    remindBtn: 'Relancer',
    closeCampaignBtn: 'Clôturer',
    coveredLabel: 'Couvert',
    missingLabel: 'Manque',
    excessLabel: 'Excès',
    conformeLabel: 'Conforme',
    sousChargeLabel: 'Sous-charge',
    surchargeLabel: 'Surcharge',
    pendingTeachers: 'En attente',
    assignTitle: 'Affecter un enseignant',
    teacherField: 'Enseignant',
    permanentsGroup: 'Permanents',
    vacatairesGroup: 'Vacataires',
    targetField: 'Groupe / Amphi',
    reasonPlaceholder: 'Motif (optionnel)',
    reasonPrompt: 'Motif après validation :',
    assignBtn: 'Affecter',
    cancelBtn: 'Annuler',
    removeTitle: 'Retirer',
    needsSavedMsg: 'Besoins enregistrés',
    notifiedUnit: 'notifiés',
    remindedMsg: 'Relance envoyée',
    campaignClosedMsg: 'Campagne clôturée',
    autoProposedMsg: 'Proposition générée',
    validatedMsg: 'Répartition validée',
    assignedMsg: 'Affectation ajoutée',
    removedMsg: 'Affectation retirée',
    permanentTag: 'Permanent',
    vacataireTag: 'Vacataire',
    emptyList: 'Aucune donnée',
    noCampaign: 'Aucune campagne active',
    noCampaignTeacherDesc: 'Aucune campagne de vœux n’est ouverte actuellement. Vous pourrez soumettre vos vœux dès qu’une campagne sera lancée par le département.',
    createCampaignBtn: 'Créer campagne',
    editCampaignBtn: 'Modifier période',
    campaignModalTitle: 'Campagne de vœux',
    campaignTitleLabel: 'Titre de la campagne',
    semesterLabel: 'Semestre',
    startDateLabel: 'Date de début',
    endDateLabel: 'Date de clôture',
    quickDurationLabel: 'Durée rapide',
    daysUnit: 'j',
    launchCampaignBtn: 'Enregistrer & lancer',
    campaignCreatedMsg: 'Campagne lancée et enseignants notifiés',
    invalidDatesErr: 'La date de clôture doit être postérieure au début',
    pastCampaignsTitle: 'Historique des campagnes',
    currentCampaignBadge: 'Actuelle',
    backToCurrentBtn: 'Revenir à la campagne actuelle',
    viewingArchivedMsg: 'Consultation d’une campagne archivée :',
    deleteCampaignBtn: 'Supprimer',
    campaignDeletedMsg: 'Campagne supprimée définitivement',
    confirmDeleteCampaign: 'Voulez-vous vraiment supprimer cette campagne et tous ses vœux ?',
  },
  en: {
    title: 'Teaching Wishes',
    pdfBtn: 'PDF',
    loadError: 'Load failed',
    opError: 'Action failed',
    wishSavedMsg: 'Wishes submitted',
    wishSubmittedBtn: 'Wishes submitted',
    wishSubmittedLockedMsg: 'Your wishes have been saved and submitted — editing and resubmission are locked.',
    minChoicesErr: 'Select at least 3 choices',
    statusOpen: 'Open',
    statusClosed: 'Closed',
    statusValidated: 'Validated',
    vacataireBadge: 'Adjunct',
    vacataireNote: 'Assigned by the department head',
    closedBadge: 'Submission closed',
    addChoiceBtn: 'Add choice',
    remarksPlaceholder: 'Note...',
    submitChoicesBtn: 'Submit wishes',
    myWorkload: 'My Workload',
    tabCoverage: 'Coverage',
    tabWorkloads: 'Workloads',
    tabNeeds: 'Needs',
    filterAll: 'All',
    filterMissing: 'Missing',
    filterExcess: 'Excess',
    wishesToggle: 'Teacher Wishes',
    modulesWishTitle: 'Wishes by Module',
    teacherUnit: 'teacher(s)',
    endCampaignBtn: 'End Campaign',
    saveNeedsBtn: 'Save & notify',
    remindBtn: 'Remind',
    closeCampaignBtn: 'Close',
    coveredLabel: 'Covered',
    missingLabel: 'Missing',
    excessLabel: 'Excess',
    conformeLabel: 'On target',
    sousChargeLabel: 'Underload',
    surchargeLabel: 'Overload',
    pendingTeachers: 'Pending',
    assignTitle: 'Assign Teacher',
    teacherField: 'Teacher',
    permanentsGroup: 'Permanent',
    vacatairesGroup: 'Adjunct',
    targetField: 'Group / Hall',
    reasonPlaceholder: 'Reason (optional)',
    reasonPrompt: 'Reason for post-validation edit:',
    assignBtn: 'Assign',
    cancelBtn: 'Cancel',
    removeTitle: 'Remove',
    needsSavedMsg: 'Needs saved',
    notifiedUnit: 'notified',
    remindedMsg: 'Reminder sent',
    campaignClosedMsg: 'Campaign closed',
    autoProposedMsg: 'Auto-proposal ready',
    validatedMsg: 'Allocations validated',
    assignedMsg: 'Teacher assigned',
    removedMsg: 'Assignment removed',
    permanentTag: 'Permanent',
    vacataireTag: 'Adjunct',
    emptyList: 'No data',
    noCampaign: 'No active campaign',
    noCampaignTeacherDesc: 'There is no active wishes campaign right now. You will be able to submit your wishes once the department launches a campaign.',
    createCampaignBtn: 'New Campaign',
    editCampaignBtn: 'Edit Period',
    campaignModalTitle: 'Wishes Campaign',
    campaignTitleLabel: 'Campaign Title',
    semesterLabel: 'Semester',
    startDateLabel: 'Start Date',
    endDateLabel: 'End Date',
    quickDurationLabel: 'Quick Duration',
    daysUnit: 'd',
    launchCampaignBtn: 'Save & Launch Campaign',
    campaignCreatedMsg: 'Campaign launched & teachers notified',
    invalidDatesErr: 'End date must be after start date',
    pastCampaignsTitle: 'Saved Campaigns (Archive)',
    currentCampaignBadge: 'Current',
    backToCurrentBtn: 'Back to current campaign',
    viewingArchivedMsg: 'Viewing archived campaign:',
    deleteCampaignBtn: 'Delete',
    campaignDeletedMsg: 'Campaign permanently deleted',
    confirmDeleteCampaign: 'Are you sure you want to permanently delete this campaign and all its wishes?',
  },
};

/* ─── Types ──────────────────────────────────────────────────────────────── */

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

interface CoverageTarget {
  affectation_id: string;
  cible_label: string;
  enseignant_id: string;
  enseignant_nom: string;
  statut_enseignant: 'PERMANENT' | 'VACATAIRE';
  origine: string;
  statut: string;
  rang_voeu: number | null;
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
  assigned_targets: CoverageTarget[];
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

interface SubmittedWishItem {
  id: string;
  enseignant_id: string;
  enseignant_nom: string;
  enseignant_grade: string;
  modules_codes: string[];
  choix: Array<{
    rang: number;
    module_code: string;
    type: string;
    types?: string[];
    creneaux_preferes: string[];
    creneaux_indisponibles: string[];
  }>;
  remarque: string;
}

interface CampaignSummaryItem {
  id: string;
  titre: string;
  semestre: string;
  annee_universitaire?: string;
  statut: 'OUVERTE' | 'CLOTUREE' | 'VALIDEE';
  date_ouverture: string;
  date_cloture: string;
  submittedCount: number;
  totalTeachers: number;
}

interface WishesPayload {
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
  campaigns?: CampaignSummaryItem[];
  currentTeacherStatut: 'PERMANENT' | 'VACATAIRE';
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
  wishes: SubmittedWishItem[];
  coverage: CoverageRow[];
  workloads: WorkloadRow[];
  permanents: Array<{ id: string; nom_complet: string; grade: string }>;
  vacataires: Array<{ id: string; nom_complet: string; specialite: string }>;
}

type SessionType = 'CM' | 'TD' | 'TP';

interface ChoiceDraft {
  uid: string;
  module_id: string;
  specialite: string;
  niveau: string;
  types: SessionType[];
}

type GovTab = 'coverage' | 'workloads' | 'needs';
type CoverageFilter = 'all' | 'missing' | 'excess';

const LEVEL_OPTIONS = ['L1', 'L2', 'L3', 'M1', 'M2'] as const;
const SESSION_TYPES = ['CM', 'TD', 'TP'] as const;
const APPLE_SPRING = { type: 'spring' as const, stiffness: 380, damping: 32 };

/* ─── Draggable Priority Card (Teacher A2) ───────────────────────────────── */

function WishChoiceCard({
  choice,
  index,
  total,
  modules,
  disabled,
  onMove,
  onUpdate,
  onRemove,
}: {
  choice: ChoiceDraft;
  index: number;
  total: number;
  modules: ModuleItem[];
  disabled: boolean;
  onMove: (from: number, to: number) => void;
  onUpdate: (uid: string, patch: Partial<ChoiceDraft>) => void;
  onRemove: (uid: string) => void;
}) {
  const dragControls = useDragControls();

  return (
    <Reorder.Item
      value={choice}
      dragListener={false}
      dragControls={dragControls}
      transition={APPLE_SPRING}
      whileDrag={{ scale: 1.02, boxShadow: '0 14px 32px rgba(0,0,0,0.10)' }}
      className="rounded-2xl bg-white border border-black/[0.06] p-3.5 shadow-[0_1px_4px_rgba(0,0,0,0.03)] select-none"
    >
      <div className="flex flex-wrap items-center gap-2.5">
        {/* Drag Handle + Rank Pill */}
        <div
          onPointerDown={(e) => {
            if (!disabled) dragControls.start(e);
          }}
          className={`flex items-center gap-1.5 rounded-full bg-[#F5F5F7] px-2.5 py-1.5 ${
            disabled ? 'opacity-50' : 'cursor-grab active:cursor-grabbing touch-none hover:bg-[#EAEAEF]'
          }`}
        >
          <SolidGripIcon className="w-3.5 h-3.5 text-[#86868B]" />
          <span className="text-xs font-extrabold tabular-nums text-[#1D1D1F]">#{index + 1}</span>
        </div>

        {/* Module Selector Pill */}
        <select
          aria-label={`Module #${index + 1}`}
          disabled={disabled}
          value={choice.module_id}
          onChange={(e) => {
            const mod = modules.find((m) => m.id === e.target.value);
            onUpdate(choice.uid, {
              module_id: e.target.value,
              specialite: mod?.specialite ?? choice.specialite,
              niveau: mod?.niveau ?? choice.niveau,
            });
          }}
          className="flex-1 min-w-[160px] h-9 rounded-xl bg-[#F5F5F7] px-3 text-[13px] font-semibold text-[#1D1D1F] outline-none focus:ring-2 focus:ring-[#00752E]/25 disabled:opacity-60"
        >
          {modules.map((m) => (
            <option key={m.id} value={m.id}>
              {m.code} · {m.intitule ?? m.nom ?? ''}
            </option>
          ))}
        </select>

        {/* Multi-Select Type Pills (CM | TD | TP) */}
        <div className="inline-flex items-center gap-0.5 rounded-xl bg-[#F5F5F7] p-0.5">
          {SESSION_TYPES.map((tp) => {
            const active = choice.types.includes(tp);
            const toggleType = () => {
              if (active) {
                if (choice.types.length <= 1) return;
                onUpdate(choice.uid, {
                  types: choice.types.filter((item) => item !== tp),
                });
              } else {
                const next = SESSION_TYPES.filter(
                  (item) => item === tp || choice.types.includes(item),
                );
                onUpdate(choice.uid, { types: next });
              }
            };
            return (
              <button
                key={tp}
                type="button"
                aria-pressed={active}
                disabled={disabled}
                onClick={toggleType}
                className={`relative px-2.5 py-1 text-[11px] font-bold rounded-[10px] transition ${
                  active
                    ? 'bg-white text-[#00752E] shadow-[0_1px_3px_rgba(0,0,0,0.08)] ring-1 ring-[#00752E]/20'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                <span className="relative z-10">{tp}</span>
              </button>
            );
          })}
        </div>

        {/* Compact Level Pill */}
        <select
          aria-label={`Level #${index + 1}`}
          disabled={disabled}
          value={choice.niveau}
          onChange={(e) => onUpdate(choice.uid, { niveau: e.target.value })}
          className="h-9 rounded-xl bg-[#F5F5F7] px-2.5 text-xs font-bold text-[#1D1D1F] outline-none focus:ring-2 focus:ring-[#00752E]/25 disabled:opacity-60"
        >
          {LEVEL_OPTIONS.map((lv) => (
            <option key={lv} value={lv}>
              {lv}
            </option>
          ))}
        </select>

        {/* Up / Down + Delete Pills */}
        {!disabled && (
          <div className="flex items-center gap-1 ms-auto">
            <button
              type="button"
              disabled={index === 0}
              onClick={() => onMove(index, index - 1)}
              className="w-8 h-8 rounded-full bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#EAEAEF] flex items-center justify-center disabled:opacity-30 transition"
            >
              <SolidChevronUpIcon />
            </button>
            <button
              type="button"
              disabled={index === total - 1}
              onClick={() => onMove(index, index + 1)}
              className="w-8 h-8 rounded-full bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#EAEAEF] flex items-center justify-center disabled:opacity-30 transition"
            >
              <SolidChevronDownIcon />
            </button>
            {total > 3 && (
              <button
                type="button"
                onClick={() => onRemove(choice.uid)}
                className="w-8 h-8 rounded-full bg-[#F5F5F7] text-[#86868B] hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition"
              >
                <SolidTrashIcon className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>
    </Reorder.Item>
  );
}

/* ─── Main Component ─────────────────────────────────────────────────────── */

export function M0WishesPanel({
  userRole,
  delegatedPermissions = [],
  onDataChanged,
}: Props) {
  const { lang } = useLanguage();
  const t = M0_LABELS[lang];
  const isRtl = lang === 'ar';

  const isTeacher = userRole === 'A2_ENSEIGNANT';
  const isN1 = userRole === 'N1_CHEF_DEPT';
  const isGovernance =
    isN1 ||
    userRole === 'N2_DOYEN' ||
    userRole === 'N3_RECTORAT' ||
    (userRole === 'R2_ADJOINT' && delegatedPermissions.includes('APPROVE_MODULE_REQUESTS'));

  const [data, setData] = useState<WishesPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Teacher draft state
  const [choices, setChoices] = useState<ChoiceDraft[]>([]);
  const [remarque, setRemarque] = useState('');
  const choicesDirtyRef = useRef(false);

  // Governance view state
  const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(null);
  const [expandedCampaignId, setExpandedCampaignId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<GovTab>('coverage');
  const [coverageFilter, setCoverageFilter] = useState<CoverageFilter>('all');
  const [showWishes, setShowWishes] = useState(false);
  const [showPendingList, setShowPendingList] = useState(false);
  const [expandedTeacherId, setExpandedTeacherId] = useState<string | null>(null);

  // Needs stepper draft (N1)
  const [besoinsDraft, setBesoinsDraft] = useState<BesoinRow[]>([]);

  // Assign modal sheet (N1)
  const [assignModal, setAssignModal] = useState<{
    module_id: string;
    module_code: string;
    type: 'CM' | 'TD' | 'TP';
    cible_label: string;
    enseignant_id: string;
    motif: string;
  } | null>(null);

  // Campaign creation / period modal (N1)
  const [campaignModal, setCampaignModal] = useState<{
    create_new: boolean;
    titre: string;
    semestre: string;
    start_date: string;
    end_date: string;
  } | null>(null);

  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  const syncFromPayload = useCallback((res: WishesPayload, preserveDirtyChoices: boolean) => {
    setData(res);
    setBesoinsDraft(res.campaign?.besoins ?? []);

    if (res.modules.length === 0) return;

    const existingWish = res.wishes[0];
    if (!preserveDirtyChoices || !choicesDirtyRef.current) {
      if (existingWish && existingWish.choix.length >= 3) {
        const mapped = existingWish.choix.slice(0, 4).map((c, idx) => {
          const matchedMod =
            res.modules.find((m) => m.code === c.module_code) ?? res.modules[idx % res.modules.length];
          const normalizedType: SessionType =
            c.type === 'CM' || c.type === 'TD' || c.type === 'TP' ? c.type : 'TD';
          const rawTypes = Array.isArray(c.types)
            ? c.types.filter((tp): tp is SessionType => tp === 'CM' || tp === 'TD' || tp === 'TP')
            : [];
          const normalizedTypes: SessionType[] =
            rawTypes.length > 0 ? Array.from(new Set(rawTypes)) : [normalizedType];
          return {
            uid: `wish-init-${idx}-${matchedMod.id}`,
            module_id: matchedMod.id,
            specialite: matchedMod.specialite ?? 'Informatique',
            niveau: matchedMod.niveau ?? 'L3',
            types: normalizedTypes,
          };
        });
        setChoices(mapped);
        setRemarque(existingWish.remarque ?? '');
      } else {
        setChoices((prev) => {
          if (prev.length >= 3) return prev;
          const defaults: SessionType[] = ['CM', 'TD', 'TP'];
          return [0, 1, 2].map((i) => {
            const mod = res.modules[i % res.modules.length];
            return {
              uid: `wish-def-${i}-${mod.id}`,
              module_id: mod.id,
              specialite: mod.specialite ?? 'Informatique',
              niveau: mod.niveau ?? 'L3',
              types: [defaults[i]],
            };
          });
        });
      }
    }
  }, []);

  const fetchData = useCallback(
    async (preserveDirtyChoices = false, campaignIdOverride?: string | null) => {
      try {
        const targetId =
          campaignIdOverride !== undefined ? campaignIdOverride : selectedCampaignId;
        const qs = targetId ? `?campagne_id=${encodeURIComponent(targetId)}` : '';
        const res = await apiRequest<WishesPayload>(`/wishes${qs}`, { skipCache: true });
        syncFromPayload(res, preserveDirtyChoices);
      } catch (err) {
        const msg = err instanceof ApiError ? err.message : t.loadError;
        setBanner({ kind: 'err', text: msg });
      } finally {
        setLoading(false);
      }
    },
    [selectedCampaignId, syncFromPayload, t.loadError],
  );

  useEffect(() => {
    let active = true;
    const qs = selectedCampaignId
      ? `?campagne_id=${encodeURIComponent(selectedCampaignId)}`
      : '';
    apiRequest<WishesPayload>(`/wishes${qs}`, { skipCache: true })
      .then((res) => {
        if (!active) return;
        syncFromPayload(res, false);
      })
      .catch((err) => {
        if (!active) return;
        const msg = err instanceof ApiError ? err.message : t.loadError;
        setBanner({ kind: 'err', text: msg });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedCampaignId, syncFromPayload, t.loadError]);

  const runAction = async (key: string, fn: () => Promise<string>) => {
    setBusyKey(key);
    setBanner(null);
    try {
      const msg = await fn();
      setBanner({ kind: 'ok', text: msg });
      await fetchData(true);
      onDataChanged?.();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : t.opError;
      setBanner({ kind: 'err', text: msg });
    } finally {
      setBusyKey(null);
    }
  };

  /* ─── Teacher Choice Handlers ─────────────────────────────────────────── */

  const handleReorderChoices = (next: ChoiceDraft[]) => {
    choicesDirtyRef.current = true;
    setChoices(next);
  };

  const moveChoice = (from: number, to: number) => {
    if (to < 0 || to >= choices.length || from === to) return;
    choicesDirtyRef.current = true;
    const next = [...choices];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    setChoices(next);
  };

  const updateChoice = (uid: string, patch: Partial<ChoiceDraft>) => {
    choicesDirtyRef.current = true;
    setChoices((prev) => prev.map((c) => (c.uid === uid ? { ...c, ...patch } : c)));
  };

  const removeChoice = (uid: string) => {
    if (choices.length <= 3) return;
    choicesDirtyRef.current = true;
    setChoices((prev) => prev.filter((c) => c.uid !== uid));
  };

  const addChoice = () => {
    if (choices.length >= 4 || !data?.modules.length) return;
    choicesDirtyRef.current = true;
    const mod = data.modules[choices.length % data.modules.length];
    setChoices((prev) => [
      ...prev,
      {
        uid: `wish-add-${Date.now()}`,
        module_id: mod.id,
        specialite: mod.specialite ?? 'Informatique',
        niveau: mod.niveau ?? 'L3',
        types: ['TD'],
      },
    ]);
  };

  const handleSubmitWishes = async () => {
    if (hasSubmitted) return;
    if (choices.length < 3 || choices.length > 4) {
      setBanner({ kind: 'err', text: t.minChoicesErr });
      return;
    }
    await runAction('submit-wishes', async () => {
      await apiRequest('/wishes', {
        method: 'POST',
        body: JSON.stringify({
          campagne_id: data?.campaign?.id,
          choix: choices.map((c) => ({
            module_id: c.module_id,
            specialite: c.specialite,
            niveau: c.niveau,
            type: c.types[0] ?? 'TD',
            types: c.types,
            creneaux_preferes: [],
            creneaux_indisponibles: [],
            remarque,
          })),
          remarque,
        }),
      });
      choicesDirtyRef.current = false;
      return t.wishSavedMsg;
    });
  };

  /* ─── Needs Stepper Helper (N1) ────────────────────────────────────────── */

  const stepNeed = (moduleId: string, field: 'cm_sections' | 'td_groupes' | 'tp_groupes', delta: number) => {
    setBesoinsDraft((prev) => {
      const exists = prev.some((b) => b.module_id === moduleId);
      const list = exists
        ? prev
        : [...prev, { module_id: moduleId, cm_sections: 1, td_groupes: 2, tp_groupes: 2 }];
      return list.map((b) =>
        b.module_id === moduleId ? { ...b, [field]: Math.max(0, Math.min(20, b[field] + delta)) } : b,
      );
    });
  };

  /* ─── Governance Tabs & Swipe Gesture ─────────────────────────────────── */

  const availableTabs: GovTab[] = useMemo(
    () => (isN1 ? ['coverage', 'workloads', 'needs'] : ['coverage', 'workloads']),
    [isN1],
  );

  const handleSwipeStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.buttons !== 1) return;
    swipeStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleSwipeEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!swipeStartRef.current) return;
    const dx = e.clientX - swipeStartRef.current.x;
    const dy = e.clientY - swipeStartRef.current.y;
    swipeStartRef.current = null;
    if (Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    const idx = availableTabs.indexOf(activeTab);
    if (idx === -1) return;
    const forward = isRtl ? dx > 0 : dx < 0;
    const nextIdx = forward ? idx + 1 : idx - 1;
    if (nextIdx >= 0 && nextIdx < availableTabs.length) {
      setActiveTab(availableTabs[nextIdx]);
    }
  };

  /* ─── Derived Values ───────────────────────────────────────────────────── */

  const campaign = data?.campaign ?? null;
  const stats = data?.stats ?? null;
  const modules = data?.modules ?? [];
  const allPermanents = data?.permanents ?? [];
  const allVacataires = data?.vacataires ?? [];

  const openCampaignModal = useCallback(
    (createNew: boolean) => {
      const today = new Date();
      const defaultEnd = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);
      const toDateInput = (isoOrDate: string | Date) => {
        const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
        return Number.isNaN(d.getTime()) ? today.toISOString().slice(0, 10) : d.toISOString().slice(0, 10);
      };
      setCampaignModal({
        create_new: createNew,
        titre:
          !createNew && campaign?.titre
            ? campaign.titre
            : lang === 'ar'
              ? 'حملة الرغبات البيداغوجية'
              : 'Campagne de vœux pédagogiques',
        semestre: campaign?.semestre ?? 'S5',
        start_date: !createNew && campaign?.date_ouverture ? toDateInput(campaign.date_ouverture) : toDateInput(today),
        end_date: !createNew && campaign?.date_cloture ? toDateInput(campaign.date_cloture) : toDateInput(defaultEnd),
      });
    },
    [campaign, lang]
  );

  const hasSubmitted = Boolean(isTeacher && data?.wishes && data.wishes.length > 0);
  const isTeacherLocked = !campaign?.ouverte || hasSubmitted;

  const moduleWishSummary = useMemo(() => {
    const wishes = data?.wishes ?? [];
    return modules.map((mod) => {
      const teacherSet = new Set<string>();
      for (const w of wishes) {
        if (w.choix.some((c) => c.module_code === mod.code)) {
          teacherSet.add(w.enseignant_id);
        }
      }
      return {
        id: mod.id,
        code: mod.code,
        name: mod.intitule ?? mod.nom ?? mod.code,
        teacherCount: teacherSet.size,
      };
    });
  }, [modules, data?.wishes]);

  const filteredCoverage = useMemo(() => {
    const rows = data?.coverage ?? [];
    if (coverageFilter === 'missing') return rows.filter((r) => r.missing > 0);
    if (coverageFilter === 'excess') return rows.filter((r) => r.excess > 0);
    return rows;
  }, [data?.coverage, coverageFilter]);

  const statusMeta = useMemo(() => {
    if (!campaign) return { label: t.noCampaign, dot: 'bg-[#86868B]', bg: 'bg-[#F5F5F7] text-[#6E6E73]' };
    if (campaign.statut === 'VALIDEE') {
      return { label: t.statusValidated, dot: 'bg-[#00752E]', bg: 'bg-[#00752E]/10 text-[#00752E]' };
    }
    if (campaign.statut === 'CLOTUREE') {
      return { label: t.statusClosed, dot: 'bg-amber-500', bg: 'bg-amber-50 text-amber-800' };
    }
    return { label: t.statusOpen, dot: 'bg-[#00752E]', bg: 'bg-emerald-50 text-[#00752E]' };
  }, [campaign, t]);

  /* ─── Loading State ────────────────────────────────────────────────────── */

  if (loading) {
    return (
      <div className="space-y-3 animate-pulse">
        <div className="h-14 rounded-2xl bg-[#F5F5F7]" />
        <div className="h-28 rounded-2xl bg-[#F5F5F7]" />
        <div className="h-28 rounded-2xl bg-[#F5F5F7]" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* ─── Minimal Apple Header Bar ────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-white border border-black/[0.06] px-4 py-3 shadow-[0_1px_4px_rgba(0,0,0,0.03)]">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[#00752E]/10 text-[#00752E] flex items-center justify-center shrink-0">
            <SolidClipboardIcon className="w-5 h-5" />
          </div>
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <h2 className="text-[17px] font-bold tracking-tight text-[#1D1D1F]">{t.title}</h2>
            {campaign?.titre && (
              <span className="rounded-full bg-[#00752E]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#00752E] truncate max-w-[260px]">
                {campaign.titre}
              </span>
            )}
            {campaign?.semestre && (
              <span className="rounded-full bg-[#F5F5F7] px-2.5 py-0.5 text-[11px] font-bold text-[#6E6E73] font-mono">
                {campaign.semestre}
              </span>
            )}
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${statusMeta.bg}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dot}`} />
              {statusMeta.label}
            </span>
            {campaign?.date_ouverture && campaign?.date_cloture && (
              <span className="hidden sm:inline-flex items-center rounded-full bg-[#F5F5F7] px-2.5 py-0.5 text-[11px] font-semibold text-[#6E6E73] font-mono tabular-nums">
                {campaign.date_ouverture.slice(0, 10)} → {campaign.date_cloture.slice(0, 10)}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isN1 && (
            <button
              type="button"
              onClick={() => openCampaignModal(true)}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[#00752E] hover:bg-[#006125] text-white text-xs font-bold transition active:scale-[0.98]"
            >
              <SolidPlusIcon className="w-3.5 h-3.5" />
              <span>{t.createCampaignBtn}</span>
            </button>
          )}
          {isN1 && campaign && (
            <button
              type="button"
              onClick={() => openCampaignModal(false)}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[#F5F5F7] hover:bg-[#EAEAEF] text-[#1D1D1F] text-xs font-bold transition active:scale-[0.98]"
            >
              <span>{t.editCampaignBtn}</span>
            </button>
          )}
          {isGovernance && stats && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F5F7] px-3 py-1.5 text-xs font-bold text-[#1D1D1F] tabular-nums">
              <SolidTeacherCapIcon className="w-3.5 h-3.5 text-[#00752E]" />
              {stats.submittedCount}/{stats.totalTeachers}
            </span>
          )}
        </div>
      </div>

      {/* ─── Feedback Pill ───────────────────────────────────────────────── */}
      <AnimatePresence>
        {banner && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={APPLE_SPRING}
            onClick={() => setBanner(null)}
            className={`cursor-pointer rounded-2xl px-4 py-2.5 text-xs font-semibold flex items-center justify-between border ${
              banner.kind === 'ok'
                ? 'bg-emerald-50/90 border-emerald-200/80 text-[#00752E]'
                : 'bg-rose-50/90 border-rose-200/80 text-rose-700'
            }`}
          >
            <div className="flex items-center gap-2">
              {banner.kind === 'ok' ? (
                <SolidCheckCircleIcon className="w-4 h-4 shrink-0" />
              ) : (
                <SolidXCircleIcon className="w-4 h-4 shrink-0" />
              )}
              <span>{banner.text}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ─── TEACHER VIEW (A2_ENSEIGNANT) ────────────────────────────────── */}
      {isTeacher && (
        <div className="space-y-4">
          {data?.currentTeacherStatut === 'VACATAIRE' ? (
            <div className="rounded-3xl bg-amber-50/80 border border-amber-200/70 p-5 flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/15 text-amber-700 flex items-center justify-center shrink-0">
                <SolidTeacherCapIcon className="w-5 h-5" />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-amber-500/15 text-amber-800 px-2.5 py-0.5 text-[11px] font-bold">
                  {t.vacataireBadge}
                </span>
                <p className="text-sm font-semibold text-amber-950">{t.vacataireNote}</p>
              </div>
            </div>
          ) : !campaign?.ouverte ? (
            <div className="rounded-3xl bg-white border border-black/[0.06] p-6 shadow-[0_1px_4px_rgba(0,0,0,0.03)] flex items-center gap-4">
              <div className="w-11 h-11 rounded-2xl bg-amber-500/10 text-amber-700 flex items-center justify-center shrink-0">
                <SolidLockIcon className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-[#1D1D1F]">{t.noCampaign}</h3>
                <p className="text-xs text-[#6E6E73] leading-relaxed">{t.noCampaignTeacherDesc}</p>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {hasSubmitted && (
                <div className="flex items-center gap-2.5 rounded-2xl border border-[#00752E]/20 bg-[#EAF6EE] px-4 py-2.5 text-xs font-semibold text-[#005C24]">
                  <SolidLockIcon className="w-4 h-4 shrink-0" />
                  <span>{t.wishSubmittedLockedMsg}</span>
                </div>
              )}

              <Reorder.Group
                axis="y"
                values={choices}
                onReorder={(next) => {
                  if (!isTeacherLocked) handleReorderChoices(next);
                }}
                className="space-y-2.5"
              >
                {choices.map((choice, idx) => (
                  <WishChoiceCard
                    key={choice.uid}
                    choice={choice}
                    index={idx}
                    total={choices.length}
                    modules={modules}
                    disabled={isTeacherLocked}
                    onMove={moveChoice}
                    onUpdate={updateChoice}
                    onRemove={removeChoice}
                  />
                ))}
              </Reorder.Group>

              {/* Bottom Pill Dock */}
              <div className="flex flex-wrap items-center gap-2.5 rounded-3xl bg-white border border-black/[0.06] p-3 shadow-[0_1px_4px_rgba(0,0,0,0.03)]">
                {choices.length < 4 && !hasSubmitted && (
                  <button
                    type="button"
                    disabled={isTeacherLocked}
                    onClick={addChoice}
                    className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full bg-[#F5F5F7] hover:bg-[#EAEAEF] text-xs font-bold text-[#1D1D1F] disabled:opacity-40 transition active:scale-[0.98]"
                  >
                    <SolidPlusIcon className="w-3.5 h-3.5" />
                    <span>{t.addChoiceBtn}</span>
                  </button>
                )}

                <input
                  type="text"
                  disabled={isTeacherLocked}
                  value={remarque}
                  onChange={(e) => setRemarque(e.target.value)}
                  placeholder={t.remarksPlaceholder}
                  className="flex-1 min-w-[160px] h-10 rounded-full bg-[#F5F5F7] px-4 text-xs font-medium text-[#1D1D1F] placeholder:text-[#86868B] outline-none focus:ring-2 focus:ring-[#00752E]/25 disabled:opacity-50"
                />

                <button
                  type="button"
                  disabled={isTeacherLocked || busyKey === 'submit-wishes'}
                  onClick={handleSubmitWishes}
                  className="inline-flex items-center gap-2 h-10 px-5 rounded-full bg-[#00752E] hover:bg-[#006125] text-white text-xs font-bold shadow-[0_2px_8px_rgba(0,117,46,0.22)] disabled:opacity-50 disabled:cursor-not-allowed transition active:scale-[0.98]"
                >
                  {hasSubmitted ? (
                    <SolidLockIcon className="w-3.5 h-3.5" />
                  ) : (
                    <SolidSendIcon className="w-3.5 h-3.5 rtl:rotate-180" />
                  )}
                  <span>{hasSubmitted ? t.wishSubmittedBtn : t.submitChoicesBtn}</span>
                  <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px] tabular-nums">
                    {choices.length}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Teacher Compact Workload Pill Card */}
          {data?.workloads[0] && (
            <div className="rounded-3xl bg-white border border-black/[0.06] p-4 shadow-[0_1px_4px_rgba(0,0,0,0.03)]">
              {(() => {
                const w = data.workloads[0];
                const pct = Math.min(
                  100,
                  Math.round((w.volume_hebdo_h / Math.max(1, w.charge_reference_h)) * 100),
                );
                const barColor =
                  w.statut_charge === 'CONFORME'
                    ? 'bg-[#00752E]'
                    : w.statut_charge === 'SOUS_CHARGE'
                      ? 'bg-amber-500'
                      : 'bg-rose-500';
                return (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <SolidTeacherCapIcon className="w-4 h-4 text-[#00752E]" />
                        <span className="text-xs font-bold text-[#1D1D1F]">{t.myWorkload}</span>
                      </div>
                      <div className="flex items-center gap-2 text-xs font-bold tabular-nums">
                        <span className="rounded-full bg-[#F5F5F7] px-2.5 py-0.5 text-[#6E6E73]">
                          CM {w.nb_cm}
                        </span>
                        <span className="rounded-full bg-[#F5F5F7] px-2.5 py-0.5 text-[#6E6E73]">
                          TD {w.nb_td}
                        </span>
                        <span className="rounded-full bg-[#F5F5F7] px-2.5 py-0.5 text-[#6E6E73]">
                          TP {w.nb_tp}
                        </span>
                        <span className="text-[#1D1D1F] font-extrabold font-mono">
                          {w.volume_hebdo_h}h / {w.charge_reference_h}h
                        </span>
                      </div>
                    </div>
                    <div className="h-2 rounded-full bg-[#F5F5F7] overflow-hidden">
                      <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      )}

      {/* ─── GOVERNANCE VIEW (N1, N2, N3) ────────────────────────────────── */}
      {isGovernance && !campaign && (
        <div className="rounded-3xl bg-white border border-black/[0.06] p-8 shadow-[0_1px_4px_rgba(0,0,0,0.03)] flex flex-col items-center text-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#F5F5F7] text-[#6E6E73] flex items-center justify-center">
            <SolidClipboardIcon className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-[#1D1D1F]">{t.noCampaign}</h3>
          {isN1 && (
            <button
              type="button"
              onClick={() => openCampaignModal(true)}
              className="inline-flex items-center gap-1.5 h-10 px-5 rounded-full bg-[#00752E] hover:bg-[#006125] text-white text-xs font-bold shadow-[0_2px_8px_rgba(0,117,46,0.22)] transition active:scale-[0.98]"
            >
              <SolidPlusIcon className="w-3.5 h-3.5" />
              <span>{t.createCampaignBtn}</span>
            </button>
          )}
        </div>
      )}

      {isGovernance && campaign && (
        <div className="space-y-3">
          {(data?.campaigns && data.campaigns.length > 0
            ? data.campaigns
            : [
                {
                  id: campaign.id,
                  titre: campaign.titre,
                  semestre: campaign.semestre,
                  statut: campaign.statut,
                  date_ouverture: campaign.date_ouverture,
                  date_cloture: campaign.date_cloture,
                  submittedCount: stats?.submittedCount ?? 0,
                  totalTeachers: stats?.totalTeachers ?? 0,
                },
              ]
          ).map((c, idx) => {
            const isExpanded = expandedCampaignId === c.id;
            const isLoaded = c.id === campaign.id;
            const cStatusLabel =
              c.statut === 'OUVERTE'
                ? t.statusOpen
                : c.statut === 'VALIDEE'
                  ? t.statusValidated
                  : t.statusClosed;
            const cStatusColor =
              c.statut === 'OUVERTE'
                ? 'bg-emerald-50 text-[#00752E]'
                : c.statut === 'VALIDEE'
                  ? 'bg-sky-50 text-sky-700'
                  : 'bg-[#F5F5F7] text-[#6E6E73]';

            return (
              <div
                key={c.id}
                className={`rounded-3xl border transition shadow-[0_1px_4px_rgba(0,0,0,0.03)] overflow-hidden ${
                  isExpanded
                    ? 'bg-white border-[#00752E]/35 ring-1 ring-[#00752E]/15'
                    : 'bg-white border-black/[0.06] hover:border-black/[0.15]'
                }`}
              >
                {/* Campaign Card Header (Click to expand/collapse details underneath) */}
                <button
                  type="button"
                  onClick={() => {
                    if (isExpanded) {
                      setExpandedCampaignId(null);
                    } else {
                      setExpandedCampaignId(c.id);
                      setSelectedCampaignId(idx === 0 ? null : c.id);
                    }
                  }}
                  className="w-full text-start px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-[#FBFBFD] transition"
                >
                  <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-2xl bg-[#00752E]/10 text-[#00752E] flex items-center justify-center shrink-0">
                      <SolidClipboardIcon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#1D1D1F] truncate">
                          {c.titre}
                        </span>
                        <span className="rounded-md bg-[#F5F5F7] px-2 py-0.5 text-[11px] font-mono font-bold text-[#1D1D1F]">
                          {c.semestre}
                        </span>
                        {idx === 0 && (
                          <span className="rounded-md bg-[#00752E]/10 px-2 py-0.5 text-[10px] font-bold text-[#00752E]">
                            {t.currentCampaignBadge}
                          </span>
                        )}
                        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${cStatusColor}`}>
                          {cStatusLabel}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#6E6E73]">
                        <span className="font-mono tabular-nums">
                          {c.date_ouverture.slice(0, 10)} → {c.date_cloture.slice(0, 10)}
                        </span>
                        <span>•</span>
                        <span className="font-semibold tabular-nums">
                          {c.submittedCount}/{c.totalTeachers} {t.teacherUnit}
                        </span>
                      </div>
                    </div>
                  </div>

                  <span
                    className={`w-8 h-8 rounded-full bg-[#F5F5F7] text-[#6E6E73] flex items-center justify-center shrink-0 transition-transform duration-200 ${
                      isExpanded ? 'rotate-180 bg-[#00752E]/10 text-[#00752E]' : ''
                    }`}
                  >
                    <SolidChevronDownIcon />
                  </span>
                </button>

                {/* Dropdown Details Underneath the Campaign Card */}
                <AnimatePresence initial={false}>
                  {isExpanded && isLoaded && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2 }}
                      className="border-t border-black/[0.06] bg-[#FBFBFD] px-4 py-4 space-y-4 overflow-hidden"
                    >
                      {/* Top Action Bar: Title + End Campaign */}
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="inline-flex items-center gap-2 rounded-full bg-white border border-black/[0.06] px-4 py-1.5 text-xs font-bold text-[#1D1D1F] shadow-[0_1px_4px_rgba(0,0,0,0.03)]">
                          <SolidBookIcon className="w-3.5 h-3.5 text-[#00752E]" />
                          <span>{t.modulesWishTitle}</span>
                          <span className="rounded-full bg-[#F5F5F7] px-2 py-0.5 text-[11px] font-mono text-[#6E6E73]">
                            {moduleWishSummary.length}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              apiDownloadBlob(
                                `/wishes/pdf?campagne_id=${encodeURIComponent(c.id)}`,
                                `charges-${c.semestre ?? 'S5'}.pdf`
                              )
                            }
                            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[#1D1D1F] hover:bg-black text-white text-xs font-bold transition active:scale-[0.98]"
                          >
                            <SolidDownloadIcon className="w-3.5 h-3.5" />
                            <span>{t.pdfBtn}</span>
                          </button>

                          {isN1 && (
                            <button
                              type="button"
                              disabled={busyKey === 'close-campaign' || campaign.statut !== 'OUVERTE'}
                              onClick={() =>
                                runAction('close-campaign', async () => {
                                  await apiRequest('/wishes/campaign/close', { method: 'POST', body: JSON.stringify({}) });
                                  return t.campaignClosedMsg;
                                })
                              }
                              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#DC220B] hover:bg-[#B91C08] text-white text-xs font-bold disabled:opacity-40 disabled:cursor-not-allowed transition active:scale-[0.98]"
                            >
                              <SolidLockIcon className="w-3.5 h-3.5" />
                              <span>{t.endCampaignBtn}</span>
                            </button>
                          )}

                          {isN1 && (
                            <button
                              type="button"
                              disabled={busyKey === `delete-campaign-${c.id}`}
                              onClick={() => {
                                if (!window.confirm(t.confirmDeleteCampaign)) return;
                                void runAction(`delete-campaign-${c.id}`, async () => {
                                  await apiRequest(`/wishes/campaign/${encodeURIComponent(c.id)}`, {
                                    method: 'DELETE',
                                  });
                                  setExpandedCampaignId(null);
                                  setSelectedCampaignId(null);
                                  return t.campaignDeletedMsg;
                                });
                              }}
                              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold disabled:opacity-40 transition active:scale-[0.98]"
                            >
                              <SolidTrashIcon className="w-3.5 h-3.5" />
                              <span>{t.deleteCampaignBtn}</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* 1. Module Wish Counts */}
                      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                        {moduleWishSummary.length === 0 ? (
                          <div className="sm:col-span-2 lg:col-span-3 rounded-3xl bg-white border border-black/[0.06] p-8 text-center text-xs font-semibold text-[#86868B]">
                            {t.emptyList}
                          </div>
                        ) : (
                          moduleWishSummary.map((mod) => (
                            <div
                              key={mod.id}
                              className="rounded-2xl bg-white border border-black/[0.06] px-3.5 py-3 shadow-[0_1px_4px_rgba(0,0,0,0.02)] flex items-center justify-between gap-2.5"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="rounded-lg bg-[#1D1D1F] text-white px-2 py-0.5 text-[11px] font-bold font-mono shrink-0">
                                  {mod.code}
                                </span>
                                <span className="text-xs font-bold text-[#1D1D1F] truncate">
                                  {mod.name}
                                </span>
                              </div>
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums shrink-0 ${
                                  mod.teacherCount > 0
                                    ? 'bg-emerald-50 text-[#00752E]'
                                    : 'bg-[#F5F5F7] text-[#6E6E73]'
                                }`}
                              >
                                {mod.teacherCount} {t.teacherUnit}
                              </span>
                            </div>
                          ))
                        )}
                      </div>

                      {/* 2. Teachers' Submitted Wishes */}
                      <div className="space-y-2.5 pt-1">
                        <div className="inline-flex items-center gap-2 rounded-full bg-white border border-black/[0.06] px-4 py-1.5 text-xs font-bold text-[#1D1D1F] shadow-[0_1px_4px_rgba(0,0,0,0.03)]">
                          <SolidTeacherCapIcon className="w-3.5 h-3.5 text-[#00752E]" />
                          <span>{t.wishesToggle}</span>
                          <span className="rounded-full bg-[#F5F5F7] px-2 py-0.5 text-[11px] font-mono text-[#6E6E73]">
                            {data?.wishes.length ?? 0}
                          </span>
                        </div>

                        <div className="grid gap-2.5 sm:grid-cols-2">
                          {(data?.wishes.length ?? 0) === 0 ? (
                            <div className="sm:col-span-2 rounded-3xl bg-white border border-black/[0.06] p-8 text-center text-xs font-semibold text-[#86868B]">
                              {t.emptyList}
                            </div>
                          ) : (
                            data?.wishes.map((w) => (
                              <div
                                key={w.id}
                                className="rounded-2xl bg-white border border-black/[0.06] p-3.5 shadow-[0_1px_4px_rgba(0,0,0,0.02)] space-y-2.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="w-7 h-7 rounded-full bg-[#00752E]/10 text-[#00752E] flex items-center justify-center shrink-0">
                                      <SolidTeacherCapIcon className="w-3.5 h-3.5" />
                                    </span>
                                    <span className="text-xs font-bold text-[#1D1D1F] truncate">
                                      {w.enseignant_nom}
                                    </span>
                                  </div>
                                  <span className="rounded-full bg-[#F5F5F7] px-2 py-0.5 text-[10px] font-bold text-[#6E6E73]">
                                    {w.enseignant_grade}
                                  </span>
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  {w.choix.map((c) => (
                                    <span
                                      key={`${w.id}-${c.rang}-${c.module_code}`}
                                      className="inline-flex items-center gap-1 rounded-full bg-[#F5F5F7] px-2.5 py-1 text-[11px] font-semibold text-[#1D1D1F]"
                                    >
                                      <span className="font-extrabold text-[#00752E]">#{c.rang}</span>
                                      <span>{c.module_code}</span>
                                      <span className="text-[#86868B]">
                                        {(c.types && c.types.length > 0 ? c.types : [c.type]).join(' · ')}
                                      </span>
                                    </span>
                                  ))}
                                </div>
                                {w.remarque && (
                                  <p className="text-[11px] text-[#6E6E73] truncate">{w.remarque}</p>
                                )}
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      )}

      {/* ─── ASSIGN TEACHER SHEET MODAL (N1) ─────────────────────────────── */}
      <AnimatePresence>
        {assignModal && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/30 backdrop-blur-sm p-3">
            <motion.div
              initial={{ opacity: 0, y: 28, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 28, scale: 0.98 }}
              transition={APPLE_SPRING}
              drag="y"
              dragConstraints={{ top: 0, bottom: 160 }}
              dragElastic={{ top: 0, bottom: 0.35 }}
              onDragEnd={(_, info) => {
                if (info.offset.y > 90) setAssignModal(null);
              }}
              className="w-full max-w-md rounded-3xl bg-white border border-black/[0.06] p-5 shadow-2xl space-y-4"
            >
              {/* Drag Handle */}
              <div className="w-10 h-1 rounded-full bg-[#D2D2D7] mx-auto" />

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-full bg-[#00752E]/10 text-[#00752E] flex items-center justify-center">
                    <SolidTeacherCapIcon className="w-4 h-4" />
                  </span>
                  <h3 className="text-sm font-bold text-[#1D1D1F]">{t.assignTitle}</h3>
                </div>
                <span className="rounded-full bg-[#1D1D1F] text-white px-2.5 py-0.5 text-[11px] font-bold font-mono">
                  {assignModal.module_code} · {assignModal.type}
                </span>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-bold text-[#6E6E73] mb-1">
                    {t.teacherField}
                  </label>
                  <select
                    value={assignModal.enseignant_id}
                    onChange={(e) =>
                      setAssignModal({ ...assignModal, enseignant_id: e.target.value })
                    }
                    className="w-full h-11 rounded-2xl bg-[#F5F5F7] px-3.5 text-xs font-bold text-[#1D1D1F] outline-none focus:ring-2 focus:ring-[#00752E]/25"
                  >
                    <optgroup label={t.permanentsGroup}>
                      {allPermanents.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nom_complet} ({p.grade})
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label={t.vacatairesGroup}>
                      {allVacataires.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.nom_complet} ({v.specialite})
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#6E6E73] mb-1">
                    {t.targetField}
                  </label>
                  <input
                    type="text"
                    value={assignModal.cible_label}
                    onChange={(e) =>
                      setAssignModal({ ...assignModal, cible_label: e.target.value })
                    }
                    className="w-full h-11 rounded-2xl bg-[#F5F5F7] px-3.5 text-xs font-bold text-[#1D1D1F] outline-none focus:ring-2 focus:ring-[#00752E]/25"
                  />
                </div>

                {campaign?.statut === 'VALIDEE' && (
                  <input
                    type="text"
                    value={assignModal.motif}
                    onChange={(e) => setAssignModal({ ...assignModal, motif: e.target.value })}
                    placeholder={t.reasonPlaceholder}
                    className="w-full h-11 rounded-2xl bg-[#F5F5F7] px-3.5 text-xs font-medium text-[#1D1D1F] outline-none focus:ring-2 focus:ring-[#00752E]/25"
                  />
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setAssignModal(null)}
                  className="h-10 px-4 rounded-full bg-[#F5F5F7] hover:bg-[#EAEAEF] text-xs font-bold text-[#1D1D1F] transition"
                >
                  {t.cancelBtn}
                </button>
                <button
                  type="button"
                  disabled={!assignModal.enseignant_id || busyKey === 'assign-manual'}
                  onClick={() =>
                    runAction('assign-manual', async () => {
                      await apiRequest('/wishes/allocations', {
                        method: 'POST',
                        body: JSON.stringify({
                          enseignant_id: assignModal.enseignant_id,
                          module_id: assignModal.module_id,
                          type: assignModal.type,
                          cible_label: assignModal.cible_label,
                          motif: assignModal.motif || undefined,
                        }),
                      });
                      setAssignModal(null);
                      return t.assignedMsg;
                    })
                  }
                  className="h-10 px-5 rounded-full bg-[#00752E] hover:bg-[#006125] text-white text-xs font-bold disabled:opacity-50 transition active:scale-[0.98]"
                >
                  {t.assignBtn}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ─── CAMPAIGN CREATION / PERIOD MODAL (N1) ───────────────────────── */}
      <AnimatePresence>
        {campaignModal && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/30 backdrop-blur-sm p-3">
            <motion.div
              initial={{ opacity: 0, y: 28, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 28, scale: 0.98 }}
              transition={APPLE_SPRING}
              className="w-full max-w-md rounded-3xl bg-white border border-black/[0.06] p-5 shadow-2xl space-y-4"
            >
              <div className="w-10 h-1 rounded-full bg-[#D2D2D7] mx-auto" />

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-full bg-[#00752E]/10 text-[#00752E] flex items-center justify-center">
                    <SolidClipboardIcon className="w-4 h-4" />
                  </span>
                  <h3 className="text-sm font-bold text-[#1D1D1F]">
                    {campaignModal.create_new ? t.createCampaignBtn : t.campaignModalTitle}
                  </h3>
                </div>
                <span className="rounded-full bg-[#F5F5F7] px-2.5 py-0.5 text-[11px] font-bold font-mono text-[#6E6E73]">
                  {campaignModal.semestre}
                </span>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-bold text-[#6E6E73] mb-1">
                    {t.campaignTitleLabel}
                  </label>
                  <input
                    type="text"
                    value={campaignModal.titre}
                    onChange={(e) => setCampaignModal({ ...campaignModal, titre: e.target.value })}
                    className="w-full h-11 rounded-2xl bg-[#F5F5F7] px-3.5 text-xs font-bold text-[#1D1D1F] outline-none focus:ring-2 focus:ring-[#00752E]/25"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#6E6E73] mb-1">
                    {t.semesterLabel}
                  </label>
                  <select
                    value={campaignModal.semestre}
                    onChange={(e) => setCampaignModal({ ...campaignModal, semestre: e.target.value })}
                    className="w-full h-11 rounded-2xl bg-[#F5F5F7] px-3.5 text-xs font-bold text-[#1D1D1F] outline-none focus:ring-2 focus:ring-[#00752E]/25"
                  >
                    {['S1', 'S2', 'S3', 'S4', 'S5', 'S6'].map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-[#6E6E73] mb-1">
                      {t.startDateLabel}
                    </label>
                    <input
                      type="date"
                      value={campaignModal.start_date}
                      onChange={(e) =>
                        setCampaignModal({ ...campaignModal, start_date: e.target.value })
                      }
                      className="w-full h-11 rounded-2xl bg-[#F5F5F7] px-3 text-xs font-bold text-[#1D1D1F] outline-none focus:ring-2 focus:ring-[#00752E]/25"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#6E6E73] mb-1">
                      {t.endDateLabel}
                    </label>
                    <input
                      type="date"
                      value={campaignModal.end_date}
                      onChange={(e) =>
                        setCampaignModal({ ...campaignModal, end_date: e.target.value })
                      }
                      className="w-full h-11 rounded-2xl bg-[#F5F5F7] px-3 text-xs font-bold text-[#1D1D1F] outline-none focus:ring-2 focus:ring-[#00752E]/25"
                    />
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] font-bold text-[#6E6E73] mb-1.5">
                    {t.quickDurationLabel}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {[2, 5, 7, 14, 30].map((days) => {
                      const base = campaignModal.start_date
                        ? new Date(`${campaignModal.start_date}T08:00:00.000Z`)
                        : new Date();
                      const expectedEnd = new Date(base.getTime() + days * 24 * 60 * 60 * 1000)
                        .toISOString()
                        .slice(0, 10);
                      const isSelected = campaignModal.end_date === expectedEnd;
                      return (
                        <button
                          key={days}
                          type="button"
                          onClick={() => {
                            setCampaignModal({
                              ...campaignModal,
                              end_date: expectedEnd,
                            });
                          }}
                          className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                            isSelected
                              ? 'bg-[#00752E] text-white shadow-[0_2px_6px_rgba(0,117,46,0.22)]'
                              : 'bg-[#F5F5F7] hover:bg-[#EAEAEF] text-[#1D1D1F]'
                          }`}
                        >
                          {days} {t.daysUnit}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCampaignModal(null)}
                  className="h-10 px-4 rounded-full bg-[#F5F5F7] hover:bg-[#EAEAEF] text-xs font-bold text-[#1D1D1F] transition"
                >
                  {t.cancelBtn}
                </button>
                <button
                  type="button"
                  disabled={busyKey === 'save-campaign'}
                  onClick={() => {
                    const openIso = new Date(`${campaignModal.start_date}T00:00:00.000Z`).toISOString();
                    const closeIso = new Date(`${campaignModal.end_date}T23:59:59.000Z`).toISOString();
                    if (Date.parse(openIso) >= Date.parse(closeIso)) {
                      setBanner({ kind: 'err', text: t.invalidDatesErr });
                      return;
                    }
                    void runAction('save-campaign', async () => {
                      const res = await apiRequest<{ notifiedCount: number }>('/wishes/campaign', {
                        method: 'POST',
                        body: JSON.stringify({
                          create_new: campaignModal.create_new,
                          titre: campaignModal.titre,
                          semestre: campaignModal.semestre,
                          date_ouverture: openIso,
                          date_cloture: closeIso,
                          statut: 'OUVERTE',
                          besoins: besoinsDraft,
                        }),
                      });
                      setCampaignModal(null);
                      if (campaignModal.create_new) {
                        setSelectedCampaignId(null);
                      }
                      return `${t.campaignCreatedMsg} (${res.notifiedCount} ${t.notifiedUnit})`;
                    });
                  }}
                  className="h-10 px-5 rounded-full bg-[#00752E] hover:bg-[#006125] text-white text-xs font-bold disabled:opacity-50 transition active:scale-[0.98]"
                >
                  {t.launchCampaignBtn}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
