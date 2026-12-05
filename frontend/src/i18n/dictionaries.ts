export type Lang = 'ar' | 'fr' | 'en';

export type DemoPreset = 'N1' | 'N1_MATH' | 'A2' | 'A1_G1' | 'A1_G2' | 'A3' | 'R2' | 'N2' | 'N3';

export type PortalTabId =
  | 'timetable'
  | 'rooms'
  | 'structure'
  | 'attendance'
  | 'resources'
  | 'progres'
  | 'audit'
  | 'adminLog'
  | 'delegation'
  | 'wishes'
  | 'dashboards'
  | 'supervision'
  | 'cv';

export interface Dictionary {
  meta: {
    title: string;
    description: string;
  };
  brand: {
    name: string;
    university: string;
    facultyTag: string;
    eyebrow: string;
  };
  nav: {
    modules: string;
    integrations: string;
    university: string;
    architecture: string;
    portalCta: string;
    backToHome: string;
  };
  hero: {
    eyebrowModule: string;
    availableInPrefix: string;
    headlineStart: string;
    headlineAccent: string;
    rotatingWords: [string, string, string, string];
    subtitle: string;
    primaryCta: string;
    secondaryCta: string;
    faculties: {
      heading: string;
      items: {
        tech: string;
        law: string;
        letters: string;
        sciences: string;
        medicine: string;
        earth: string;
      };
    };
    previewTabs: {
      m1: {
        pill: string;
        badge: string;
        icsHint: string;
        conflictRow: string;
        conflictStatus: string;
        resolvedRow: string;
        resolvedStatus: string;
      };
      m2: {
        pill: string;
        badge: string;
      };
      m3: {
        pill: string;
        badge: string;
        allowedFile: string;
        allowedStatus: string;
        deniedFile: string;
        deniedStatus: string;
        expiryNote: string;
      };
    };
    mockup: {
      cohortPill: string;
      liveStatus: string;
      sessionLabel: string;
      courseTitle: string;
      roomMeta: string;
      qrLabel: string;
      qrCycleHint: string;
      conflictsBadge: string;
      progresBadge: string;
      signatureLabel: string;
    };
  };
  integrations: {
    eyebrow: string;
    title: string;
    subtitle: string;
    items: {
      progres: { name: string; tag: string; desc: string };
      r13: { name: string; tag: string; desc: string };
      supabase: { name: string; tag: string; desc: string };
      ics: { name: string; tag: string; desc: string };
      openapi: { name: string; tag: string; desc: string };
      docker: { name: string; tag: string; desc: string };
      qrPwa: { name: string; tag: string; desc: string };
    };
  };
  bento: {
    eyebrow: string;
    title: string;
    subtitle: string;
    m1: {
      tag: string;
      title: string;
      description: string;
      conflictPill: string;
      degradedPill: string;
      slotConflictLabel: string;
      slotResolvedLabel: string;
      modeGuardBtn: string;
      modeDegradedBtn: string;
      degradedNotice: string;
    };
    m2: {
      tag: string;
      title: string;
      description: string;
      countdownLabel: string;
      tokenLabel: string;
      antiProxyBadge: string;
    };
    m3: {
      tag: string;
      title: string;
      description: string;
      allowedRow: string;
      allowedBadge: string;
      deniedRow: string;
      deniedBadge: string;
      cohortG1Btn: string;
      cohortG2Btn: string;
      crossAccessBlocked: string;
    };
    m4: {
      tag: string;
      title: string;
      description: string;
      readOnlyPill: string;
      filterAll: string;
      filterGreen: string;
      filterOrange: string;
      filterRed: string;
      events: {
        greenTitle: string;
        greenMeta: string;
        orangeTitle: string;
        orangeMeta: string;
        redTitle: string;
        redMeta: string;
      };
    };
  };
  rolePortals: {
    title: string;
    subtitle: string;
    enterCta: string;
    cards: {
      student: { title: string; description: string };
      teacher: { title: string; description: string };
      admin: { title: string; description: string };
    };
  };
  footer: {
    statusOperational: string;
    academicCycle: string;
    puiTag: string;
    description: string;
    copyright: string;
    columns: {
      ubma: {
        heading: string;
        officialSite: string;
        fsi: string;
        csDept: string;
        mathDept: string;
        centralLibrary: string;
        moodle: string;
      };
      integrations: {
        heading: string;
        progres: string;
        r13: string;
        supabase: string;
        swagger: string;
        exclusions: string;
      };
      modules: {
        heading: string;
        m1: string;
        m2: string;
        m3: string;
        w3: string;
      };
      contact: {
        heading: string;
        address: string;
        email: string;
        phone: string;
        hours: string;
      };
    };
  };
  portal: {
    title: string;
    subtitle: string;
    activeSessionBadge: string;
    degradedBannerTitle: string;
    degradedBannerDesc: string;
    progresOfflineTitle: string;
    progresOfflineDesc: string;
    tabs: Record<PortalTabId, string>;
    roles: Record<
      DemoPreset,
      {
        code: DemoPreset;
        label: string;
        title: string;
        userName: string;
        department: string;
        group?: string;
        summary: string;
      }
    >;
    m1View: {
      heading: string;
      subheading: string;
      simulateConflictBtn: string;
      resetCheckBtn: string;
      conflictDetected: string;
      conflictClear: string;
      columns: {
        time: string;
        course: string;
        room: string;
        group: string;
        status: string;
      };
      statusConfirmed: string;
      statusCached: string;
      statusBlocked: string;
    };
    m2View: {
      heading: string;
      subheading: string;
      rotatingTokenLabel: string;
      nextRotationLabel: string;
      teacherScanHint: string;
      studentScanBtn: string;
      studentCheckedIn: string;
      absentThresholdNote: string;
      presentCount: string;
    };
    m3View: {
      heading: string;
      subheading: string;
      requestUrlBtn: string;
      testForbiddenBtn: string;
      signedUrlActive: string;
      forbiddenMessage: string;
      expiresIn: string;
    };
    progresView: {
      heading: string;
      subheading: string;
      lockBadge: string;
      cachedBadge: string;
      syncTimestamp: string;
      matriculeLabel: string;
      averageLabel: string;
      creditsLabel: string;
      statusLabel: string;
      enrolledStatus: string;
    };
    auditView: {
      heading: string;
      subheading: string;
      timelineTitle: string;
      exclusionsTitle: string;
      severityValid: string;
      severityWarning: string;
      severityAlert: string;
      exclusionCleared: string;
      exclusionThreshold: string;
    };
    demoBar: {
      roleLabel: string;
      chaosLabel: string;
      r13Toggle: string;
      progresToggle: string;
      apiLive: string;
      apiLocalFallback: string;
      switching: string;
    };
  };
}

