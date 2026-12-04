'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  BarChart3,
  BookOpen,
  CalendarCheck2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  FileKey2,
  GraduationCap,
  Lock,
  LogOut,
  QrCode,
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
        label: { ar: 'الرغبات والأعباء (M0)', fr: 'Vœux & Charges (M0)', en: 'Wishes & Charges (M0)' },
        desc: { ar: 'الحملة والمتعاقدين والأعباء', fr: 'Campagne, vacataires & charges', en: 'Campaign, allocation & load' },
      },
      dashboards: {
        label: { ar: 'القيادة والإصدارات (M5/M6)', fr: 'Pilotage & PDF (M5/M6)', en: 'Dashboards & PDF' },
        desc: { ar: 'التقارير وإعدادات القسم', fr: 'Tableaux de bord, PDF & params', en: 'KPIs, PDFs & dept settings' },
      },
      timetable: {
        label: { ar: 'استوديو الجداول', fr: 'Studio Emploi du temps', en: 'Timetable Studio' },
        desc: { ar: 'سحب وإفلات وتعارضات R13', fr: 'Glisser-déposer & R13', en: 'Drag & drop & R13' },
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
        label: { ar: 'الديون والتقويم', fr: 'Dettes & Calendrier', en: 'Debts & Calendar' },
        desc: { ar: 'اختيار حصص الديون والعطل', fr: 'Choix séances dette (RG-21)', en: 'Debt session choice' },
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
      ar: 'المتابعة الإدارية والتوثيق',
      fr: 'Suivi Administratif',
      en: 'Administrative Operations',
    },
    items: {
      timetable: {
        label: { ar: 'جداول التوقيت', fr: 'Emplois du temps', en: 'Timetables' },
        desc: { ar: 'متابعة التوقيت والقاعات', fr: 'Consultation & PDF', en: 'View & PDF export' },
      },
      resources: {
        label: { ar: 'الموارد البيداغوجية', fr: 'Ressources pédagogiques', en: 'Course Resources' },
        desc: { ar: 'اطلاع على الملفات المحمية', fr: 'Consultation sécurisée', en: 'Secure read-only access' },
      },
      attendance: {
        label: { ar: 'الغيابات والتبريرات', fr: 'Absences & Justifs', en: 'Attendance Logs' },
        desc: { ar: 'متابعة التبريرات المسجلة', fr: 'Suivi administratif', en: 'Track justifications' },
      },
      progres: {
        label: { ar: 'سجل PROGRES', fr: 'Registre PROGRES', en: 'PROGRES Records' },
        desc: { ar: 'استعلام رسمي للقراءة فقط', fr: 'Consultation lecture seule', en: 'Read-only verification' },
      },
      audit: {
        label: { ar: 'الإقصاءات والتدقيق', fr: 'Dossiers Exclusions', en: 'Exclusions & Audit' },
        desc: { ar: 'شهادات PDF وسجل الأثر', fr: 'Certificats & journaux', en: 'Certificates & logs' },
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
        label: { ar: 'لوحة الكلية والقاعات', fr: 'Faculté, Salles & PDF', en: 'Faculty, Rooms & PDF' },
        desc: { ar: 'تخصيص القاعات ومقارنة الأقسام', fr: 'Salles C-02 & comparatif TB-05', en: 'Rooms C-02 & TB-05' },
      },
      wishes: {
        label: { ar: 'المواد والرغبات', fr: 'Modules & Vœux (M0)', en: 'Modules & Wishes' },
        desc: { ar: 'مصادقة مواد الأساتذة والأعباء', fr: 'Valider les modules & charges', en: 'Approve teacher modules & load' },
      },
      audit: {
        label: { ar: 'اعتماد الإقصاءات', fr: 'Validation Exclusions', en: 'Exclusion Approvals' },
        desc: { ar: 'التصديق وتوقيع PDF برمز QR', fr: 'Approbation & QR PDF', en: 'Sign-off & QR PDF' },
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
      wishes: {
        label: { ar: 'رغبات الكليات (قراءة)', fr: 'Vœux & Charges (M0)', en: 'Wishes (Read-only)' },
        desc: { ar: 'متابعة مركزية', fr: 'Consultation globale', en: 'Institutional view' },
      },
      audit: {
        label: { ar: 'الرقابة والتدقيق', fr: 'Audit & Gouvernance', en: 'Audit & Compliance' },
        desc: { ar: 'سجل الأثر الكامل والإقصاءات', fr: 'Journal immuable & W3', en: 'Full immutable audit log' },
      },
      progres: {
        label: { ar: 'مؤشرات PROGRES', fr: 'Registre PROGRES', en: 'PROGRES Lookup' },
        desc: { ar: 'النتائج الرسمية للقراءة فقط', fr: 'Lecture seule', en: 'Read-only inspection' },
      },
      timetable: {
        label: { ar: 'نظرة الجداول', fr: 'Emplois du temps', en: 'Timetable Overview' },
        desc: { ar: 'متابعة التزام الكليات', fr: 'Consultation globale', en: 'Institutional schedule view' },
      },
      resources: {
        label: { ar: 'الموارد البيداغوجية', fr: 'Ressources pédagogiques', en: 'Course Resources' },
        desc: { ar: 'اطلاع مركزي للقراءة فقط', fr: 'Consultation centrale', en: 'Institutional read-only view' },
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
  attendance: QrCode,
  resources: FileKey2,
  progres: Lock,
  audit: ShieldCheck,
  wishes: ClipboardList,
  dashboards: BarChart3,
  supervision: GraduationCap,
  cv: BookOpen,
};

const TAB_FILLED_ICON_MAP: Record<PortalTabId, React.ComponentType<{ className?: string }>> = {
  timetable: FilledTimetableIcon,
  attendance: FilledQrIcon,
  resources: FilledResourcesIcon,
  progres: FilledLockIcon,
  audit: FilledAuditIcon,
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

export interface RoleSidebarProps {
  user: AuthSessionUser;
  activeTab: PortalTabId;
  onSelectTab: (tab: PortalTabId) => void;
  onLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

function SidebarContent({
  user,
  activeTab,
  onSelectTab,
  onLogout,
  onCloseMobile,
  isMobileDrawer,
  collapsed,
}: RoleSidebarProps & { isMobileDrawer: boolean; collapsed: boolean }) {
  const { t, lang, setLang } = useLanguage();
  const ui = UI_TEXT[lang];
  const isCollapsed = collapsed && !isMobileDrawer;
  const roleConfig = ROLE_SIDEBAR_CONFIG[user.role];
  const allowedTabs = ROLE_ALLOWED_TABS[user.role];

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

            return (
              <button
                key={tab}
                type="button"
                title={isCollapsed ? itemMeta.label[lang] : undefined}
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
                {active ? (
                  <FilledIcon className="relative z-10 h-4 w-4 shrink-0" />
                ) : (
                  <OutlineIcon className="relative z-10 h-4 w-4 shrink-0" />
                )}
                {!isCollapsed && (
                  <span className="relative z-10 truncate text-[13px] font-semibold">
                    {itemMeta.label[lang]}
                  </span>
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
