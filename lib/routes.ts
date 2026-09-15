import {
  GraduationCap,
  BookOpen,
  TrendingUp,
  BarChart3,
  Clock,
  LayoutDashboard,
  UserCog,
  Users,
  Shield,
  Coins,
  Calendar,
  DollarSign,
  User,
  Users2,
  ShieldCheck,
  Phone,
  Video,
  MessageSquare,
  FileText,
  Timer,
  Repeat,
} from "lucide-react";
import { Role } from "@/types/user";

export const getSidebarGroups = (role: number, locale: string = "ar") => {
  if (role === Role.SuperAdmin) {
    return [
      {
        labelKey: "groups.main",
        items: [
          {
            titleKey: "items.dashboard",
            url: `/${locale}/dashboard/admin/dashboard`,
            icon: LayoutDashboard,
          },
          {
            titleKey: "items.leads",
            url: `/${locale}/dashboard/admin/leads`,
            icon: Users2,
          },
        ],
      },
      {
        labelKey: "groups.administration",
        items: [
          {
            titleKey: "items.academies",
            url: `/${locale}/dashboard/admin/academies`,
            icon: Shield,
          },
          {
            titleKey: "items.subscriptions",
            url: `/${locale}/dashboard/admin/subscriptions`,
            icon: Users,
          },
          {
            titleKey: "items.saasPlans",
            url: `/${locale}/dashboard/admin/plans`,
            icon: FileText,
          },
          {
            titleKey: "items.featureUsage",
            url: `/${locale}/dashboard/admin/usage`,
            icon: BarChart3,
          },
          {
            titleKey: "items.whatsappMessages",
            url: `/${locale}/dashboard/admin/wa-messages`,
            icon: Phone,
          },
          {
            titleKey: "items.currencySettings",
            url: `/${locale}/dashboard/admin/currencies`,
            icon: DollarSign,
          },
        ],
      },
    ];
  }

  if (role === Role.Admin) {
    return [
      {
        labelKey: "groups.main",
        items: [
          {
            titleKey: "items.dashboard",
            url: `/${locale}/dashboard`,
            icon: LayoutDashboard,
          },
          {
            titleKey: "items.chat",
            url: `/${locale}/dashboard/chat`,
            icon: MessageSquare,
          },
          {
            titleKey: "items.whatsappMessages",
            url: `/${locale}/dashboard/wa-messages`,
            icon: Phone,
          },
        ],
      },
      {
        labelKey: "groups.users",
        items: [
          {
            titleKey: "items.students",
            url: `/${locale}/dashboard/students`,
            icon: GraduationCap,
          },
          {
            titleKey: "items.tutors",
            url: `/${locale}/dashboard/tutors`,
            icon: BookOpen,
          },
          {
            titleKey: "items.supervisors",
            url: `/${locale}/dashboard/supervisors`,
            icon: ShieldCheck,
          },
          {
            titleKey: "items.groups",
            url: `/${locale}/dashboard/groups`,
            icon: Users2,
          },
        ],
      },
      {
        labelKey: "groups.finance",
        items: [
          {
            titleKey: "items.finances",
            url: `/${locale}/dashboard/finances`,
            icon: TrendingUp,
          },
          {
            titleKey: "items.plans",
            url: `/${locale}/dashboard/plans`,
            icon: BookOpen,
          },
          {
            titleKey: "items.currencies",
            url: `/${locale}/dashboard/settings/currencies`,
            icon: Coins,
          },
        ],
      },
      {
        labelKey: "groups.sessionsAndKpis",
        items: [
          {
            titleKey: "items.sessionManagement",
            url: `/${locale}/dashboard/session-management`,
            icon: Clock,
          },
          {
            titleKey: "items.schedules",
            url: `/${locale}/dashboard/sessions`,
            icon: Clock,
          },
          {
            titleKey: "items.timetable",
            url: `/${locale}/dashboard/timetable`,
            icon: Repeat,
          },
          {
            titleKey: "items.timeExtensionRequests",
            url: `/${locale}/dashboard/session-management/time-extension-requests`,
            icon: Timer,
          },
          {
            titleKey: "items.kpis",
            url: `/${locale}/dashboard/analytics`,
            icon: BarChart3,
          },
        ],
      },
      {
        labelKey: "groups.settings",
        items: [
          {
            titleKey: "items.personalSettings",
            url: `/${locale}/dashboard/settings/personal`,
            icon: UserCog,
          },
          {
            titleKey: "items.whatsappSettings",
            url: `/${locale}/dashboard/settings/whatsapp`,
            icon: Phone,
          },
          {
            titleKey: "items.securitySettings",
            url: `/${locale}/dashboard/settings/security`,
            icon: Shield,
          },
          {
            titleKey: "items.userManagement",
            url: `/${locale}/dashboard/settings/users`,
            icon: Users,
          },
        ],
      },
    ];
  }

  if (role === Role.Tutor) {
    return [
      {
        labelKey: "groups.main",
        items: [
          {
            titleKey: "items.dashboard",
            url: `/${locale}/dashboard/tutor`,
            icon: LayoutDashboard,
          },
          {
            titleKey: "items.chat",
            url: `/${locale}/dashboard/chat`,
            icon: MessageSquare,
          },
        ],
      },
      {
        labelKey: "groups.sessions",
        items: [
          {
            titleKey: "items.sessionSchedule",
            url: `/${locale}/dashboard/tutor/sessions`,
            icon: Calendar,
          },
          {
            titleKey: "items.timetable",
            url: `/${locale}/dashboard/tutor/timetable`,
            icon: Repeat,
          },
          {
            titleKey: "items.groups",
            url: `/${locale}/dashboard/tutor/groups`,
            icon: Users,
          },
        ],
      },
      {
        labelKey: "groups.finance",
        items: [
          {
            titleKey: "items.myEarnings",
            url: `/${locale}/dashboard/tutor/finances`,
            icon: DollarSign,
          },
        ],
      },
      {
        labelKey: "groups.settings",
        items: [
          {
            titleKey: "items.myProfile",
            url: `/${locale}/dashboard/settings/personal`,
            icon: User,
          },
          {
            titleKey: "items.zoomSettings",
            url: `/${locale}/dashboard/tutor/zoom`,
            icon: Video,
          },
          {
            titleKey: "items.securitySettings",
            url: `/${locale}/dashboard/settings/security`,
            icon: Shield,
          },
        ],
      },
    ];
  }

  if (role === Role.Supervisor) {
    return [
      {
        labelKey: "groups.main",
        items: [
          {
            titleKey: "items.dashboard",
            url: `/${locale}/dashboard/supervisor`,
            icon: LayoutDashboard,
          },
          {
            titleKey: "items.chat",
            url: `/${locale}/dashboard/chat`,
            icon: MessageSquare,
          },
        ],
      },
      {
        labelKey: "groups.sessions",
        items: [
          {
            titleKey: "items.sessionSchedule",
            url: `/${locale}/dashboard/supervisor/sessions`,
            icon: Calendar,
          },
          {
            titleKey: "items.timetable",
            url: `/${locale}/dashboard/supervisor/timetable`,
            icon: Repeat,
          },
          {
            titleKey: "items.groups",
            url: `/${locale}/dashboard/supervisor/groups`,
            icon: Users,
          },
        ],
      },
      {
        labelKey: "groups.quality",
        items: [
          {
            titleKey: "items.reportsQuality",
            url: `/${locale}/dashboard/supervisor/reports`,
            icon: FileText,
          },
        ],
      },
    ];
  }

  if (role === Role.Student) {
    return [
      {
        labelKey: "groups.main",
        items: [
          {
            titleKey: "items.dashboard",
            url: `/${locale}/dashboard/student`,
            icon: LayoutDashboard,
          },
          {
            titleKey: "items.chat",
            url: `/${locale}/dashboard/chat`,
            icon: MessageSquare,
          },
        ],
      },
      {
        labelKey: "groups.sessions",
        items: [
          {
            titleKey: "items.groups",
            url: `/${locale}/dashboard/student/groups`,
            icon: Users,
          },
        ],
      },
    ];
  }

  // Default for unknown roles
  return [
    {
      labelKey: "groups.main",
      items: [
        {
          titleKey: "items.dashboard",
          url: `/${locale}/dashboard/student`,
          icon: LayoutDashboard,
        },
        {
          titleKey: "items.chat",
          url: `/${locale}/dashboard/chat`,
          icon: MessageSquare,
        },
      ],
    },
  ];
};
