'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  BarChart3,
  BookOpen,
  Building2,
  CalendarCheck2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  FileKey2,
  GraduationCap,
  KeyRound,
  Layers,
  Lock,
  LogOut,
  QrCode,
  ScrollText,
  ShieldCheck,
  X,
} from 'lucide-react';
import { IttarMark } from '@/components/brand/IttarLogo';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { Lang, PortalTabId } from '@/i18n/dictionaries';
import { tabsForRole } from '@/lib/rbac';
import type { AuthSessionUser, CanonicalRole } from '@/lib/auth';

/**
 * Navigation is derived from the RBAC matrix in `lib/rbac.ts`, so the sidebar
 * can never expose a module the role is not allowed to open.
 */
export const ROLE_ALLOWED_TABS: Record<CanonicalRole, PortalTabId[]> = {
  N1_CHEF_DEPT: tabsForRole('N1_CHEF_DEPT'),
  A2_ENSEIGNANT: tabsForRole('A2_ENSEIGNANT'),
  A1_ETUDIANT: tabsForRole('A1_ETUDIANT'),
  A3_ATS: tabsForRole('A3_ATS'),
  R2_ADJOINT: tabsForRole('R2_ADJOINT'),
  N2_DOYEN: tabsForRole('N2_DOYEN'),
  N3_RECTORAT: tabsForRole('N3_RECTORAT'),
};

interface LocalizedText {
  ar: string;
  fr: string;
  en: string;
}

interface RoleTheme {
  shortCode: string;
  badgeBg: string;
  softBg: string;
  accentText: string;
  avatarBg: string;
  title: LocalizedText;
  portalEyebrow: LocalizedText;
  scopeSubtitle: LocalizedText;
  items: Partial<
    Record<
      PortalTabId,
      {
        label: LocalizedText;
        desc: LocalizedText;
      }
    >
  >;
}

