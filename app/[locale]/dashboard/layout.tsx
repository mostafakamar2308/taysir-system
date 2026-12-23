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

  const initialUser = {
    id: String(currentUser.id),
    email: currentUser.email,
    name: currentUser.name,
    role: currentUser.role,
    academyId: currentUser.academyId,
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
                  {children}
                </main>
              </div>
              <InstallBanner />
            </div>
          </WhatsAppProvider>
        </SidebarProvider>
      </SocketAuthProvider>
    </AuthProvider>
  );
};

export default Layout;