export const dictionaries: Record<Lang, Dictionary> = {
  ar: {
    meta: {
      title: 'إطار | Ittar — البوابة البيداغوجية الذكية · جامعة باجي مختار عنابة',
      description:
        'منصة إطار للتنسيق البيداغوجي الذكي، منع تعارض الجداول، الحضور بالرمز الموقّت، وحماية الموارد في جامعة باجي مختار - عنابة.',
    },
    brand: {
      name: 'إطار | Ittar',
      university: 'جامعة باجي مختار - عنابة',
      facultyTag: 'كلية العلوم · قسم الإعلام الآلي',
      eyebrow: 'UBMA · PUI R2 PÉDAGOGIE',
    },
    nav: {
      modules: 'المزايا',
      integrations: 'الخدمات',
      university: 'الجامعة',
      architecture: 'الموثوقية',
      portalCta: 'دخول البوابة',
      backToHome: 'الواجهة الرئيسية',
    },
    hero: {
      eyebrowModule: 'جامعة باجي مختار - عنابة',
      availableInPrefix: 'بوابة واحدة تؤطّر المسار الجامعي في',
      headlineStart: 'بوابة واحدة تؤطّر المسار الجامعي في',
      headlineAccent: 'كل كليات الجامعة.',
      rotatingWords: [
        'جداول واضحة بلا تداخل.',
        'حضور سريع داخل القاعة.',
        'دروس منظمة لطلبتها فقط.',
        'متابعة شفافة للمسار.',
      ],
      subtitle:
        'تجمع منصة إطار الجداول الدراسية، تسجيل الحضور السريع داخل القاعة، مشاركة المحاضرات بأمان، ومتابعة الغيابات والتبريرات في مكان واحد مريح وواضح لكل طالب وأستاذ.',
      primaryCta: 'دخول البوابة',
      secondaryCta: 'اكتشف المزايا',
      faculties: {
        heading: 'ترحّب منصة إطار وتحتضن جميع كليات الجامعة',
        items: {
          tech: 'كلية التكنولوجيا',
          law: 'كلية الحقوق والعلوم السياسية',
          letters: 'كلية الآداب والعلوم الإنسانية والاجتماعية',
          sciences: 'كلية العلوم',
          medicine: 'كلية الطب',
          earth: 'كلية علوم الأرض',
        },
      },
      previewTabs: {
        m1: {
          pill: 'الجداول',
          badge: 'تصدير للتقويم',
          icsHint: 'حفظ مباشر في تقويم الهاتف',
          conflictRow: 'الأحد 08:30 · المدرج B',
          conflictStatus: 'مؤكد',
          resolvedRow: 'الإثنين 10:15 · القاعة 04',
          resolvedStatus: 'متاح',
        },
        m2: {
          pill: 'الحضور',
          badge: 'مباشر',
        },
        m3: {
          pill: 'الدروس',
          badge: 'خاص بالطلبة',
          allowedFile: 'محاضرة الأسبوع الرابع',
          allowedStatus: 'متاح للتحميل',
          deniedFile: 'محتوى خاص بفوج آخر',
          deniedStatus: 'محمي',
          expiryNote: 'مخصص للطلبة المسجلين في المقياس فقط',
        },
      },
      mockup: {
        cohortPill: 'جامعة عنابة',
        liveStatus: 'متاح',
        sessionLabel: 'حصة اليوم',
        courseTitle: 'الخوارزميات وهياكل المعطيات',
        roomMeta: 'المدرج B · الفوج 01',
        qrLabel: 'تسجيل الحضور',
        qrCycleHint: 'مسح فوري داخل القاعة',
        conflictsBadge: 'جدول منظم بلا تداخل',
        progresBadge: 'PROGRES · للعرض فقط',
        signatureLabel: 'موثوق',
      },
    },
    integrations: {
      eyebrow: 'منظومة التكامل المؤسساتي',
      title: 'متصل بالأنظمة الجامعية والمعايير المفتوحة.',
      subtitle:
        'بنية معيارية تربط بوابة PROGRES وسجل القاعات R13 والتخزين المشفر في طبقة تنسيق واحدة صامدة.',
      items: {
        progres: {
          name: 'PROGRES',
          tag: 'HTTPS · READ-ONLY',
          desc: 'مرآة قراءة فقط لبيانات التسجيل والمعدلات دون المساس بالقاعدة المركزية.',
        },
        r13: {
          name: 'R13 القاعات',
          tag: 'REST · CACHE FALLBACK',
          desc: 'ربط سجل القاعات والمدرجات مع تحوّل فوري للمخبأ الموقّع عند الانقطاع.',
        },
        supabase: {
          name: 'Supabase',
          tag: 'S3 · 60S SIGNED URL',
          desc: 'تخزين خاص للمحاضرات بروابط موقّعة صالحة لـ 60 ثانية وعزل صارم للأفواج.',
        },
        ics: {
          name: 'Apple Calendar .ics',
          tag: 'RFC 5545 · .ICS',
          desc: 'تصدير رسمي للجداول الزمنية متوافق مع تقويم Apple وGoogle وOutlook.',
        },
        openapi: {
          name: 'Swagger / OpenAPI',
          tag: 'OPENAPI 3.0 SPEC',
          desc: 'عقود واجهات برمجية موثّقة وقابلة للاختبار الحي عبر بوابة المطورين.',
        },
        docker: {
          name: 'Docker',
          tag: 'COMPOSE · ISOLATED',
          desc: 'نشر حاويات معزولة وقابلة للتكرار عبر الخوادم الجامعية المحلية.',
        },
        qrPwa: {
          name: 'Mobile QR PWA',
          tag: 'HMAC-SHA256 · 20S',
          desc: 'واجهة مسح متجاوبة تعمل بالرمز الدوّار كل 20 ثانية لمنع مشاركة اللقطات.',
        },
      },
    },
    bento: {
      eyebrow: 'المزايا',
      title: 'نظام متكامل، ميزات متطورة',
      subtitle:
        'استفد من تجربة واضحة ومنظمة لتسيير الجداول، متابعة الحضور، وحماية دروسك ومراجعك الجامعية.',
      m1: {
        tag: 'الجداول',
        title: 'الجدولة الذكية للحصص',
        description:
          'تنظيم دقيق للحصص والقاعات والأفواج بلا تداخل، مع حفظ الجدول مباشرة في تقويم هاتفك.',
        conflictPill: 'منسّق',
        degradedPill: 'جاهز للحفظ',
        slotConflictLabel: 'الإثنين 10:15 · القاعة 04 — الفوج 01',
        slotResolvedLabel: 'الأحد 08:30 · المدرج B — الفوج 01',
        modeGuardBtn: 'تنظيم تلقائي',
        modeDegradedBtn: 'حفظ الجدول',
        degradedNotice: 'جدولك محدّث ومؤمّن دائماً.',
      },
      m2: {
        tag: 'الحضور',
        title: 'حضور سريع بالـ QR',
        description: 'تسجيل الحضور داخل القاعة في ثوانٍ عبر رمز متجدد.',
        countdownLabel: 'متجدد تلقائياً',
        tokenLabel: 'مسح سريع',
        antiProxyBadge: 'حضور موثوق',
      },
      m3: {
        tag: 'الدروس',
        title: 'خصوصية الدروس والمراجع',
        description:
          'محاضرات ومطبوعات كل مقياس منظمة ومحدّثة، ومتاحة لطلبته المسجلين فقط دون غيرهم.',
        allowedRow: 'محاضرة 01 : مقدمة المقياس · متاح لك',
        allowedBadge: 'تحميل',
        deniedRow: 'ملفات مقاييس أخرى · مخصصة لطلبتها',
        deniedBadge: 'خاص',
        cohortG1Btn: 'الفوج 1',
        cohortG2Btn: 'الفوج 2',
        crossAccessBlocked: 'يظهر لكل طالب ما يخص مقاييسه فقط.',
      },
      m4: {
        tag: 'المتابعة',
        title: 'المتابعة والربط مع PROGRES',
        description:
          'اطّلع على نقاطك الرسمية من PROGRES وتابع طلبات تبرير الغياب خطوة بخطوة بكل شفافية.',
        readOnlyPill: '100%',
        filterAll: 'الكل',
        filterGreen: 'مقبول',
        filterOrange: 'قيد المراجعة',
        filterRed: 'تنبيه',
        events: {
          greenTitle: 'تم نشر الجدول الأسبوعي بنجاح',
          greenMeta: 'القسم · محدّث',
          orangeTitle: 'طلب تبرير الغياب قيد المراجعة',
          orangeMeta: 'الإدارة · بانتظار القرار',
          redTitle: 'تنبيه بالاقتراب من حد الغياب',
          redMeta: 'المتابعة · يرجى الاطلاع',
        },
      },
    },
    rolePortals: {
      title: 'بوابة واحدة، وصول مخصص',
      subtitle:
        'اختر مسارك للبدء. تم تصميم كل واجهة لتوفير الأدوات والمعلومات الدقيقة التي تحتاجها لدورك في الجامعة.',
      enterCta: 'دخول للبوابة',
      cards: {
        student: {
          title: 'بوابة الطالب',
          description:
            'تصفح جدولك الدراسي، سجّل حضورك بمسح سريع داخل القاعة، وحمّل دروس مقاييسك وتابع نقاطك بسهولة.',
        },
        teacher: {
          title: 'بوابة الأستاذ',
          description:
            'تابع حصصك الأسبوعية، شغّل رمز الحضور المتجدد في القاعة، وشارك المحاضرات والمراجع مع طلبتك.',
        },
        admin: {
          title: 'بوابة الإدارة',
          description:
            'تنظيم شامل للجداول والقاعات، معالجة تبريرات الغياب، ومتابعة دقيقة للقرارات البيداغوجية.',
        },
      },
    },
    footer: {
      statusOperational: 'المنصة متاحة وتعمل بسلاسة',
      academicCycle: 'الموسم الجامعي 2026 / 2027',
      puiTag: 'منصة إطار · جامعة باجي مختار عنابة',
      description:
        'منصة التأطير الجامعي لجامعة باجي مختار - عنابة: جداول واضحة، حضور ميسّر، ومتابعة شفافة لجميع الكليات.',
      copyright: '© 2026 جامعة باجي مختار - عنابة · إطار · جميع الحقوق محفوظة.',
      columns: {
        ubma: {
          heading: 'الجامعة والكليات',
          officialSite: 'الموقع الرسمي للجامعة',
          fsi: 'كلية التكنولوجيا',
          csDept: 'كلية الحقوق والعلوم السياسية',
          mathDept: 'كلية الآداب والعلوم الإنسانية',
          centralLibrary: 'كلية العلوم',
          moodle: 'منصة التعليم عن بعد Moodle',
        },
        integrations: {
          heading: 'الخدمات الطلابية',
          progres: 'بوابة PROGRES',
          r13: 'المكتبة الجامعية المركزية',
          supabase: 'بوابة الطالب',
          swagger: 'دليل المنصة',
          exclusions: 'الدخول إلى بوابة إطار',
        },
        modules: {
          heading: 'المزايا',
          m1: 'الجداول الزمنية والتقويم',
          m2: 'تسجيل الحضور السريع',
          m3: 'مكتبة الدروس والملفات',
          w3: 'متابعة التبريرات والغيابات',
        },
        contact: {
          heading: 'التواصل والموقع',
          address: 'القطب الجامعي سيدي عمار، ص.ب 12 عنابة 23000',
          email: 'contact@univ-annaba.dz',
          phone: '+213 (0) 38 57 02 05',
          hours: 'الأحد – الخميس · 08:00 – 16:30',
        },
      },
    },
    portal: {
      title: 'مساحة العمل البيداغوجية',
      subtitle: 'واجهة موحّدة تتكيّف تلقائياً حسب الصلاحية النشطة',
      activeSessionBadge: 'جلسة محمية',
      degradedBannerTitle: 'الوضع التدهوري نشط (Mode Dégradé · R13 غير متصل)',
      degradedBannerDesc:
        'تعذر الوصول إلى سجل القاعات الخارجي R13. يتم الاعتماد على النسخة المخبّأة الموقّعة لضمان استمرار الجداول والحضور دون انقطاع.',
      progresOfflineTitle: 'اتصال PROGRES في وضع المخبأ المؤقت',
      progresOfflineDesc:
        'تم عرض آخر لقطة موثّقة للقراءة فقط إلى حين عودة بوابة PROGRES.',
      tabs: {
        timetable: 'الجداول (M1)',
        rooms: 'القاعات والمدرجات',
        structure: 'الهيكلة البيداغوجية',
        attendance: 'الحضور والـ QR (M2)',
        resources: 'الموارد المحمية (M3)',
        progres: 'PROGRES قراءة فقط',
        audit: 'الإقصاء والتدقيق',
        adminLog: 'سجل التدقيق الإداري',
        delegation: 'تفويض الصلاحيات R2',
        wishes: 'بطاقة الرغبات والأعباء (M0)',
        dashboards: 'القيادة والإصدارات (M5/M6)',
        supervision: 'تأطير المذكرات',
        cv: 'السيرة الأكاديمية وORCID',
      },
      roles: {
        N1: {
          code: 'N1',
          label: 'إدارة القسم (N1)',
          title: 'رئيس القسم / المسؤول البيداغوجي',
          userName: 'د. كريم منصوري',
          department: 'قسم الإعلام الآلي · L3',
          summary: 'إدارة الجداول ومنع التعارض، مراقبة PROGRES وسجل التدقيق الشامل.',
        },
        N1_MATH: {
          code: 'N1_MATH',
          label: 'رئيس قسم الرياضيات',
          title: 'رئيس قسم الرياضيات (عزل الأقسام)',
          userName: 'د. سليم قشي',
          department: 'قسم الرياضيات · L3',
          summary: 'إدارة جداول وأعباء قسم الرياضيات بشكل معزول عن الإعلام الآلي.',
        },
        A2: {
          code: 'A2',
          label: 'أستاذ (A2)',
          title: 'أستاذ محاضر — أنظمة موزعة',
          userName: 'أ. سلمى بن علي',
          department: 'قسم الإعلام الآلي · L3',
          summary: 'إطلاق جلسات QR الدوّار كل 20 ثانية ونشر الموارد المقيّدة بالأفواج.',
        },
        A1_G1: {
          code: 'A1_G1',
          label: 'طالب G1',
          title: 'طالب مسجل · الفوج الأول',
          userName: 'ياسين بوضياف',
          department: 'L3 إعلام آلي',
          group: 'G1',
          summary: 'الاطلاع على جدول G1، تسجيل الحضور بالمسح السريع، وتحميل ملفات G1 فقط.',
        },
        A1_G2: {
          code: 'A1_G2',
          label: 'طالب G2',
          title: 'طالب مسجل · الفوج الثاني',
          userName: 'مريم قاسمي',
          department: 'L3 إعلام آلي',
          group: 'G2',
          summary: 'جدول G2، متابعة رصيد الغيابات (عتبة التنبيه)، والوصول لموارد G2.',
        },
        A3: {
          code: 'A3',
          label: 'إدارة (A3)',
          title: 'عون مصلحة التدريس ATS',
          userName: 'نادية بلقاسم',
          department: 'مصلحة التدريس · UBMA',
          summary: 'الاطلاع على جداول التوقيت وحالة القاعات.',
        },
        R2: {
          code: 'R2',
          label: 'نائب العميد (R2)',
          title: 'نائب العميد المكلف بالبيداغوجيا',
          userName: 'د. كمال بوزيد',
          department: 'النيابة البيداغوجية · UBMA',
          summary: 'يبدأ بصفر صلاحيات — تتفعّل صلاحياته فقط بما يفوضه له العميد N2 مع تتبّع كامل.',
        },
        N2: {
          code: 'N2',
          label: 'العميد (N2)',
          title: 'عميد الكلية / المتابعة البيداغوجية',
          userName: 'أ. نادية زروقي',
          department: 'عمادة الكلية · UBMA',
          summary: 'توزيع القاعات، لوحة مقارنة الأقسام، وتأكيد قرارات الإقصاء.',
        },
        N3: {
          code: 'N3',
          label: 'رئاسة الجامعة (N3)',
          title: 'رئاسة الجامعة — الرقابة المركزية',
          userName: 'أ.د. عبد الحق بن عمر',
          department: 'رئاسة الجامعة · UBMA',
          summary: 'التقويم الجامعي الموحد ومؤشرات الكليات الثماني.',
        },
      },
      m1View: {
        heading: 'الجدول البيداغوجي وحارس التعارض (409)',
        subheading: 'التحقق الآلي من القاعات والأساتذة والأفواج قبل أي تعديل.',
        simulateConflictBtn: 'محاكاة حجز متعارض (409)',
        resetCheckBtn: 'إعادة الضبط',
        conflictDetected: 'HTTP 409 Conflict — القاعة S12 محجوزة للفوج G2 في نفس التوقيت.',
        conflictClear: 'لا توجد تعارضات مسجلة في البرمجة الحالية.',
        columns: {
          time: 'التوقيت',
          course: 'المقياس',
          room: 'القاعة',
          group: 'الفوج',
          status: 'الحالة',
        },
        statusConfirmed: 'مؤكّد',
        statusCached: 'مخبأ R13',
        statusBlocked: 'مرفوض 409',
      },
      m2View: {
        heading: 'الحضور اللحظي بالـ QR الدوّار (20 ثانية)',
        subheading: 'تحقق بتوقيع HMAC-SHA256 متجدد لمنع الغش وحساب عتبة الغياب.',
        rotatingTokenLabel: 'الرمز الدوّار الحالي',
        nextRotationLabel: 'الدورة القادمة',
        teacherScanHint: 'اعرض الرمز على شاشة المدرج؛ ينتهي مفعول كل لقطة خلال 20 ثانية.',
        studentScanBtn: 'مسح وتسجيل الحضور الآن',
        studentCheckedIn: 'تم توثيق حضورك بالختم الزمني المشفر.',
        absentThresholdNote: 'تنبيه: تم تسجيل غيابين في الأعمال الموجهة (الحد الأقصى 3).',
        presentCount: 'الحضور المؤكّد في الجلسة',
      },
      m3View: {
        heading: 'مستودع الموارد البيداغوجية المحمية',
        subheading: 'روابط تحميل موقّعة صالحة لـ 60 ثانية مع عزل صارم بين الأفواج.',
        requestUrlBtn: 'توليد رابط موقّع (60ث)',
        testForbiddenBtn: 'اختبار وصول مخالف (403)',
        signedUrlActive: '200 OK — تم توليد رابط موقّع مؤقت صالح لـ 60 ثانية.',
        forbiddenMessage: '403 Forbidden — هذا المورد مقيد بفوج آخر ولا تملك صلاحية تنزيله.',
        expiresIn: 'ينتهي خلال',
      },
      progresView: {
        heading: 'مرآة PROGRES للقراءة فقط',
        subheading: 'بيانات الحالة الأكاديمية المستوردة دون صلاحية كتابة (Read-Only Lock).',
        lockBadge: 'قراءة فقط · Zero-Write',
        cachedBadge: 'وضع المخبأ · PROGRES غير متصل',
        syncTimestamp: 'آخر مزامنة موثقة',
        matriculeLabel: 'رقم التسجيل',
        averageLabel: 'المعدل السداسي',
        creditsLabel: 'الأرصدة المكتسبة',
        statusLabel: 'الوضعية',
        enrolledStatus: 'مسجّل منتظم',
      },
      auditView: {
        heading: 'لوحة الإقصاء وسجل التدقيق الثلاثي',
        subheading: 'رصد حالات تجاوز الغيابات وتوثيق أحداث البنية التحتية.',
        timelineTitle: 'سجل الأحداث الموثق',
        exclusionsTitle: 'ملفات عتبة الغياب والإقصاء',
        severityValid: 'سليم',
        severityWarning: 'تحذير / تدهور',
        severityAlert: 'تنبيه إقصاء',
        exclusionCleared: 'وضعية منتظمة (1/3 غياب)',
        exclusionThreshold: 'عتبة الإقصاء (3/3 غياب غير مبرر)',
      },
      demoBar: {
        roleLabel: 'تبديل الدور التجريبي',
        chaosLabel: 'محاكاة الأعطال (Chaos)',
        r13Toggle: 'تعطيل R13',
        progresToggle: 'تعطيل PROGRES',
        apiLive: 'API متصل',
        apiLocalFallback: 'وضع محلي (API غير متصل)',
        switching: 'جاري التبديل...',
      },
    },
  },
  fr: {
    meta: {
      title: 'إطار | Ittar — Orchestration Pédagogique · Université Badji Mokhtar Annaba',
      description:
        'Plateforme Ittar de coordination pédagogique sans conflit, présence par QR rotatif 20s et ressources signées à l’Université Badji Mokhtar - Annaba.',
    },
    brand: {
      name: 'إطار | Ittar',
      university: 'Université Badji Mokhtar - Annaba',
      facultyTag: 'Faculté des Sciences · Département Informatique',
      eyebrow: 'UBMA · PUI R2 PÉDAGOGIE',
    },
    nav: {
      modules: 'Avantages',
      integrations: 'Services',
      university: 'Université',
      architecture: 'Suivi',
      portalCta: 'Ouvrir le Portail',
      backToHome: 'Accueil',
    },
    hero: {
      eyebrowModule: 'Université Badji Mokhtar - Annaba',
      availableInPrefix: 'Votre parcours universitaire unifié à la',
      headlineStart: 'Votre parcours universitaire unifié à la',
      headlineAccent: 'toutes les facultés.',
      rotatingWords: [
        'des emplois du temps clairs.',
        'une présence rapide en salle.',
        'des cours réservés aux inscrits.',
        'un suivi transparent.',
      ],
      subtitle:
        'Ittar réunit la planification des séances, l’émargement rapide en salle, le partage sécurisé des cours et le suivi des justificatifs dans un espace clair pour chaque étudiant et enseignant.',
      primaryCta: 'Ouvrir le Portail',
      secondaryCta: 'Découvrir les avantages',
      faculties: {
        heading: 'Ittar accueille et accompagne chaque faculté de l’université',
        items: {
          tech: 'Faculté de Technologie',
          law: 'Faculté de Droit et des Sciences Politiques',
          letters: 'Faculté des Lettres, Sciences Humaines et Sociales',
          sciences: 'Faculté des Sciences',
          medicine: 'Faculté de Médecine',
          earth: 'Faculté des Sciences de la Terre',
        },
      },
      previewTabs: {
        m1: {
          pill: 'Planning',
          badge: 'Calendrier prêt',
          icsHint: 'Ajout direct au calendrier du téléphone',
          conflictRow: 'Dimanche 08:30 · Amphi B',
          conflictStatus: 'Confirmé',
          resolvedRow: 'Lundi 10:15 · Salle 04',
          resolvedStatus: 'Disponible',
        },
        m2: {
          pill: 'Présence',
          badge: 'En direct',
        },
        m3: {
          pill: 'Cours',
          badge: 'Privé',
          allowedFile: 'Cours semaine 04',
          allowedStatus: 'Disponible',
          deniedFile: 'Contenu d’un autre groupe',
          deniedStatus: 'Protégé',
          expiryNote: 'Réservé aux étudiants inscrits au module',
        },
      },
      mockup: {
        cohortPill: 'UBMA Annaba',
        liveStatus: 'Disponible',
        sessionLabel: 'Séance du jour',
        courseTitle: 'Algorithmique et Structures de Données',
        roomMeta: 'Amphi B · Groupe 01',
        qrLabel: 'Présence en salle',
        qrCycleHint: 'Scan rapide',
        conflictsBadge: 'Planning sans chevauchement',
        progresBadge: 'PROGRES · Lecture seule',
        signatureLabel: 'Vérifié',
      },
    },
    integrations: {
      eyebrow: 'Écosystème & Standards Ouverts',
      title: 'Connecté aux registres universitaires et protocoles modernes.',
      subtitle:
        'Une couche d’orchestration résiliente reliant PROGRES, le registre des salles R13 et le stockage chiffré sans altérer l’existant.',
      items: {
        progres: {
          name: 'PROGRES',
          tag: 'HTTPS · LECTURE SEULE',
          desc: 'Synchronisation non destructive des inscriptions et moyennes étudiantes.',
        },
        r13: {
          name: 'Registre R13',
          tag: 'REST · CACHE FALLBACK',
          desc: 'Vérification des salles avec bascule immédiate sur cache signé en panne.',
        },
        supabase: {
          name: 'Supabase',
          tag: 'S3 · URL SIGNÉE 60S',
          desc: 'Stockage privé des supports pédagogiques avec isolation stricte par groupe.',
        },
        ics: {
          name: 'Apple Calendar .ics',
          tag: 'RFC 5545 · .ICS',
          desc: 'Export standardisé des emplois du temps vers Apple, Google et Outlook.',
        },
        openapi: {
          name: 'Swagger / OpenAPI',
          tag: 'OPENAPI 3.0 SPEC',
          desc: 'Contrats d’API typés et documentation interactive prête pour l’audit.',
        },
        docker: {
          name: 'Docker',
          tag: 'COMPOSE · ISOLÉ',
          desc: 'Déploiement reproductible en conteneurs sur l’infrastructure du campus.',
        },
        qrPwa: {
          name: 'Mobile QR PWA',
          tag: 'HMAC-SHA256 · 20S',
          desc: 'Émargement mobile ultra-rapide par jeton cryptographique rotatif 20s.',
        },
      },
    },
    bento: {
      eyebrow: 'Avantages',
      title: 'Un système intégré, des atouts clairs',
      subtitle:
        'Profitez d’une interface épurée pour organiser les emplois du temps, suivre la présence et protéger vos cours.',
      m1: {
        tag: 'Planning',
        title: 'Planification intelligente des séances',
        description:
          'Organisation précise des cours, salles et groupes sans chevauchement, synchronisable avec votre calendrier.',
        conflictPill: 'Validé',
        degradedPill: 'Synchronisé',
        slotConflictLabel: 'Lundi 10:15 · Salle 04 — Groupe 01',
        slotResolvedLabel: 'Dimanche 08:30 · Amphi B — Groupe 01',
        modeGuardBtn: 'Organisation',
        modeDegradedBtn: 'Calendrier',
        degradedNotice: 'Votre emploi du temps reste accessible à tout moment.',
      },
      m2: {
        tag: 'Présence',
        title: 'Émargement rapide par QR',
        description: 'Validez votre présence en salle en quelques secondes.',
        countdownLabel: 'Renouvellement continu',
        tokenLabel: 'Scan rapide',
        antiProxyBadge: 'Présence fiable',
      },
      m3: {
        tag: 'Cours',
        title: 'Confidentialité des supports de cours',
        description:
          'Polycopiés et diaporamas classés par matière, toujours à jour et accessibles uniquement aux étudiants inscrits.',
        allowedRow: 'Cours 01 : Introduction au module',
        allowedBadge: 'Télécharger',
        deniedRow: 'Autres modules · Réservés aux inscrits',
        deniedBadge: 'Privé',
        cohortG1Btn: 'Groupe 1',
        cohortG2Btn: 'Groupe 2',
        crossAccessBlocked: 'Chaque étudiant accède uniquement à ses propres modules.',
      },
      m4: {
        tag: 'Suivi',
        title: 'Suivi et liaison avec PROGRES',
        description:
          'Consultez vos notes officielles PROGRES et suivez l’avancement de vos justificatifs d’absence en toute transparence.',
        readOnlyPill: '100%',
        filterAll: 'Tout',
        filterGreen: 'Validé',
        filterOrange: 'En attente',
        filterRed: 'Alerte',
        events: {
          greenTitle: 'Emploi du temps de la semaine publié',
          greenMeta: 'Département · À jour',
          orangeTitle: 'Justificatif d’absence en cours d’examen',
          orangeMeta: 'Administration · En attente',
          redTitle: 'Rappel de seuil d’absences',
          redMeta: 'Suivi · À consulter',
        },
      },
    },
    rolePortals: {
      title: 'Un seul portail, un accès dédié',
      subtitle:
        'Choisissez votre parcours pour commencer. Chaque espace réunit les outils essentiels à votre rôle universitaire.',
      enterCta: 'Accéder au portail',
      cards: {
        student: {
          title: 'Portail Étudiant',
          description:
            'Consultez votre emploi du temps, scannez votre présence en salle, téléchargez vos cours et suivez vos résultats.',
        },
        teacher: {
          title: 'Portail Enseignant',
          description:
            'Suivez vos séances hebdomadaires, activez le QR de présence en amphithéâtre et partagez vos supports.',
        },
        admin: {
          title: 'Portail Administration',
          description:
            'Gestion complète des emplois du temps et des salles, validation des justificatifs et suivi pédagogique.',
        },
      },
    },
    footer: {
      statusOperational: 'Plateforme disponible et fluide',
      academicCycle: 'Année universitaire 2026 / 2027',
      puiTag: 'Ittar · Université Badji Mokhtar - Annaba',
      description:
        'Plateforme d’encadrement pédagogique de l’Université Badji Mokhtar - Annaba pour toutes les facultés.',
      copyright: '© 2026 Université Badji Mokhtar - Annaba · إطار | Ittar · Tous droits réservés.',
      columns: {
        ubma: {
          heading: 'Université & Facultés',
          officialSite: 'Site officiel de l’Université',
          fsi: 'Faculté de Technologie',
          csDept: 'Faculté de Droit et Sciences Politiques',
          mathDept: 'Faculté des Lettres et Sciences Humaines',
          centralLibrary: 'Faculté des Sciences',
          moodle: 'Plateforme E-Learning Moodle',
        },
        integrations: {
          heading: 'Services Étudiants',
          progres: 'Portail PROGRES',
          r13: 'Bibliothèque Universitaire Centrale',
          supabase: 'Espace Étudiant',
          swagger: 'Guide de la plateforme',
          exclusions: 'Accéder au Portail Ittar',
        },
        modules: {
          heading: 'Fonctionnalités',
          m1: 'Emplois du temps & Calendrier',
          m2: 'Présence rapide en salle',
          m3: 'Bibliothèque des cours',
          w3: 'Suivi des justificatifs',
        },
        contact: {
          heading: 'Campus & Contact',
          address: 'Pôle Universitaire Sidi Amar, BP 12 Annaba 23000',
          email: 'contact@univ-annaba.dz',
          phone: '+213 (0) 38 57 02 05',
          hours: 'Dimanche – Jeudi · 08:00 – 16:30',
        },
      },
    },
    portal: {
      title: 'Espace de Travail Pédagogique',
      subtitle: 'Interface épurée adaptée dynamiquement au rôle actif',
      activeSessionBadge: 'Session vérifiée',
      degradedBannerTitle: 'Mode Dégradé actif (Registre R13 hors ligne)',
      degradedBannerDesc:
        'Le service externe des salles R13 est injoignable. Le portail fonctionne sur le cache local signé afin de préserver les emplois du temps et la prise de présence.',
      progresOfflineTitle: 'PROGRES en mode cache temporaire',
      progresOfflineDesc:
        'Dernier instantané certifié affiché en lecture seule jusqu’au rétablissement de PROGRES.',
      tabs: {
        timetable: 'Emploi du temps (M1)',
        rooms: 'Salles & Amphis',
        structure: 'Structure Pédagogique',
        attendance: 'Présence QR (M2)',
        resources: 'Ressources (M3)',
        progres: 'PROGRES Lecture Seule',
        audit: 'Exclusions & Audit',
        adminLog: 'Journal Admin (Log)',
        delegation: 'Délégation R2',
        wishes: 'Vœux & Charges (M0)',
        dashboards: 'Pilotage & Éditions (M5/M6)',
        supervision: 'Mémoires & Thèses',
        cv: 'CV Académique & ORCID',
      },
      roles: {
        N1: {
          code: 'N1',
          label: 'Chef Dép. (N1)',
          title: 'Chef de Département / Responsable Pédagogique',
          userName: 'Dr. Karim Mansouri',
          department: 'Informatique · L3',
          summary: 'Pilotage des emplois du temps, garde 409, PROGRES et audit complet.',
        },
        N1_MATH: {
          code: 'N1_MATH',
          label: 'Chef Math (N1)',
          title: 'Chef de Département Mathématiques (Isolation)',
          userName: 'Dr. Salim Gachi',
          department: 'Mathématiques · L3',
          summary: 'Gestion isolée du département Mathématiques (voeux, EDT, absences).',
        },
        A2: {
          code: 'A2',
          label: 'Enseignant (A2)',
          title: 'Enseignant — Systèmes Distribués',
          userName: 'Pr. Salma Benali',
          department: 'Informatique · L3',
          summary: 'Diffusion du QR rotatif 20s en séance et partage de supports ciblés.',
        },
        A1_G1: {
          code: 'A1_G1',
          label: 'Étudiant G1',
          title: 'Étudiant inscrit · Groupe G1',
          userName: 'Yacine Boudiaf',
          department: 'L3 Informatique',
          group: 'G1',
          summary: 'Emploi du temps G1, émargement rapide et supports autorisés pour G1.',
        },
        A1_G2: {
          code: 'A1_G2',
          label: 'Étudiant G2',
          title: 'Étudiant inscrit · Groupe G2',
          userName: 'Meriem Kacemi',
          department: 'L3 Informatique',
          group: 'G2',
          summary: 'Emploi du temps G2, suivi du seuil d’absence et ressources G2.',
        },
        A3: {
          code: 'A3',
          label: 'Scolarité (A3)',
          title: 'Personnel ATS — Scolarité',
          userName: 'Nadia Belkacem',
          department: 'Scolarité · UBMA',
          summary: 'Consultation des emplois du temps et état des salles.',
        },
        R2: {
          code: 'R2',
          label: 'Adjoint Pédagogie (R2)',
          title: 'Adjoint chargé de la pédagogie',
          userName: 'Dr. Kamel Bouzid',
          department: 'Adjoint Pédagogie · UBMA',
          summary: 'Démarre avec 0 permission — droits activés uniquement par délégation du Doyen N2 avec traçabilité.',
        },
        N2: {
          code: 'N2',
          label: 'Doyen (N2)',
          title: 'Doyen / Vice-Doyen de la Faculté',
          userName: 'Mme Nadia Zerrouki',
          department: 'Décanat · UBMA',
          summary: 'Attribution des salles, tableau de bord facultaire et exclusions.',
        },
        N3: {
          code: 'N3',
          label: 'Rectorat (N3)',
          title: 'Rectorat — Supervision Centrale',
          userName: 'Pr. Abdelhak Benomar',
          department: 'Rectorat · UBMA',
          summary: 'Calendrier universitaire global et indicateurs des 8 facultés.',
        },
      },
      m1View: {
        heading: 'Emploi du temps & Garde anti-conflit (409)',
        subheading: 'Validation stricte des salles, enseignants et groupes avant écriture.',
        simulateConflictBtn: 'Simuler une collision (409)',
        resetCheckBtn: 'Réinitialiser',
        conflictDetected: 'HTTP 409 Conflict — La salle S12 est déjà attribuée au groupe G2 sur ce créneau.',
        conflictClear: 'Aucun conflit détecté sur le planning actif.',
        columns: {
          time: 'Horaire',
          course: 'Matière',
          room: 'Salle',
          group: 'Groupe',
          status: 'Statut',
        },
        statusConfirmed: 'Confirmé',
        statusCached: 'Cache R13',
        statusBlocked: 'Bloqué 409',
      },
      m2View: {
        heading: 'Émargement par QR rotatif (20s)',
        subheading: 'Jeton HMAC-SHA256 renouvelé toutes les 20s pour prévenir la fraude.',
        rotatingTokenLabel: 'Jeton rotatif actif',
        nextRotationLabel: 'Prochain cycle',
        teacherScanHint: 'Projetez ce QR en amphi : chaque jeton expire automatiquement après 20s.',
        studentScanBtn: 'Scanner et valider ma présence',
        studentCheckedIn: 'Présence horodatée et signée enregistrée.',
        absentThresholdNote: 'Attention : 2 absences TD enregistrées (seuil d’exclusion à 3).',
        presentCount: 'Présents validés sur la séance',
      },
      m3View: {
        heading: 'Ressources pédagogiques protégées',
        subheading: 'URL signées valables 60 secondes avec isolation stricte par groupe.',
        requestUrlBtn: 'Générer URL signée (60s)',
        testForbiddenBtn: 'Tester accès croisé (403)',
        signedUrlActive: '200 OK — URL signée temporaire active pour 60 secondes.',
        forbiddenMessage: '403 Forbidden — Ressource réservée à un autre groupe pédagogique.',
        expiresIn: 'Expire dans',
      },
      progresView: {
        heading: 'Miroir PROGRES en Lecture Seule',
        subheading: 'Synchronisation institutionnelle protégée contre toute écriture.',
        lockBadge: 'Lecture Seule · Zero-Write',
        cachedBadge: 'Mode Cache · PROGRES hors ligne',
        syncTimestamp: 'Dernière synchronisation',
        matriculeLabel: 'Matricule',
        averageLabel: 'Moyenne S5',
        creditsLabel: 'Crédits acquis',
        statusLabel: 'Statut',
        enrolledStatus: 'Inscrit régulier',
      },
      auditView: {
        heading: 'Exclusions & Timeline d’Audit',
        subheading: 'Suivi tricolore des validations, modes dégradés et seuils d’absence.',
        timelineTitle: 'Journal d’audit certifié',
        exclusionsTitle: 'Suivi des seuils d’exclusion',
        severityValid: 'Conforme',
        severityWarning: 'Mode Dégradé',
        severityAlert: 'Alerte Exclusion',
        exclusionCleared: 'Situation régulière (1/3 absence)',
        exclusionThreshold: 'Seuil atteint (3/3 absences non justifiées)',
      },
      demoBar: {
        roleLabel: 'Rôle Démo',
        chaosLabel: 'Chaos Switch',
        r13Toggle: 'R13 Hors ligne',
        progresToggle: 'PROGRES Hors ligne',
        apiLive: 'API connectée',
        apiLocalFallback: 'Mode local (API hors ligne)',
        switching: 'Changement...',
      },
    },
  },
  en: {
    meta: {
      title: 'إطار | Ittar — Academic Orchestration · Badji Mokhtar Annaba University',
      description:
        'Ittar platform for conflict-free timetabling, 20s rotating QR attendance, and signed academic resources at Badji Mokhtar Annaba University.',
    },
    brand: {
      name: 'إطار | Ittar',
      university: 'Badji Mokhtar Annaba University',
      facultyTag: 'Faculty of Sciences · Computer Science Dept.',
      eyebrow: 'UBMA · PUI R2 PÉDAGOGIE',
    },
    nav: {
      modules: 'Features',
      integrations: 'Services',
      university: 'University',
      architecture: 'Tracking',
      portalCta: 'Open Portal',
      backToHome: 'Home',
    },
    hero: {
      eyebrowModule: 'Badji Mokhtar Annaba University',
      availableInPrefix: 'One unified academic experience at the',
      headlineStart: 'One unified academic experience at the',
      headlineAccent: 'every faculty.',
      rotatingWords: [
        'clear conflict-free schedules.',
        'instant classroom check-ins.',
        'private course materials.',
        'transparent student follow-up.',
      ],
      subtitle:
        'Ittar brings together class schedules, instant classroom check-ins, private course materials, and transparent absence follow-up in one calm place for every UBMA student and instructor.',
      primaryCta: 'Open Portal',
      secondaryCta: 'Explore Features',
      faculties: {
        heading: 'Ittar welcomes and supports every faculty across UBMA',
        items: {
          tech: 'Faculty of Technology',
          law: 'Faculty of Law & Political Sciences',
          letters: 'Faculty of Letters, Humanities & Social Sciences',
          sciences: 'Faculty of Sciences',
          medicine: 'Faculty of Medicine',
          earth: 'Faculty of Earth Sciences',
        },
      },
      previewTabs: {
        m1: {
          pill: 'Schedule',
          badge: 'Calendar ready',
          icsHint: 'Save straight to your phone calendar',
          conflictRow: 'Sunday 08:30 · Hall B',
          conflictStatus: 'Confirmed',
          resolvedRow: 'Monday 10:15 · Room 04',
          resolvedStatus: 'Open',
        },
        m2: {
          pill: 'Attendance',
          badge: 'Live',
        },
        m3: {
          pill: 'Courses',
          badge: 'Private',
          allowedFile: 'Week 04 Lecture',
          allowedStatus: 'Available',
          deniedFile: 'Other group material',
          deniedStatus: 'Private',
          expiryNote: 'Available exclusively to enrolled students',
        },
      },
      mockup: {
        cohortPill: 'UBMA Annaba',
        liveStatus: 'Available',
        sessionLabel: 'Today’s session',
        courseTitle: 'Algorithms & Data Structures',
        roomMeta: 'Hall B · Group 01',
        qrLabel: 'Check-in',
        qrCycleHint: 'Quick classroom scan',
        conflictsBadge: 'Clean overlap-free schedule',
        progresBadge: 'PROGRES · Read-Only',
        signatureLabel: 'Verified',
      },
    },
    integrations: {
      eyebrow: 'Institutional Ecosystem',
      title: 'Connected to campus registries and open standards.',
      subtitle:
        'A resilient orchestration layer bridging PROGRES, the R13 room registry, and encrypted storage without modifying legacy cores.',
      items: {
        progres: {
          name: 'PROGRES',
          tag: 'HTTPS · READ-ONLY',
          desc: 'Non-destructive mirror for student enrollment and semester averages.',
        },
        r13: {
          name: 'R13 Rooms',
          tag: 'REST · CACHE FALLBACK',
          desc: 'Live lecture hall checks with instant fallback to signed local cache.',
        },
        supabase: {
          name: 'Supabase',
          tag: 'S3 · 60S SIGNED URL',
          desc: 'Private academic file storage with strict cohort-level signed access.',
        },
        ics: {
          name: 'Apple Calendar .ics',
          tag: 'RFC 5545 · .ICS',
          desc: 'Standards-compliant timetable exports for Apple, Google, and Outlook.',
        },
        openapi: {
          name: 'Swagger / OpenAPI',
          tag: 'OPENAPI 3.0 SPEC',
          desc: 'Strongly typed API contracts with interactive developer documentation.',
        },
        docker: {
          name: 'Docker',
          tag: 'COMPOSE · ISOLATED',
          desc: 'Reproducible multi-stage containers ready for on-premise campus hosting.',
        },
        qrPwa: {
          name: 'Mobile QR PWA',
          tag: 'HMAC-SHA256 · 20S',
          desc: 'Responsive check-in flow powered by 20-second rotating cryptographic tokens.',
        },
      },
    },
    bento: {
      eyebrow: 'Features',
      title: 'One unified system, refined tools',
      subtitle:
        'A calm, organized experience for managing schedules, recording attendance, and protecting your course materials.',
      m1: {
        tag: 'Schedules',
        title: 'Smart class scheduling',
        description:
          'Clean organization of classes, rooms, and groups with zero overlap—save straight to your phone calendar.',
        conflictPill: 'Scheduled',
        degradedPill: 'Synced',
        slotConflictLabel: 'Monday 10:15 · Room 04 — Group 01',
        slotResolvedLabel: 'Sunday 08:30 · Hall B — Group 01',
        modeGuardBtn: 'Auto-checked',
        modeDegradedBtn: 'Calendar',
        degradedNotice: 'Your timetable stays accessible at all times.',
      },
      m2: {
        tag: 'Attendance',
        title: 'Instant QR check-in',
        description: 'Record classroom attendance in seconds.',
        countdownLabel: 'Auto-renewing',
        tokenLabel: 'Quick scan',
        antiProxyBadge: 'Verified presence',
      },
      m3: {
        tag: 'Courses',
        title: 'Private course materials',
        description:
          'Lectures and handouts organized by subject, always up to date and shared exclusively with enrolled students.',
        allowedRow: 'Lecture 01 : Course Introduction',
        allowedBadge: 'Download',
        deniedRow: 'Other courses · Enrolled students only',
        deniedBadge: 'Private',
        cohortG1Btn: 'Group 1',
        cohortG2Btn: 'Group 2',
        crossAccessBlocked: 'Students see only the materials for their own enrolled courses.',
      },
      m4: {
        tag: 'Follow-up',
        title: 'Follow-up & PROGRES link',
        description:
          'View your official PROGRES grades and track absence excuse requests step by step with complete clarity.',
        readOnlyPill: '100%',
        filterAll: 'All',
        filterGreen: 'Approved',
        filterOrange: 'Pending',
        filterRed: 'Notice',
        events: {
          greenTitle: 'Weekly timetable published',
          greenMeta: 'Department · Up to date',
          orangeTitle: 'Absence excuse under review',
          orangeMeta: 'Office · Awaiting review',
          redTitle: 'Attendance reminder notice',
          redMeta: 'Follow-up · Please review',
        },
      },
    },
    rolePortals: {
      title: 'One portal, tailored access',
      subtitle:
        'Choose your path to begin. Each workspace is tailored to give you the exact tools and clarity your role needs.',
      enterCta: 'Enter Portal',
      cards: {
        student: {
          title: 'Student Portal',
          description:
            'View your schedule, check in with a quick scan, download course files, and follow your grades effortlessly.',
        },
        teacher: {
          title: 'Instructor Portal',
          description:
            'Manage your classes, launch live classroom check-ins, and share organized lecture materials with your students.',
        },
        admin: {
          title: 'Administration Portal',
          description:
            'Full oversight of timetables and rooms, excuse request reviews, and clear academic decision tracking.',
        },
      },
    },
    footer: {
      statusOperational: 'Platform available and running smoothly',
      academicCycle: 'Academic Year 2026 / 2027',
      puiTag: 'Ittar · Badji Mokhtar Annaba University',
      description:
        'Academic guidance platform for Badji Mokhtar Annaba University serving students and instructors across all faculties.',
      copyright: '© 2026 Badji Mokhtar Annaba University · إطار | Ittar · All rights reserved.',
      columns: {
        ubma: {
          heading: 'University & Faculties',
          officialSite: 'Official University Website',
          fsi: 'Faculty of Technology',
          csDept: 'Faculty of Law & Political Sciences',
          mathDept: 'Faculty of Letters & Humanities',
          centralLibrary: 'Faculty of Sciences',
          moodle: 'Moodle E-Learning Platform',
        },
        integrations: {
          heading: 'Student Services',
          progres: 'PROGRES Portal',
          r13: 'Central University Library',
          supabase: 'Student Space',
          swagger: 'Platform Guide',
          exclusions: 'Open Ittar Portal',
        },
        modules: {
          heading: 'Features',
          m1: 'Timetables & Calendar',
          m2: 'Quick Classroom Check-in',
          m3: 'Course Library',
          w3: 'Excuse Requests & Tracking',
        },
        contact: {
          heading: 'Campus & Contact',
          address: 'Sidi Amar University Campus, PO Box 12 Annaba 23000',
          email: 'contact@univ-annaba.dz',
          phone: '+213 (0) 38 57 02 05',
          hours: 'Sunday – Thursday · 08:00 – 16:30',
        },
      },
    },
    portal: {
      title: 'Academic Operations Workspace',
      subtitle: 'Focused interface dynamically scoped to the active role',
      activeSessionBadge: 'Verified session',
      degradedBannerTitle: 'Mode Dégradé Active (R13 Registry Offline)',
      degradedBannerDesc:
        'External room registry R13 is unreachable. Serving from signed local cache so timetabling and QR attendance remain uninterrupted.',
      progresOfflineTitle: 'PROGRES serving from cached snapshot',
      progresOfflineDesc:
        'Showing last verified read-only snapshot until PROGRES connectivity recovers.',
      tabs: {
        timetable: 'Timetable (M1)',
        rooms: 'Rooms & Halls',
        structure: 'Academic Structure',
        attendance: 'Attendance & QR (M2)',
        resources: 'Resources (M3)',
        progres: 'PROGRES Read-Only',
        audit: 'Exclusions & Audit',
        adminLog: 'Admin Audit Log',
        delegation: 'R2 Delegation',
        wishes: 'Wishes & Workload (M0)',
        dashboards: 'Dashboards & Editions (M5/M6)',
        supervision: 'Thesis Supervision',
        cv: 'Academic CV & ORCID',
      },
      roles: {
        N1: {
          code: 'N1',
          label: 'Dept. Head (N1)',
          title: 'Department Chair / Academic Coordinator',
          userName: 'Dr. Karim Mansouri',
          department: 'Computer Science · L3',
          summary: 'Timetable governance, 409 conflict guard, PROGRES mirror, and full audit.',
        },
        N1_MATH: {
          code: 'N1_MATH',
          label: 'Math Chair (N1)',
          title: 'Mathematics Dept. Chair (Isolated)',
          userName: 'Dr. Salim Gachi',
          department: 'Mathematics · L3',
          summary: 'Isolated Math department schedules, wishes, and attendance.',
        },
        A2: {
          code: 'A2',
          label: 'Instructor (A2)',
          title: 'Lecturer — Distributed Systems',
          userName: 'Prof. Salma Benali',
          department: 'Computer Science · L3',
          summary: 'Broadcast 20s rotating QR sessions and publish cohort-scoped files.',
        },
        A1_G1: {
          code: 'A1_G1',
          label: 'Student G1',
          title: 'Enrolled Student · Group G1',
          userName: 'Yacine Boudiaf',
          department: 'L3 Computer Science',
          group: 'G1',
          summary: 'G1 schedule, instant QR check-in, and G1-authorized 60s signed resources.',
        },
        A1_G2: {
          code: 'A1_G2',
          label: 'Student G2',
          title: 'Enrolled Student · Group G2',
          userName: 'Meriem Kacemi',
          department: 'L3 Computer Science',
          group: 'G2',
          summary: 'G2 schedule, absence threshold tracking, and G2-authorized resources.',
        },
        A3: {
          code: 'A3',
          label: 'ATS Staff (A3)',
          title: 'Administrative Registry Staff',
          userName: 'Nadia Belkacem',
          department: 'Registry · UBMA',
          summary: 'Read-only timetable view and room status.',
        },
        R2: {
          code: 'R2',
          label: 'Pedagogy Deputy (R2)',
          title: 'Pedagogy Deputy (Adjoint R2)',
          userName: 'Dr. Kamel Bouzid',
          department: 'Pedagogy Deputy · UBMA',
          summary: 'Starts with 0 permissions — rights granted solely via N2 delegation with full action traceability.',
        },
        N2: {
          code: 'N2',
          label: 'Dean (N2)',
          title: 'Faculty Dean / Vice-Dean',
          userName: 'Ms. Nadia Zerrouki',
          department: 'Deanery · UBMA',
          summary: 'Room allocations, cross-department comparison, and exclusions.',
        },
        N3: {
          code: 'N3',
          label: 'Rectorate (N3)',
          title: 'University Rectorate',
          userName: 'Pr. Abdelhak Benomar',
          department: 'Rectorate · UBMA',
          summary: 'University academic calendar and multi-faculty indicators.',
        },
      },
      m1View: {
        heading: 'Smart Timetable & 409 Conflict Guard',
        subheading: 'Validates rooms, instructors, and groups before any slot commit.',
        simulateConflictBtn: 'Simulate Collision (409)',
        resetCheckBtn: 'Reset Check',
        conflictDetected: 'HTTP 409 Conflict — Room S12 is already booked for Group G2 at this slot.',
        conflictClear: 'Zero scheduling conflicts detected in active timetable.',
        columns: {
          time: 'Time',
          course: 'Course',
          room: 'Room',
          group: 'Group',
          status: 'Status',
        },
        statusConfirmed: 'Confirmed',
        statusCached: 'R13 Cache',
        statusBlocked: 'Blocked 409',
      },
      m2View: {
        heading: 'Rotating QR Attendance (20s HMAC-SHA256)',
        subheading: 'Cryptographic token refreshes every 20 seconds to prevent proxy check-ins.',
        rotatingTokenLabel: 'Active rotating token',
        nextRotationLabel: 'Next cycle',
        teacherScanHint: 'Project this QR in the lecture hall; each token expires in 20 seconds.',
        studentScanBtn: 'Scan & Check In Now',
        studentCheckedIn: 'Attendance recorded with signed timestamp.',
        absentThresholdNote: 'Notice: 2 lab absences recorded (exclusion threshold is 3).',
        presentCount: 'Verified check-ins in session',
      },
      m3View: {
        heading: 'Protected Academic Resources',
        subheading: '60-second signed URLs with strict cohort-level access isolation.',
        requestUrlBtn: 'Mint Signed URL (60s)',
        testForbiddenBtn: 'Test Cross-Group (403)',
        signedUrlActive: '200 OK — Temporary signed URL minted (valid for 60s).',
        forbiddenMessage: '403 Forbidden — Resource is scoped to a different cohort.',
        expiresIn: 'Expires in',
      },
      progresView: {
        heading: 'PROGRES Read-Only Mirror',
        subheading: 'Institutional enrollment snapshot protected by strict zero-write isolation.',
        lockBadge: 'Read-Only · Zero-Write',
        cachedBadge: 'Cache Mode · PROGRES Offline',
        syncTimestamp: 'Last verified sync',
        matriculeLabel: 'Student ID',
        averageLabel: 'S5 Average',
        creditsLabel: 'Credits Earned',
        statusLabel: 'Status',
        enrolledStatus: 'Regularly Enrolled',
      },
      auditView: {
        heading: 'Exclusions & 3-State Audit Timeline',
        subheading: 'Green, Orange, and Red tracking for commits, degraded states, and exclusions.',
        timelineTitle: 'Verified Event Timeline',
        exclusionsTitle: 'Absence Threshold & Exclusions',
        severityValid: 'Nominal',
        severityWarning: 'Degraded',
        severityAlert: 'Exclusion Alert',
        exclusionCleared: 'Good standing (1/3 absence)',
        exclusionThreshold: 'Threshold reached (3/3 unexcused absences)',
      },
      demoBar: {
        roleLabel: 'Demo Role',
        chaosLabel: 'Chaos Switch',
        r13Toggle: 'R13 Offline',
        progresToggle: 'PROGRES Offline',
        apiLive: 'API Live',
        apiLocalFallback: 'Local Demo Mode (API Offline)',
        switching: 'Switching...',
      },
    },
  },
};