export const ROLE_SIDEBAR_CONFIG: Record<CanonicalRole, RoleTheme> = {
  N1_CHEF_DEPT: {
    shortCode: 'N1',
    badgeBg: 'bg-[#00752E] text-white',
    softBg: 'bg-[#EAF6EE]',
    accentText: 'text-[#00752E]',
    avatarBg: 'bg-[#00752E]',
    title: {
      ar: 'رئيس القسم',
      fr: 'Chef de Département',
      en: 'Department Head',
    },
    portalEyebrow: {
      ar: 'منصة رئيس القسم',
      fr: 'Espace Chef Dépt',
      en: 'Dept. Head Portal',
    },
    scopeSubtitle: {
      ar: 'الإدارة البيداغوجية والجدولة',
      fr: 'Pilotage & Planification',
      en: 'Scheduling & Department Ops',
    },
    items: {
      wishes: {
        label: { ar: 'الرغبات والأعباء', fr: 'Vœux & Charges', en: 'Wishes & Charges' },
        desc: { ar: 'الحملة والمتعاقدين والأعباء', fr: 'Campagne, vacataires & charges', en: 'Campaign, allocation & load' },
      },
      dashboards: {
        label: { ar: 'القيادة والإصدارات', fr: 'Pilotage & PDF', en: 'Dashboards & PDF' },
        desc: { ar: 'التقارير وإعدادات القسم', fr: 'Tableaux de bord, PDF & params', en: 'KPIs, PDFs & dept settings' },
      },
      timetable: {
        label: { ar: 'استوديو الجداول', fr: 'Studio Emploi du temps', en: 'Timetable Studio' },
        desc: { ar: 'سحب وإفلات وتعارضات R13', fr: 'Glisser-déposer & R13', en: 'Drag & drop & R13' },
      },
      rooms: {
        label: { ar: 'القاعات والمدرجات', fr: 'Salles & Amphis', en: 'Rooms & Halls' },
        desc: { ar: 'تخصيص القاعات وخريطة الحرم 3D', fr: 'Attribution & carte 3D', en: 'Room allocation & 3D map' },
      },
      structure: {
        label: { ar: 'الهيكلة البيداغوجية', fr: 'Structure Pédagogique', en: 'Academic Structure' },
        desc: { ar: 'السداسيات، المقاييس والرتب', fr: 'Semestres, modules & rangs', en: 'Semesters, modules & ranks' },
      },
      attendance: {
        label: { ar: 'الحضور والتبريرات', fr: 'Présences & Justifs', en: 'Attendance & Review' },
        desc: { ar: 'طابور مراجعة التبريرات', fr: 'Validation justificatifs', en: 'Excuse review queue' },
      },
      resources: {
        label: { ar: 'الموارد البيداغوجية', fr: 'Ressources & Cours', en: 'Course Resources' },
        desc: { ar: 'ملفات محمية بروابط مؤقتة', fr: 'Accès signé sécurisé', en: 'Signed private files' },
      },
      progres: {
        label: { ar: 'سجل PROGRES', fr: 'Registre PROGRES', en: 'PROGRES Records' },
        desc: { ar: 'استعلام للقراءة فقط', fr: 'Lecture seule certifiée', en: 'Read-only lookup' },
      },
      audit: {
        label: { ar: 'الإقصاءات والتدقيق', fr: 'Exclusions & Audit', en: 'Exclusions & Audit' },
        desc: { ar: 'اقتراح الإقصاء وسجل الأثر', fr: 'Propositions & traçabilité', en: 'Proposals & audit trail' },
      },
    },
  },
  A2_ENSEIGNANT: {
    shortCode: 'A2',
    badgeBg: 'bg-[#0284C7] text-white',
    softBg: 'bg-[#E0F2FE]',
    accentText: 'text-[#0369A1]',
    avatarBg: 'bg-[#0284C7]',
    title: {
      ar: 'الأستاذ المحاضر',
      fr: 'Enseignant',
      en: 'Instructor',
    },
    portalEyebrow: {
      ar: 'منصة الأستاذ',
      fr: 'Espace Enseignant',
      en: 'Instructor Portal',
    },
    scopeSubtitle: {
      ar: 'فضاء التدريس الشخصي',
      fr: 'Espace Enseignement',
      en: 'Teaching Workspace',
    },
    items: {
      wishes: {
        label: { ar: 'رغبات التدريس', fr: "Préférences d'enseignement", en: 'Teaching Preferences' },
        desc: { ar: 'اختر موادك المرتبة بسهولة', fr: '3+ matières par priorité', en: 'Ranked course choices' },
      },
      timetable: {
        label: { ar: 'جدولي الدراسي', fr: 'Mon Emploi du temps', en: 'My Schedule' },
        desc: { ar: 'حصصي الأسبوعية وتصدير .ics', fr: 'Mes séances & export .ics', en: 'Personal timetable & .ics' },
      },
      attendance: {
        label: { ar: 'حضور QR والتسجيل', fr: 'Appel QR & Présence', en: 'QR Roll Call' },
        desc: { ar: 'رمز متجدد كل 20 ثانية', fr: 'QR dynamique 20s', en: '20s rotating QR code' },
      },
      resources: {
        label: { ar: 'موارد ومحاضرات', fr: 'Supports de Cours', en: 'Course Materials' },
        desc: { ar: 'رفع الدروس لأفواجي', fr: 'Partage sécurisé', en: 'Upload for enrolled groups' },
      },
    },
  },
  A1_ETUDIANT: {
    shortCode: 'A1',
    badgeBg: 'bg-[#0F766E] text-white',
    softBg: 'bg-[#CCFBF1]',
    accentText: 'text-[#0F766E]',
    avatarBg: 'bg-[#0F766E]',
    title: {
      ar: 'فضاء الطالب',
      fr: 'Espace Étudiant',
      en: 'Student Space',
    },
    portalEyebrow: {
      ar: 'منصة الطالب',
      fr: 'Portail Étudiant',
      en: 'Student Portal',
    },
    scopeSubtitle: {
      ar: 'المتابعة الدراسية اليومية',
      fr: 'Suivi Universitaire',
      en: 'Daily Academic Portal',
    },
    items: {
      dashboards: {
        label: { ar: 'الديون والمسار LMD', fr: 'Dettes & Progression LMD', en: 'Debts & LMD Credits' },
        desc: { ar: 'حساب الأرصدة واختيار حصص الديون', fr: 'Crédits LMD & choix séances (RG-21)', en: 'LMD credits & debt sessions' },
      },
      timetable: {
        label: { ar: 'جدول التوقيت', fr: 'Emploi du temps', en: 'Timetable' },
        desc: { ar: 'توقيت الفوج والتصدير', fr: 'Horaires & export .ics', en: 'Group classes & .ics' },
      },
      attendance: {
        label: { ar: 'مسح QR وتبريراتي', fr: 'Scan QR & Justifs', en: 'QR Scan & Excuses' },
        desc: { ar: 'إثبات الحضور ورفع المبرر', fr: 'Pointage & justificatifs', en: 'Check-in & upload proof' },
      },
      resources: {
        label: { ar: 'دروس الفوج', fr: 'Cours du Groupe', en: 'Course Files' },
        desc: { ar: 'تنزيل مؤمّن لموارد فوجي', fr: 'Téléchargements sécurisés', en: 'Secure group materials' },
      },
      progres: {
        label: { ar: 'نقاط PROGRES', fr: 'Notes PROGRES', en: 'PROGRES Grades' },
        desc: { ar: 'الاطلاع على النقاط (قراءة فقط)', fr: 'Consultation officielle', en: 'Official read-only grades' },
      },
    },
  },
  A3_ATS: {
    shortCode: 'A3',
    badgeBg: 'bg-[#4F46E5] text-white',
    softBg: 'bg-[#EEF2FF]',
    accentText: 'text-[#4338CA]',
    avatarBg: 'bg-[#4F46E5]',
    title: {
      ar: 'مصلحة التدريس ATS',
      fr: 'Scolarité (ATS)',
      en: 'Academic Registry',
    },
    portalEyebrow: {
      ar: 'منصة السكولاريتي',
      fr: 'Portail Scolarité',
      en: 'ATS Portal',
    },
    scopeSubtitle: {
      ar: 'الاطلاع على الجداول والقاعات',
      fr: 'Consultation EDT & Salles',
      en: 'Timetables & Room Status',
    },
    items: {
      timetable: {
        label: { ar: 'جداول التوقيت', fr: 'Emplois du temps', en: 'Timetables' },
        desc: { ar: 'متابعة التوقيت والقاعات', fr: 'Consultation & PDF', en: 'View & PDF export' },
      },
    },
  },
  R2_ADJOINT: {
    shortCode: 'R2',
    badgeBg: 'bg-[#1E3A8A] text-white',
    softBg: 'bg-[#EFF6FF]',
    accentText: 'text-[#1E40AF]',
    avatarBg: 'bg-[#1E3A8A]',
    title: {
      ar: 'نائب العميد للبيداغوجيا',
      fr: 'Adjoint Pédagogie (R2)',
      en: 'Pedagogy Deputy (R2)',
    },
    portalEyebrow: {
      ar: 'فضاء التفويض R2',
      fr: 'Espace Délégué R2',
      en: 'Delegated Space R2',
    },
    scopeSubtitle: {
      ar: 'صلاحيات مفوّضة من العميد N2',
      fr: 'Droits délégués par N2',
      en: 'N2 Delegated Permissions',
    },
    items: {
      dashboards: {
        label: { ar: 'لوحة الكلية والمؤشرات', fr: 'Faculté & Tableaux PDF', en: 'Faculty & PDF' },
        desc: { ar: 'مهام مفوّضة من N2', fr: 'Droits délégués par N2', en: 'Delegated by N2' },
      },
      rooms: {
        label: { ar: 'القاعات والمدرجات', fr: 'Salles & Amphis', en: 'Rooms & Halls' },
        desc: { ar: 'تخصيص القاعات بتفويض N2', fr: 'Salles C-02 & carte 3D', en: 'Rooms C-02 & 3D map' },
      },
      wishes: {
        label: { ar: 'المواد والرغبات', fr: 'Modules & Vœux', en: 'Modules & Wishes' },
        desc: { ar: 'مصادقة طلبات المقاييس', fr: 'Approbation modules', en: 'Module approvals' },
      },
      audit: {
        label: { ar: 'اعتماد الإقصاءات', fr: 'Validation Exclusions', en: 'Exclusion Approvals' },
        desc: { ar: 'قرارات الإقصاء بتفويض N2', fr: 'Statuer sur exclusions (N2)', en: 'Approve exclusions (N2)' },
      },
      progres: {
        label: { ar: 'مؤشرات PROGRES', fr: 'Données PROGRES', en: 'PROGRES Records' },
        desc: { ar: 'قراءة فقط بتفويض N2', fr: 'Lecture seule (délégation)', en: 'Read-only (delegated)' },
      },
      timetable: {
        label: { ar: 'جداول الكلية والامتحانات', fr: 'Plannings & EMD', en: 'Timetables & EMD' },
        desc: { ar: 'معاينة، فك القفل أو EMD', fr: 'EDT, déverrouillage & EMD', en: 'Inspect, unlock & exams' },
      },
      attendance: {
        label: { ar: 'متابعة الحضور', fr: 'Suivi Présences', en: 'Attendance View' },
        desc: { ar: 'اطلاع مفوّض', fr: 'Consultation déléguée', en: 'Delegated view' },
      },
      resources: {
        label: { ar: 'موارد الكلية', fr: 'Ressources Faculté', en: 'Faculty Resources' },
        desc: { ar: 'قراءة فقط', fr: 'Lecture seule', en: 'Read-only access' },
      },
    },
  },
  N2_DOYEN: {
    shortCode: 'N2',
    badgeBg: 'bg-[#D97706] text-white',
    softBg: 'bg-[#FEF3C7]',
    accentText: 'text-[#92400E]',
    avatarBg: 'bg-[#D97706]',
    title: {
      ar: 'عمادة الكلية',
      fr: 'Doyen de Faculté',
      en: 'Faculty Dean',
    },
    portalEyebrow: {
      ar: 'منصة العمادة',
      fr: 'Portail Décanat',
      en: 'Dean Portal',
    },
    scopeSubtitle: {
      ar: 'الاعتماد النهائي والرقابة',
      fr: 'Validation & Gouvernance',
      en: 'Executive Approval',
    },
    items: {
      dashboards: {
        label: { ar: 'لوحة الكلية والمؤشرات', fr: 'Faculté & Tableaux PDF', en: 'Faculty & PDF' },
        desc: { ar: 'مقارنة الأقسام والإصدارات', fr: 'Comparatif TB-05 & PDF', en: 'TB-05 & PDF editions' },
      },
      rooms: {
        label: { ar: 'القاعات والمدرجات', fr: 'Salles & Amphis', en: 'Rooms & Halls' },
        desc: { ar: 'تخصيص القاعات وخريطة الحرم 3D', fr: 'Salles C-02 & carte 3D', en: 'Rooms C-02 & 3D map' },
      },
      wishes: {
        label: { ar: 'المواد والرغبات', fr: 'Modules & Vœux', en: 'Modules & Wishes' },
        desc: { ar: 'مصادقة مواد الأساتذة والأعباء', fr: 'Valider les modules & charges', en: 'Approve teacher modules & load' },
      },
      audit: {
        label: { ar: 'اعتماد الإقصاءات', fr: 'Validation Exclusions', en: 'Exclusion Approvals' },
        desc: { ar: 'التصديق وتوقيع PDF برمز QR', fr: 'Approbation & QR PDF', en: 'Sign-off & QR PDF' },
      },
      delegation: {
        label: { ar: 'تفويض الصلاحيات R2', fr: 'Délégation R2', en: 'R2 Delegation' },
        desc: { ar: 'منح وسحب حقوق نائب العميد', fr: 'Activer/retirer droits R2', en: 'Toggle R2 rights' },
      },
      adminLog: {
        label: { ar: 'سجل التدقيق الإداري', fr: 'Journal Admin (Log)', en: 'Admin Audit Log' },
        desc: { ar: 'تتبع العمليات والوفود N2/N3', fr: 'Audit système & délégations', en: 'System & delegation log' },
      },
      progres: {
        label: { ar: 'مؤشرات PROGRES', fr: 'Données PROGRES', en: 'PROGRES Records' },
        desc: { ar: 'متابعة معدلات الطلبة', fr: 'Consultation certifiée', en: 'Read-only student records' },
      },
      timetable: {
        label: { ar: 'جداول الكلية', fr: 'Plannings Faculté', en: 'Faculty Timetables' },
        desc: { ar: 'معاينة وفتح قفل الجداول', fr: 'Contrôle & déverrouillage', en: 'Inspect & unlock EDT' },
      },
      resources: {
        label: { ar: 'موارد الكلية', fr: 'Ressources Faculté', en: 'Faculty Resources' },
        desc: { ar: 'اطلاع للقراءة فقط', fr: 'Lecture seule', en: 'Read-only access' },
      },
    },
  },
  N3_RECTORAT: {
    shortCode: 'N3',
    badgeBg: 'bg-[#DC220B] text-white',
    softBg: 'bg-[#FDECEB]',
    accentText: 'text-[#AC1300]',
    avatarBg: 'bg-[#DC220B]',
    title: {
      ar: 'رئاسة الجامعة',
      fr: 'Rectorat UBMA',
      en: 'University Rectorate',
    },
    portalEyebrow: {
      ar: 'منصة رئاسة الجامعة',
      fr: 'Portail Rectorat',
      en: 'Rectorate Portal',
    },
    scopeSubtitle: {
      ar: 'الرقابة المركزية والحوكمة',
      fr: 'Supervision Centrale',
      en: 'Central Oversight',
    },
    items: {
      dashboards: {
        label: { ar: 'التقويم ولوحة الجامعة', fr: 'Calendrier & Rectorat', en: 'Calendar & Rectorate' },
        desc: { ar: 'التقويم الجامعي ومؤشرات الكليات', fr: 'Calendrier C-01 & TB-06', en: 'C-01 Calendar & TB-06' },
      },
      adminLog: {
        label: { ar: 'سجل التدقيق الإداري', fr: 'Journal Admin (Log)', en: 'Admin Audit Log' },
        desc: { ar: 'تتبع العمليات والوفود N2/N3', fr: 'Traçabilité globale N2/N3', en: 'Global N2/N3 audit trail' },
      },
    },
  },
};

function FilledTimetableIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M7 2a1 1 0 0 1 1 1v1h8V3a1 1 0 1 1 2 0v1h1a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3h1V3a1 1 0 0 1 1-1Zm8.707 10.293a1 1 0 0 0-1.414-1.414L11 14.172l-1.293-1.293a1 1 0 1 0-1.414 1.414l2 2a1 1 0 0 0 1.414 0l4-4Z"
      />
    </svg>
  );
}

function FilledQrIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="3" y="3" width="8" height="8" rx="2" fill="currentColor" />
      <rect x="13" y="3" width="8" height="8" rx="2" fill="currentColor" />
      <rect x="3" y="13" width="8" height="8" rx="2" fill="currentColor" />
      <path
        d="M14 14h2.5v2.5H14V14Zm3.5 0H21v3.5h-2.5V16H17.5V14ZM14 18h3.5v3H14v-3Zm4.5 1H21v2h-2.5v-2Z"
        fill="currentColor"
      />
    </svg>
  );
}

function FilledResourcesIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M6 2a3 3 0 0 0-3 3v14a3 3 0 0 0 3 3h12a3 3 0 0 0 3-3V8.414a2 2 0 0 0-.586-1.414l-4.414-4.414A2 2 0 0 0 14.586 2H6Zm3.5 9a2.5 2.5 0 1 0 2.45 2h1.55v1.5a1 1 0 1 0 2 0V13h.5a1 1 0 1 0 0-2h-4.05A2.5 2.5 0 0 0 9.5 11Z"
      />
    </svg>
  );
}

function FilledLockIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2a5 5 0 0 0-5 5v3H6a3 3 0 0 0-3 3v6a3 3 0 0 0 3 3h12a3 3 0 0 0 3-3v-6a3 3 0 0 0-3-3h-1V7a5 5 0 0 0-5-5Zm-3 8V7a3 3 0 1 1 6 0v3H9Zm4 5a1 1 0 1 0-2 0v2a1 1 0 1 0 2 0v-2Z"
      />
    </svg>
  );
}

function FilledAuditIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2.25a1 1 0 0 1 .416.09l7 3.2A1 1 0 0 1 20 6.45v5.15c0 4.86-3.165 8.81-7.66 10.29a1.05 1.05 0 0 1-.68 0C7.165 20.41 4 16.46 4 11.6V6.45a1 1 0 0 1 .584-.91l7-3.2a1 1 0 0 1 .416-.09Zm3.707 8.457a1 1 0 0 0-1.414-1.414L11 12.586l-1.293-1.293a1 1 0 0 0-1.414 1.414l2 2a1 1 0 0 0 1.414 0l4-4Z"
      />
    </svg>
  );
}

const TAB_ICON_MAP: Record<PortalTabId, React.ComponentType<{ className?: string }>> = {
  timetable: CalendarCheck2,
  rooms: Building2,
  structure: Layers,
  attendance: QrCode,
  resources: FileKey2,
  progres: Lock,
  audit: ShieldCheck,
  adminLog: ScrollText,
  delegation: KeyRound,
  wishes: ClipboardList,
  dashboards: BarChart3,
  supervision: GraduationCap,
  cv: BookOpen,
};

