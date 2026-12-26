"use client";

import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { NavLink } from "@/components/NavLink";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ChevronDown } from "lucide-react";
import { useAuth } from "@/lib/contexts/auth";
import { Role } from "@/types/user";
import { getSidebarGroups } from "@/lib/routes";

interface SidebarContentProps {
  onItemClick?: () => void;
}

export default function SidebarContent({ onItemClick }: SidebarContentProps) {
  const currentPath = usePathname();
  const { user } = useAuth();
  const t = useTranslations("Sidebar");

  if (!user) return null;

  const locale = currentPath.split("/")[1] || "ar";
  const allGroups = getSidebarGroups(user.role, locale);
  const features = new Set(user.features ?? []);
  const itemFeature = (url: string): string | string[] | null => {
    if (url.includes("/dashboard/chat")) {
      return ["internalDirectChat", "groupChat"];
    }
    if (url.includes("/dashboard/supervisors")) return "supervisorManagement";
    if (url.includes("/dashboard/analytics")) return "revenueExpenseAnalytics";
    if (url.includes("/settings/currencies")) return "multiCurrencySupport";
    if (url.includes("/dashboard/admin/usage")) return "financialKpis";
    return null;
  };
  const sidebarGroups = allGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        if (user.role === Role.SuperAdmin || !user.features) return true;
        const required = itemFeature(item.url);
        if (!required) return true;
        return Array.isArray(required)
          ? required.some((f) => features.has(f))
          : features.has(required);
      }),
    }))
    .filter((group) => group.items.length > 0);

  const isActive = (path: string) => currentPath === path;

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="flex-1 overflow-auto py-2">
        {sidebarGroups.map((group) => {
          const groupActive = group.items.some((i) => isActive(i.url));
          return (
            <Collapsible key={group.labelKey} defaultOpen={groupActive}>
              <SidebarGroup>
                <CollapsibleTrigger className="flex w-full items-center justify-between px-4 py-2.5 text-[0.7rem] font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors">
                  <span>{t(group.labelKey)}</span>
                  <ChevronDown className="h-3.5 w-3.5 transition-transform duration-200 data-[state=open]:rotate-180" />
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <SidebarGroupContent>
                    <SidebarMenu>
                      {group.items.map((item) => (
                        <SidebarMenuItem key={item.titleKey}>
                          <SidebarMenuButton
                            asChild
                            isActive={isActive(item.url)}
                            className="h-10"
                          >
                            <NavLink
                              href={item.url}
                              onClick={onItemClick}
                              className="flex items-center gap-3 rounded-lg px-4 py-2.5 text-[0.9rem] text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                              activeClassName="bg-primary/10 text-primary font-medium"
                            >
                              <item.icon className="h-[1.15rem] w-[1.15rem] shrink-0" />
                              <span>{t(item.titleKey)}</span>
                            </NavLink>
                          </SidebarMenuButton>
                        </SidebarMenuItem>
                      ))}
                    </SidebarMenu>
                  </SidebarGroupContent>
                </CollapsibleContent>
              </SidebarGroup>
            </Collapsible>
          );
        })}
      </div>
    </div>
  );
}
