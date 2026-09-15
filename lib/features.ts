import {
  GraduationCap,
  BookOpen,
  Users,
  FileText,
  DollarSign,
  MessageSquare,
  Clock,
  Phone,
  type LucideIcon,
} from "lucide-react";

export const FEATURES = {
  session_created: {
    key: "session_created",
    labelAr: "إنشاء حصص",
    labelEn: "Sessions Created",
    icon: Clock,
  },
  group_created: {
    key: "group_created",
    labelAr: "إنشاء مجموعات",
    labelEn: "Groups Created",
    icon: Users,
  },
  student_created: {
    key: "student_created",
    labelAr: "إضافة طلاب",
    labelEn: "Students Added",
    icon: GraduationCap,
  },
  tutor_created: {
    key: "tutor_created",
    labelAr: "إضافة معلمين",
    labelEn: "Tutors Added",
    icon: BookOpen,
  },
  report_submitted: {
    key: "report_submitted",
    labelAr: "تقديم تقارير",
    labelEn: "Reports Submitted",
    icon: FileText,
  },
  revenue_added: {
    key: "revenue_added",
    labelAr: "تسجيل إيرادات",
    labelEn: "Revenue Entries",
    icon: DollarSign,
  },
  expense_added: {
    key: "expense_added",
    labelAr: "تسجيل مصروفات",
    labelEn: "Expense Entries",
    icon: DollarSign,
  },
  whatsapp_message_sent: {
    key: "whatsapp_message_sent",
    labelAr: "رسائل واتس اب",
    labelEn: "WhatsApp Messages",
    icon: Phone,
  },
  chat_message_sent: {
    key: "chat_message_sent",
    labelAr: "رسائل المحادثات",
    labelEn: "Chat Messages",
    icon: MessageSquare,
  },
  plan_created: {
    key: "plan_created",
    labelAr: "إنشاء خطط طلاب",
    labelEn: "Student Plans Created",
    icon: BookOpen,
  },
} as const;

export type FeatureKey = keyof typeof FEATURES;

export function getFeatureLabel(feature: FeatureKey, locale: string = "ar") {
  const f = FEATURES[feature];
  return locale === "en" ? f.labelEn : f.labelAr;
}

export function getFeatureIcon(feature: FeatureKey): LucideIcon {
  return FEATURES[feature].icon;
}