const TAB_FILLED_ICON_MAP: Record<PortalTabId, React.ComponentType<{ className?: string }>> = {
  timetable: FilledTimetableIcon,
  rooms: Building2,
  structure: Layers,
  attendance: FilledQrIcon,
  resources: FilledResourcesIcon,
  progres: FilledLockIcon,
  audit: FilledAuditIcon,
  adminLog: ScrollText,
  delegation: KeyRound,
  wishes: ClipboardList,
  dashboards: BarChart3,
  supervision: GraduationCap,
  cv: BookOpen,
};

const UI_TEXT: Record<
  Lang,
  {
    brand: string;
    logout: string;
    home: string;
    collapse: string;
    expand: string;
  }
> = {
  ar: {
    brand: 'إطار',
    logout: 'تسجيل الخروج',
    home: 'الصفحة الرئيسية',
    collapse: 'طي القائمة',
    expand: 'توسيع القائمة',
  },
  fr: {
    brand: 'Ittar',
    logout: 'Déconnexion',
    home: 'Accueil',
    collapse: 'Réduire',
    expand: 'Développer',
  },
  en: {
    brand: 'Ittar',
    logout: 'Sign Out',
    home: 'Home',
    collapse: 'Collapse',
    expand: 'Expand',
  },
};

function getInitials(name: string): string {
  const parts = name
    .replace(/^(Dr\.|Pr\.)\s*/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export interface WishesCampaignBadgeInfo {
  id: string;
  titre: string;
  semestre: string;
  date_ouverture: string;
  date_cloture: string;
  remaining_ms: number;
  remaining_days: number;
  remaining_hours: number;
}

export interface RoleSidebarProps {
  user: AuthSessionUser;
  activeTab: PortalTabId;
  onSelectTab: (tab: PortalTabId) => void;
  onLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  wishesCampaign?: WishesCampaignBadgeInfo | null;
  hideWishesTab?: boolean;
}

function formatWishesCountdown(campaign: WishesCampaignBadgeInfo, lang: Lang): string {
  if (campaign.remaining_hours >= 24) {
    if (lang === 'ar') return `باقي ${campaign.remaining_days} يوم`;
    if (lang === 'fr') return `J-${campaign.remaining_days}`;
    return `${campaign.remaining_days}d left`;
  }
  const hrs = Math.max(1, campaign.remaining_hours);
  if (lang === 'ar') return `باقي ${hrs} سا`;
  if (lang === 'fr') return `${hrs}h`;
  return `${hrs}h left`;
}

function SidebarContent({
  user,
  activeTab,
  onSelectTab,
  onLogout,
  onCloseMobile,
  isMobileDrawer,
  collapsed,
  wishesCampaign,
  hideWishesTab,
}: RoleSidebarProps & { isMobileDrawer: boolean; collapsed: boolean }) {
  const { t, lang, setLang } = useLanguage();
  const ui = UI_TEXT[lang];
  const isCollapsed = collapsed && !isMobileDrawer;
  const roleConfig = ROLE_SIDEBAR_CONFIG[user.role];
  const allowedTabs = tabsForRole(user.role, user.delegated_permissions).filter(
    (tab) => !(hideWishesTab && tab === 'wishes')
  );

  return (
    <div className="flex h-full flex-col justify-between bg-white text-[#1D1D1F]">
      {/* Top Brand Header + Minimal Nav */}
      <div className="flex-1 overflow-y-auto">
        <div
          className={`flex h-16 items-center border-b border-[#F0F0F5] ${
            isCollapsed ? 'justify-center px-3' : 'justify-between px-4'
          }`}
        >
          <Link
            href="/"
            title={ui.home}
            className="flex min-w-0 items-center gap-2.5 focus:outline-none"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F5F5F7] p-1.5">
              <IttarMark className="h-full w-full" decorative />
            </span>
            {!isCollapsed && (
              <span className="text-lg font-extrabold tracking-tight text-[#1D1D1F]">
                {ui.brand}
              </span>
            )}
          </Link>

          {isMobileDrawer && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Clean Single-Line Navigation */}
        <nav
          aria-label="Role navigation"
          className={isCollapsed ? 'space-y-1.5 px-2.5 py-4' : 'space-y-1.5 px-3 py-4'}
        >
          {!isCollapsed && (
            <div className="px-3 pb-1.5 text-[11px] font-medium text-[#9CA3AF]">
              {roleConfig.portalEyebrow[lang]}
            </div>
          )}

          {allowedTabs.map((tab) => {
            const active = activeTab === tab;
            const OutlineIcon = TAB_ICON_MAP[tab];
            const FilledIcon = TAB_FILLED_ICON_MAP[tab];
            const itemMeta = roleConfig.items[tab] ?? {
              label: {
                ar: t.portal.tabs[tab],
                fr: t.portal.tabs[tab],
                en: t.portal.tabs[tab],
              },
              desc: { ar: '', fr: '', en: '' },
            };

            const wishesBadgeText =
              user.role === 'A2_ENSEIGNANT' &&
              tab === 'wishes' &&
              wishesCampaign &&
              wishesCampaign.remaining_ms > 0
                ? formatWishesCountdown(wishesCampaign, lang)
                : null;
            const isUrgentWishes =
              tab === 'wishes' && wishesCampaign ? wishesCampaign.remaining_days <= 2 : false;

            return (
              <button
                key={tab}
                type="button"
                title={
                  isCollapsed
                    ? wishesBadgeText
                      ? `${itemMeta.label[lang]} · ${wishesBadgeText}`
                      : itemMeta.label[lang]
                    : undefined
                }
                onClick={() => {
                  onSelectTab(tab);
                  onCloseMobile();
                }}
                className={`group relative flex w-full cursor-pointer items-center rounded-xl transition-colors ${
                  isCollapsed ? 'justify-center px-0 py-2.5' : 'gap-3 px-3.5 py-2.5 text-start'
                } ${
                  active
                    ? roleConfig.accentText
                    : 'text-[#6E6E73] hover:bg-[#F5F5F7] hover:text-[#1D1D1F]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={
                      isMobileDrawer ? 'portal-sidebar-mobile-active' : 'portal-sidebar-active'
                    }
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className={`absolute inset-0 rounded-xl ${roleConfig.softBg}`}
                  />
                )}
                <span className="relative z-10 flex shrink-0 items-center justify-center">
                  {active ? (
                    <FilledIcon className="h-4 w-4 shrink-0" />
                  ) : (
                    <OutlineIcon className="h-4 w-4 shrink-0" />
                  )}
                  {isCollapsed && wishesBadgeText && (
                    <span
                      className={`absolute -top-1 -end-1 h-2 w-2 rounded-full ring-2 ring-white ${
                        isUrgentWishes ? 'bg-amber-500' : 'bg-[#0284C7]'
                      }`}
                    />
                  )}
                </span>
                {!isCollapsed && (
                  <>
                    <span className="relative z-10 min-w-0 flex-1 truncate text-[13px] font-semibold">
                      {itemMeta.label[lang]}
                    </span>
                    {wishesBadgeText && (
                      <span
                        className={`relative z-10 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                          isUrgentWishes
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-[#0284C7]/10 text-[#0369A1]'
                        }`}
                      >
                        {wishesBadgeText}
                      </span>
                    )}
                  </>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* CEIL Linguistic Resources Link (Bonus) */}
      {!collapsed && (
        <div className="px-3 pb-2">
          <a
            href="https://ceil.univ-annaba.dz"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 text-[11px] font-medium text-[#1D1D1F] transition-colors hover:border-[#00752E]/40 hover:bg-[#EAF6EE]"
          >
            <span>
              {lang === 'ar'
                ? 'CEIL · الموارد اللغوية'
                : lang === 'fr'
                  ? 'CEIL · Ressources linguistiques'
                  : 'CEIL · Language Center'}
            </span>
            <ExternalLink className="h-3.5 w-3.5 text-[#00752E]" />
          </a>
        </div>
      )}

      {/* Bottom User Profile + Language + Logout */}
      <div className={`space-y-3 border-t border-[#F0F0F5] ${isCollapsed ? 'px-2.5 py-4' : 'p-4'}`}>
        {isCollapsed ? (
          <div className="flex flex-col items-center gap-2.5">
            <div
              title={user.nom_complet}
              className={`flex h-9 w-9 items-center justify-center rounded-full font-mono text-xs font-bold text-white ${roleConfig.avatarBg}`}
            >
              {getInitials(user.nom_complet)}
            </div>
            <button
              type="button"
              onClick={onLogout}
              title={ui.logout}
              aria-label={ui.logout}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl bg-[#FDECEB] text-[#DC220B] transition-colors hover:bg-[#FAD4D1]"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-mono text-xs font-bold text-white ${roleConfig.avatarBg}`}
                >
                  {getInitials(user.nom_complet)}
                </div>
                <div className="min-w-0 truncate text-xs font-bold text-[#1D1D1F]">
                  {user.nom_complet}
                </div>
              </div>

              {/* Compact Language Switcher */}
              <div className="inline-flex shrink-0 items-center rounded-lg bg-[#F5F5F7] p-0.5 text-[10px] font-bold">
                {(['ar', 'fr', 'en'] as const).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setLang(code)}
                    className={`cursor-pointer rounded-md px-1.5 py-0.5 uppercase transition-colors ${
                      lang === code
                        ? 'bg-white text-[#1D1D1F] shadow-2xs'
                        : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                    }`}
                  >
                    {code}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={onLogout}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#FDECEB] py-2.5 text-xs font-semibold text-[#DC220B] transition-colors hover:bg-[#FAD4D1]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{ui.logout}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export function RoleSidebar(props: RoleSidebarProps) {
  const { lang } = useLanguage();
  const ui = UI_TEXT[lang];
  const [collapsed, setCollapsed] = useState(false);
  const toggleLabel = collapsed ? ui.expand : ui.collapse;

  return (
    <>
      {/* Desktop Sticky Collapsible Light-Mode Role Sidebar */}
      <aside
        className={`hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:shrink-0 lg:flex-col lg:border-e lg:border-[#E5E5EA] lg:bg-white transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] print:hidden ${
          collapsed ? 'lg:w-[76px]' : 'lg:w-64'
        }`}
      >
        <button
          type="button"
          onClick={() => setCollapsed((prev) => !prev)}
          aria-label={toggleLabel}
          title={toggleLabel}
          className="absolute top-4 -end-3.5 z-20 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-[#E5E5EA] bg-white text-[#6E6E73] shadow-xs transition-colors hover:bg-[#F5F5F7] hover:text-[#1D1D1F]"
        >
          {collapsed ? (
            <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
          ) : (
            <ChevronLeft className="h-3.5 w-3.5 rtl:rotate-180" />
          )}
        </button>

        <SidebarContent {...props} isMobileDrawer={false} collapsed={collapsed} />
      </aside>

      {/* Mobile Drawer Overlay */}
      {props.mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden print:hidden">
          <div
            role="presentation"
            onClick={props.onCloseMobile}
            className="fixed inset-0 bg-black/30 backdrop-blur-xs"
          />
          <aside className="relative z-10 flex h-full w-64 max-w-[85vw] flex-col border-e border-[#E5E5EA] bg-white shadow-2xl">
            <SidebarContent {...props} isMobileDrawer={true} collapsed={false} />
          </aside>
        </div>
      )}
    </>
  );
}
