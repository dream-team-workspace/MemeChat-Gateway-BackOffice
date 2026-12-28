import type { LucideIcon } from "lucide-react";
import {
  Activity,
  AppWindow,
  BookOpen,
  Boxes,
  ClipboardList,
  Cpu,
  LayoutDashboard,
  Package,
  Plug,
  Settings2,
  Tags,
  Upload,
  Users,
  X,
} from "lucide-react";
import { Link, useRouterState } from "@tanstack/react-router";

import { BrandMark } from "@/components/common/brand-mark";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type NavItem = {
  label: string;
  to:
    | "/"
    | "/abilities"
    | "/app-clients"
    | "/models"
    | "/providers"
    | "/ataraxia/catalog"
    | "/ataraxia/releases"
    | "/ataraxia/offers"
    | "/ataraxia/publish"
    | "/ataraxia/library"
    | "/ataraxia/audit"
    | "/users"
    | "/operations";
  icon: LucideIcon;
};

const operateNav: NavItem[] = [
  { label: "Overview", to: "/", icon: LayoutDashboard },
  { label: "Abilities", to: "/abilities", icon: Boxes },
  { label: "App clients", to: "/app-clients", icon: AppWindow },
  { label: "Models", to: "/models", icon: Cpu },
  { label: "Providers", to: "/providers", icon: Plug },
];

const ataraxiaNav: NavItem[] = [
  { label: "Catalog", to: "/ataraxia/catalog", icon: Boxes },
  { label: "Releases", to: "/ataraxia/releases", icon: Package },
  { label: "Offers & pricing", to: "/ataraxia/offers", icon: Tags },
  { label: "Publish & rollback", to: "/ataraxia/publish", icon: Upload },
  { label: "Customer library", to: "/ataraxia/library", icon: BookOpen },
  { label: "Delivery health & audit", to: "/ataraxia/audit", icon: ClipboardList },
];

const supportNav: NavItem[] = [{ label: "Users", to: "/users", icon: Users }];

const systemNav: NavItem[] = [
  { label: "Operations", to: "/operations", icon: Activity },
];

type AppSidebarProps = {
  mobile?: boolean;
  onClose?: () => void;
  onNavigate?: () => void;
};

function isActive(pathname: string, to: string) {
  if (to === "/") return pathname === "/";
  return pathname === to || pathname.startsWith(to + "/");
}

export function AppSidebar({ mobile = false, onClose, onNavigate }: AppSidebarProps) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  const renderNav = (items: NavItem[]) =>
    items.map((item) => {
      const active = isActive(pathname, item.to);
      return (
        <Link
          key={item.to}
          to={item.to}
          onClick={onNavigate}
          aria-current={active ? "page" : undefined}
          className={cn(
            "group flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
            active
              ? "bg-sidebar-accent text-sidebar-accent-foreground"
              : "text-muted-foreground hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground",
          )}
        >
          <item.icon className="size-4 shrink-0" />
          <span className="truncate">{item.label}</span>
          {active ? <span className="ml-auto size-1.5 rounded-full bg-primary" /> : null}
        </Link>
      );
    });

  return (
    <aside
      aria-label="Primary navigation"
      className="flex h-full w-full flex-col bg-sidebar text-sidebar-foreground"
    >
      <div className="flex h-16 shrink-0 items-center justify-between gap-3 px-4">
        <Link
          to="/"
          onClick={onNavigate}
          className="flex min-w-0 items-center gap-3 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
        >
          <BrandMark />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold leading-5">MemeChat</span>
            <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              BackOffice
            </span>
          </span>
        </Link>
        {mobile ? (
          <Button
            variant="ghost"
            size="icon"
            autoFocus
            onClick={onClose}
            aria-label="Close navigation"
          >
            <X />
          </Button>
        ) : null}
      </div>

      <nav
        aria-label="Console sections"
        className="flex-1 overflow-y-auto px-3 pb-4 pt-2 scrollbar-thin"
      >
        <p className="px-3 pb-2 pt-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          Operate
        </p>
        <div className="space-y-1">{renderNav(operateNav)}</div>

        <p className="px-3 pb-2 pt-6 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          Ataraxia
        </p>
        <div className="space-y-1">{renderNav(ataraxiaNav)}</div>

        <p className="px-3 pb-2 pt-6 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          Support
        </p>
        <div className="space-y-1">{renderNav(supportNav)}</div>

        <p className="px-3 pb-2 pt-6 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          System
        </p>
        <div className="space-y-1">{renderNav(systemNav)}</div>
      </nav>

      <div className="mt-auto shrink-0 border-t border-sidebar-border p-3">
        <Link
          to="/settings"
          onClick={onNavigate}
          aria-current={pathname === "/settings" ? "page" : undefined}
          className={cn(
            "group flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
            pathname === "/settings"
              ? "bg-sidebar-accent text-sidebar-accent-foreground"
              : "text-muted-foreground hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground",
          )}
        >
          <Settings2 className="size-4 shrink-0" />
          <span>Settings</span>
          {pathname === "/settings" ? (
            <span className="ml-auto size-1.5 rounded-full bg-primary" />
          ) : null}
        </Link>
      </div>
    </aside>
  );
}
