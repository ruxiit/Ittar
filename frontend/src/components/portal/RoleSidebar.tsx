'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  CalendarCheck2,
  ChevronLeft,
  ChevronRight,
  FileKey2,
  Lock,
  LogOut,
  QrCode,
  ShieldCheck,
  X,
} from 'lucide-react';
import { IttarLogo } from '@/components/brand/IttarLogo';
import { LanguageSwitcher } from '@/components/ui/LanguageSwitcher';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { Lang, PortalTabId } from '@/i18n/dictionaries';
import type { AuthSessionUser, CanonicalRole } from '@/lib/auth';

export const ROLE_ALLOWED_TABS: Record<CanonicalRole, PortalTabId[]> = {
  N1_CHEF_DEPT: ['timetable', 'attendance', 'resources', 'progres', 'audit'],
  A2_ENSEIGNANT: ['timetable', 'attendance', 'resources'],
  A1_ETUDIANT: ['timetable', 'attendance', 'resources', 'progres'],
  A3_ATS: ['timetable', 'attendance', 'progres', 'audit'],
  N2_DOYEN: ['audit', 'progres', 'timetable'],
  N3_RECTORAT: ['audit', 'progres', 'timetable'],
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
  ringClass: string;
  title: LocalizedText;
  scopeSubtitle: LocalizedText;
  sectionTitles: {
    pedagogy: LocalizedText;
    governance: LocalizedText;
  };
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
    ringClass: 'ring-[#00752E]/25',
    title: {
      ar: 'رئيس القسم',
      fr: 'Chef de Département',
      en: 'Department Head',
    },
    scopeSubtitle: {
      ar: 'الإدارة البيداغوجية والجدولة',
      fr: 'Pilotage & Planification',
      en: 'Scheduling & Department Ops',
    },
    sectionTitles: {
      pedagogy: { ar: 'التسيير البيداغوجي', fr: 'Pédagogie', en: 'Pedagogy' },
      governance: { ar: 'الحوكمة والتدقيق', fr: 'Gouvernance', en: 'Governance' },
    },
    items: {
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
    ringClass: 'ring-[#0284C7]/25',
    title: {
      ar: 'الأستاذ المحاضر',
      fr: 'Enseignant',
      en: 'Instructor',
    },
    scopeSubtitle: {
      ar: 'فضاء التدريس الشخصي',
      fr: 'Espace Enseignement',
      en: 'Teaching Workspace',
    },
    sectionTitles: {
      pedagogy: { ar: 'نشاطي البيداغوجي', fr: 'Mon Enseignement', en: 'My Teaching' },
      governance: { ar: 'أدوات الحصة', fr: 'Séances', en: 'Sessions' },
    },
    items: {
      timetable: {
        label: { ar: 'جدولي الدراسي الخاص', fr: 'Mon Emploi du temps', en: 'My Schedule' },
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
    ringClass: 'ring-[#0F766E]/25',
    title: {
      ar: 'فضاء الطالب',
      fr: 'Espace Étudiant',
      en: 'Student Space',
    },
    scopeSubtitle: {
      ar: 'المتابعة الدراسية اليومية',
      fr: 'Suivi Universitaire',
      en: 'Daily Academic Portal',
    },
    sectionTitles: {
      pedagogy: { ar: 'مساري الدراسي', fr: 'Ma Scolarité', en: 'My Studies' },
      governance: { ar: 'النتائج', fr: 'Résultats', en: 'Results' },
    },
    items: {
      timetable: {
        label: { ar: 'جدول التوقيت', fr: 'Emploi du temps', en: 'Timetable' },
        desc: { ar: 'توقيت الفوج والتصدير', fr: 'Horaires & export .ics', en: 'Group classes & .ics' },
      },
      attendance: {
        label: { ar: 'مسح QR وتبريراتي', fr: 'Scan QR & Justifs', en: 'QR Scan & Excuses' },
        desc: { ar: 'إثبات الحضور ورفع المبرر', fr: 'Pointage & justificatifs', en: 'Check-in & upload proof' },
      },
      resources: {
        label: { ar: 'دروس ومحاضرات الفوج', fr: 'Cours du Groupe', en: 'Course Files' },
        desc: { ar: 'تنزيل مؤمّن لموارد فوجي', fr: 'Téléchargements sécurisés', en: 'Secure group materials' },
      },
      progres: {
        label: { ar: 'كشف نقاط PROGRES', fr: 'Notes PROGRES', en: 'PROGRES Grades' },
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
    ringClass: 'ring-[#4F46E5]/25',
    title: {
      ar: 'مصلحة التدريس ATS',
      fr: 'Scolarité (ATS)',
      en: 'Academic Registry (ATS)',
    },
    scopeSubtitle: {
      ar: 'المتابعة الإدارية والتوثيق',
      fr: 'Suivi Administratif',
      en: 'Administrative Operations',
    },
    sectionTitles: {
      pedagogy: { ar: 'متابعة الحصص', fr: 'Suivi Pédagogique', en: 'Academic Tracking' },
      governance: { ar: 'الوثائق والتدقيق', fr: 'Dossiers & Audit', en: 'Records & Audit' },
    },
    items: {
      timetable: {
        label: { ar: 'جداول التوقيت', fr: 'Emplois du temps', en: 'Timetables' },
        desc: { ar: 'متابعة التوقيت والقاعات', fr: 'Consultation & PDF', en: 'View & PDF export' },
      },
      attendance: {
        label: { ar: 'سجل الغيابات والتبريرات', fr: 'Absences & Justifs', en: 'Attendance Logs' },
        desc: { ar: 'متابعة التبريرات المسجلة', fr: 'Suivi administratif', en: 'Track justifications' },
      },
      progres: {
        label: { ar: 'سجل PROGRES', fr: 'Registre PROGRES', en: 'PROGRES Records' },
        desc: { ar: 'استعلام رسمي للقراءة فقط', fr: 'Consultation lecture seule', en: 'Read-only verification' },
      },
      audit: {
        label: { ar: 'ملفات الإقصاء والتدقيق', fr: 'Dossiers Exclusions', en: 'Exclusions & Audit' },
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
    ringClass: 'ring-[#D97706]/30',
    title: {
      ar: 'عمادة الكلية',
      fr: 'Doyen de Faculté',
      en: 'Faculty Dean',
    },
    scopeSubtitle: {
      ar: 'الاعتماد النهائي والرقابة',
      fr: 'Validation & Gouvernance',
      en: 'Executive Approval',
    },
    sectionTitles: {
      pedagogy: { ar: 'مؤشرات الكلية', fr: 'Vue Faculté', en: 'Faculty Overview' },
      governance: { ar: 'القرارات والحوكمة', fr: 'Décisions N2', en: 'Dean Governance' },
    },
    items: {
      audit: {
        label: { ar: 'اعتماد الإقصاءات والتدقيق', fr: 'Validation Exclusions', en: 'Exclusion Approvals' },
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
    },
  },
  N3_RECTORAT: {
    shortCode: 'N3',
    badgeBg: 'bg-[#DC220B] text-white',
    softBg: 'bg-[#FDECEB]',
    accentText: 'text-[#AC1300]',
    avatarBg: 'bg-[#DC220B]',
    ringClass: 'ring-[#DC220B]/25',
    title: {
      ar: 'رئاسة الجامعة',
      fr: 'Rectorat UBMA',
      en: 'University Rectorate',
    },
    scopeSubtitle: {
      ar: 'الرقابة المركزية والحوكمة',
      fr: 'Supervision Centrale',
      en: 'Central Oversight',
    },
    sectionTitles: {
      pedagogy: { ar: 'مؤشرات الجامعة', fr: 'Supervision', en: 'Oversight' },
      governance: { ar: 'التدقيق الشامل', fr: 'Audit Central', en: 'Central Audit' },
    },
    items: {
      audit: {
        label: { ar: 'الرقابة والتدقيق الشامل', fr: 'Audit & Gouvernance', en: 'Audit & Compliance' },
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
    },
  },
};

const TAB_ICON_MAP: Record<PortalTabId, React.ComponentType<{ className?: string }>> = {
  timetable: CalendarCheck2,
  attendance: QrCode,
  resources: FileKey2,
  progres: Lock,
  audit: ShieldCheck,
};

const LOGOUT_LABEL: Record<Lang, string> = {
  ar: 'تسجيل الخروج',
  fr: 'Déconnexion',
  en: 'Sign Out',
};

const HOME_LABEL: Record<Lang, string> = {
  ar: 'الصفحة الرئيسية',
  fr: 'Accueil',
  en: 'Home',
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

const COLLAPSE_LABEL: Record<Lang, { collapse: string; expand: string }> = {
  ar: { collapse: 'طي القائمة الجانبية', expand: 'توسيع القائمة الجانبية' },
  fr: { collapse: 'Réduire le menu', expand: 'Développer le menu' },
  en: { collapse: 'Collapse sidebar', expand: 'Expand sidebar' },
};

function SidebarContent({
  user,
  activeTab,
  onSelectTab,
  onLogout,
  onCloseMobile,
  isMobileDrawer,
  collapsed,
}: RoleSidebarProps & { isMobileDrawer: boolean; collapsed: boolean }) {
  const { lang } = useLanguage();
  const isCollapsed = collapsed && !isMobileDrawer;
  const roleConfig = ROLE_SIDEBAR_CONFIG[user.role];
  const allowedTabs = ROLE_ALLOWED_TABS[user.role];

  const primaryTabs = allowedTabs.filter((t) => t === 'timetable' || t === 'attendance' || t === 'resources');
  const secondaryTabs = allowedTabs.filter((t) => t === 'progres' || t === 'audit');

  const renderNavItem = (tab: PortalTabId) => {
    const active = activeTab === tab;
    const Icon = TAB_ICON_MAP[tab];
    const itemMeta = roleConfig.items[tab];
    if (!itemMeta) return null;

    return (
      <button
        key={tab}
        type="button"
        title={isCollapsed ? `${itemMeta.label[lang]} — ${itemMeta.desc[lang]}` : undefined}
        onClick={() => {
          onSelectTab(tab);
          onCloseMobile();
        }}
        className={`group relative flex w-full cursor-pointer items-center rounded-2xl transition-colors ${
          isCollapsed ? 'justify-center px-0 py-2' : 'items-start gap-3 px-3 py-2.5 text-start'
        } ${active ? 'text-[#1D1D1F]' : 'text-[#6E6E73] hover:bg-[#F5F5F7] hover:text-[#1D1D1F]'}`}
      >
        {active && (
          <motion.span
            layoutId={isMobileDrawer ? 'portal-sidebar-mobile-active' : 'portal-sidebar-active'}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className={`absolute inset-0 rounded-2xl ${roleConfig.softBg} ring-1 ring-inset ${roleConfig.ringClass}`}
          />
        )}
        <span
          className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-colors ${
            isCollapsed ? '' : 'mt-0.5'
          } ${
            active
              ? roleConfig.badgeBg
              : 'bg-[#F5F5F7] text-[#6E6E73] group-hover:bg-white group-hover:text-[#1D1D1F]'
          }`}
        >
          <Icon className="h-4 w-4" />
        </span>
        {!isCollapsed && (
          <span className="relative z-10 min-w-0 flex-1">
            <span
              className={`block truncate text-xs font-bold ${
                active ? roleConfig.accentText : 'text-[#1D1D1F]'
              }`}
            >
              {itemMeta.label[lang]}
            </span>
            <span className="mt-0.5 block truncate text-[11px] text-[#6E6E73]">
              {itemMeta.desc[lang]}
            </span>
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="flex h-full flex-col justify-between bg-white">
      {/* Top Brand + Role Identity */}
      <div className={`flex-1 space-y-4 overflow-y-auto ${isCollapsed ? 'px-2.5 py-4' : 'p-4'}`}>
        <div
          className={`flex items-center gap-2 ${
            isCollapsed ? 'justify-center' : 'justify-between'
          }`}
        >
          <Link href="/" title={HOME_LABEL[lang]} className="focus:outline-none">
            <IttarLogo variant={isCollapsed ? 'mark' : 'lockup'} size="sm" />
          </Link>
          {isMobileDrawer && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F5F5F7] text-[#1D1D1F]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Dedicated Role Identity Card */}
        {isCollapsed ? (
          <div
            title={`${roleConfig.title[lang]} — ${roleConfig.scopeSubtitle[lang]}`}
            className={`flex items-center justify-center rounded-2xl py-2.5 ${roleConfig.softBg} ring-1 ring-inset ${roleConfig.ringClass}`}
          >
            <span className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold ${roleConfig.badgeBg}`}>
              {roleConfig.shortCode}
            </span>
          </div>
        ) : (
          <div className={`rounded-2xl p-3 ${roleConfig.softBg} ring-1 ring-inset ${roleConfig.ringClass}`}>
            <div className="flex items-center justify-between gap-2">
              <span className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold ${roleConfig.badgeBg}`}>
                {roleConfig.shortCode}
              </span>
              <span className="truncate font-mono text-[10px] font-medium text-[#6E6E73]">
                {user.role}
              </span>
            </div>
            <div className={`mt-2 text-sm font-bold ${roleConfig.accentText}`}>
              {roleConfig.title[lang]}
            </div>
            <div className="text-[11px] font-medium text-[#6E6E73]">
              {roleConfig.scopeSubtitle[lang]}
            </div>
          </div>
        )}

        {/* Role-Scoped Navigation Groups */}
        <nav aria-label="Role navigation" className="space-y-4 pt-1">
          {primaryTabs.length > 0 && (
            <div className="space-y-1">
              {!isCollapsed && (
                <div className="px-3 text-[10px] font-bold tracking-wide text-[#9CA3AF]">
                  {roleConfig.sectionTitles.pedagogy[lang]}
                </div>
              )}
              <div className="space-y-1">{primaryTabs.map(renderNavItem)}</div>
            </div>
          )}

          {secondaryTabs.length > 0 && (
            <div className="space-y-1">
              {!isCollapsed && (
                <div className="px-3 text-[10px] font-bold tracking-wide text-[#9CA3AF]">
                  {roleConfig.sectionTitles.governance[lang]}
                </div>
              )}
              <div className="space-y-1">{secondaryTabs.map(renderNavItem)}</div>
            </div>
          )}
        </nav>
      </div>

      {/* Bottom User Card + Language + Sign Out */}
      <div className={`space-y-3 border-t border-[#F0F0F5] ${isCollapsed ? 'px-2.5 py-4' : 'p-4'}`}>
        {isCollapsed ? (
          <div className="flex flex-col items-center gap-2.5">
            <div
              title={`${user.nom_complet} (${user.email || user.role})`}
              className={`flex h-9 w-9 items-center justify-center rounded-xl font-mono text-xs font-bold text-white ${roleConfig.avatarBg}`}
            >
              {getInitials(user.nom_complet)}
            </div>
            <button
              type="button"
              onClick={onLogout}
              title={LOGOUT_LABEL[lang]}
              aria-label={LOGOUT_LABEL[lang]}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl bg-[#FDECEB] text-[#DC220B] transition-colors hover:bg-[#FAD4D1]"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2.5 rounded-2xl bg-[#FBFBFD] p-2.5">
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-mono text-xs font-bold text-white ${roleConfig.avatarBg}`}
              >
                {getInitials(user.nom_complet)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-bold text-[#1D1D1F]">{user.nom_complet}</div>
                <div className="truncate font-mono text-[10px] text-[#6E6E73]">
                  {user.email || user.matricule || user.role}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <LanguageSwitcher compact />
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#FDECEB] px-3 py-1.5 text-xs font-semibold text-[#DC220B] transition-colors hover:bg-[#FAD4D1]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{LOGOUT_LABEL[lang]}</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function RoleSidebar(props: RoleSidebarProps) {
  const { lang } = useLanguage();
  const [collapsed, setCollapsed] = useState(false);
  const toggleLabel = collapsed
    ? COLLAPSE_LABEL[lang].expand
    : COLLAPSE_LABEL[lang].collapse;

  return (
    <>
      {/* Desktop Sticky Collapsible Role Sidebar */}
      <aside
        className={`hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:shrink-0 lg:flex-col lg:border-e lg:border-[#E5E5EA] lg:bg-white transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] print:hidden ${
          collapsed ? 'lg:w-[80px]' : 'lg:w-72'
        }`}
      >
        <button
          type="button"
          onClick={() => setCollapsed((prev) => !prev)}
          aria-label={toggleLabel}
          title={toggleLabel}
          className="absolute top-5 -end-3.5 z-20 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-[#E5E5EA] bg-white text-[#6E6E73] shadow-xs transition-colors hover:bg-[#F5F5F7] hover:text-[#1D1D1F]"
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
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-e border-[#E5E5EA] bg-white shadow-2xl">
            <SidebarContent {...props} isMobileDrawer={true} collapsed={false} />
          </aside>
        </div>
      )}
    </>
  );
}
