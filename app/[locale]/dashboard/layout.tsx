import MobileHeader from "@/components/dashboard/common/mobileHeader";
import Sidebar from "@/components/dashboard/common/sidebar";
import { SocketAuthProvider } from "@/components/providers/socketAuth";
import { SidebarProvider } from "@/components/ui/sidebar";
import { user as getCurrentUser } from "@/lib/auth";
import { getTokenFromCookie } from "@/lib/jwt";
import { AuthProvider } from "@/lib/contexts/auth";
import { WhatsAppProvider } from "@/lib/contexts/whatsapp";
import { cn } from "@/lib/utils";
import InstallBanner from "@/components/pwa/installBanner";
import { redirect } from "next/navigation";
import { Role } from "@/types/user";
import { getAcademyEntitlements, getReadOnlyMessage } from "@/lib/entitlements";

interface LayoutProps {
  children: React.ReactNode;
  params: Promise<{ locale: string }> | { locale: string };
}

const Layout: React.FC<LayoutProps> = async ({ children, params }) => {
  const { locale } = await params;
  const dir = locale === "ar" ? "rtl" : "ltr";
  const [currentUser, token] = await Promise.all([
    getCurrentUser(),
    getTokenFromCookie(),
  ]);

  if (!currentUser) {
    redirect(`/${locale}/login`);
  }

  let readOnlyMessage: string | null = null;
  let features: string[] = [];
  let isWritable = true;
  if (currentUser.role !== Role.SuperAdmin && currentUser.academyId) {
    const entitlements = await getAcademyEntitlements(currentUser.academyId);
    readOnlyMessage = entitlements.isWritable
      ? null
      : getReadOnlyMessage(entitlements.state);
    features = [...entitlements.features];
    isWritable = entitlements.isWritable;
  }
  const canInstallPwa =
    isWritable && features.includes("pwaInstallation");
  const supportPhone =
    process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP || "201011214517";
  const supportEmail =
    process.env.SUPPORT_EMAIL ||
    process.env.ADMIN_EMAIL ||
    "mostafakamar.dev@gmail.com";

  const initialUser = {
    id: String(currentUser.id),
    email: currentUser.email,
    name: currentUser.name,
    role: currentUser.role,
    academyId: currentUser.academyId,
    features,
    isWritable,
  };

  return (
    <AuthProvider initialUser={initialUser}>
      <SocketAuthProvider initialToken={token ?? null}>
        <SidebarProvider>
          <WhatsAppProvider>
            <div className="min-h-screen flex w-full" dir={dir}>
              <Sidebar />
              <div
                className={cn(
                  "flex-1 flex flex-col min-w-0",
                  dir === "rtl" ? "md:pr-60" : "md:pl-60",
                )}
              >
                <MobileHeader />
                <main className="flex-1 p-4 md:p-6 overflow-auto">
                  {readOnlyMessage && (
                    <div
                      role="status"
                      className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900"
                    >
                      <p className="font-semibold">{readOnlyMessage}</p>
                      <p className="mt-1">
                        {locale === "ar"
                          ? "الحساب للقراءة فقط حتى تفعيل الاشتراك. تواصل مع فريق الدعم:"
                          : "This academy is read-only until a plan is activated. Contact support:"}{" "}
                        <a
                          className="underline"
                          href={`mailto:${supportEmail}`}
                        >
                          {supportEmail}
                        </a>{" "}
                        ·{" "}
                        <a
                          className="underline"
                          href={`https://wa.me/${supportPhone.replace(/\D/g, "")}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          WhatsApp
                        </a>
                      </p>
                    </div>
                  )}
                  {children}
                </main>
              </div>
              <InstallBanner enabled={canInstallPwa} />
            </div>
          </WhatsAppProvider>
        </SidebarProvider>
      </SocketAuthProvider>
    </AuthProvider>
  );
};

export default Layout;
