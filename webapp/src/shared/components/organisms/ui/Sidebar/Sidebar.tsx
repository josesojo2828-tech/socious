"use client";

import { Fragment, useEffect } from "react";
import { usePathname } from "next/navigation";
import {
  LogOut,
  MessageSquarePlus,
  ChevronLeft,
  ChevronRight,
  Plus,
} from "lucide-react";
import * as LucideIcons from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useAuthStore } from "@/shared/store/auth/useAuthStore";
import { useSidebarStore } from "@/shared/store/ui/useSidebarStore";
import { useWorkspaceStore } from "@/shared/store/workspace/useWorkspaceStore";
import { useWorkspaceRole } from "@/shared/hooks/useWorkspaceRole";
import { permissionForPath } from "@/shared/lib/workspace-permissions";
import { clsx } from "clsx";
import { useTranslation } from "@/context/i18n.context";
import { InternalLink } from "@/shared/components/atoms/InternalLink";
import { resolveIdentityLogoSrc } from "@/features/identity/lib/identity-logo";
import type { SidebarProps } from "./Sidebar.types";

/**
 * Socius rail: a SOLID `secondary` (indigo #261A66) column that carries the
 * 60% of the palette, with `secondary-content` ink and `primary` (orange) as
 * the single action accent — active inset bar, group dots, CTA, focus.
 * Every color comes from a theme token, so light and dark resolve to the same
 * material and no `dark:` variant is needed.
 * The backend still drives sections/items; only the skin changed.
 */

const iconMap: Record<string, LucideIcon> = {
  dashboard: LucideIcons.LayoutDashboard,
  user: LucideIcons.User,
  users: LucideIcons.Users,
  "people-fill": LucideIcons.Users,
  people: LucideIcons.Users,
  calendar: LucideIcons.Calendar,
  menu: LucideIcons.Utensils,
  exchange: LucideIcons.Shuffle,
  database: LucideIcons.Database,
  food: LucideIcons.Apple,
  apple: LucideIcons.Apple,
  lock: LucideIcons.Lock,
  wallet: LucideIcons.Wallet,
  archive: LucideIcons.Archive,
  "credit-card": LucideIcons.CreditCard,
  "credit-card-fill": LucideIcons.CreditCard,
  fingerprint: LucideIcons.Fingerprint,
  "clipboard2-data-fill": LucideIcons.ClipboardList,
  calculator: LucideIcons.Calculator,
  settings: LucideIcons.Settings,
  store: LucideIcons.Store,
  megaphone: LucideIcons.Megaphone,
  "heart-pulse": LucideIcons.HeartPulse,
  "file-earmark-person": LucideIcons.User,
  "file-earmark-text": LucideIcons.FileText,
  activity: LucideIcons.Activity,
  globe: LucideIcons.Globe,
  message: LucideIcons.MessageSquare,
  video: LucideIcons.Video,
  permit: LucideIcons.ShieldCheck,
  building: LucideIcons.Building2,
  "arrow-left-right": LucideIcons.ArrowLeftRight,
  droplet: LucideIcons.Droplet,
  mortarboard: LucideIcons.GraduationCap,
  "shopping-bag": LucideIcons.ShoppingBag,
  package: LucideIcons.Package,
  receipt: LucideIcons.Receipt,
  route: LucideIcons.Route,
  "bar-chart": LucideIcons.BarChart3,
  folder: LucideIcons.Folder,
  "arrows-down-up": LucideIcons.ArrowUpDown,
  truck: LucideIcons.Truck,
  briefcase: LucideIcons.Briefcase,
  adminstration: LucideIcons.ShieldAlert,
  beef: LucideIcons.Beef,
  bone: LucideIcons.Bone,
};

function SidebarLink({
  item,
  isCollapsed,
  pathname,
  close,
}: {
  item: { title: string; icon: string; link: string; newTab?: boolean };
  isCollapsed: boolean;
  pathname: string | null;
  close: () => void;
}) {
  const safePathname = (pathname || "").replace(/\/$/, "");
  const safeLink = (item?.link || "").replace(/\/$/, "");
  const hasQuery = item?.link?.includes("?");
  const isActive =
    safePathname !== "" &&
    (hasQuery
      ? safePathname === safeLink.split("?")[0] &&
        typeof window !== "undefined" &&
        window.location.search.includes(safeLink.split("?")[1] || "")
      : safePathname === safeLink);
  const IconComponent = iconMap[item?.icon] || LucideIcons.FileText;
  const { t } = useTranslation();

  return (
    <InternalLink
      href={item?.link || "#"}
      onClick={close}
      target={item?.newTab ? "_blank" : undefined}
      rel={item?.newTab ? "noopener noreferrer" : undefined}
      title={isCollapsed ? t(item?.title || "") : undefined}
      className={clsx(
        "flex items-center gap-3.5 h-11 px-3.5 rounded-[8px] text-[16.5px] font-semibold tracking-[0.008em] transition-colors duration-[180ms] ease-[cubic-bezier(0.16,1,0.3,1)] group mb-px",
        "focus-visible:outline-2 focus-visible:outline-primary focus-visible:-outline-offset-2",
        isCollapsed && "justify-center px-0",
        isActive
          ? "bg-secondary-content/[0.16] text-white shadow-[inset_2px_0_0_0_var(--color-primary)]"
          : "text-secondary-content/85 hover:bg-secondary-content/[0.1] hover:text-white",
      )}
    >
      <IconComponent
        size={20}
        className={clsx(
          "flex-shrink-0 transition-colors duration-150",
          isActive
            ? "text-primary"
            : "text-secondary-content/75 group-hover:text-white",
        )}
      />
      {!isCollapsed && (
        <span className="flex-1 min-w-0 truncate text-left">
          {t(item?.title || "")}
        </span>
      )}
    </InternalLink>
  );
}

/**
 * A sidebar group. Sections render flat and always expanded: no accordion
 * state, no persistence and no chevron. The group head is a static label, so
 * the whole navigation is visible after one glance instead of requiring a
 * click per group.
 */
function SidebarSection({
  title,
  items,
  isCollapsed,
  pathname,
  close,
}: {
  title: string;
  items: { title: string; icon: string; link: string }[];
  isCollapsed: boolean;
  pathname: string | null;
  close: () => void;
}) {
  const { t } = useTranslation();

  // Modo icon-only: sin header de grupo, solo los links colapsados.
  if (isCollapsed) {
    return (
      <>
        {(items || []).map((item) => (
          <SidebarLink
            key={item?.link || item?.title}
            item={item}
            isCollapsed
            pathname={pathname}
            close={close}
          />
        ))}
      </>
    );
  }

  return (
    <div className="mb-4 last:mb-0">
      {title ? (
        <div className="flex items-center gap-[7px] h-[26px] px-2 text-[12px] font-bold uppercase tracking-[0.12em] text-secondary-content/65">
          <span className="w-1.5 h-1.5 rounded-full flex-none bg-primary" />
          <span className="truncate">{t(title)}</span>
        </div>
      ) : null}

      <div className="mt-px">
        {(items || []).map((item) => (
          <SidebarLink
            key={item?.link || item?.title}
            item={item}
            isCollapsed={false}
            pathname={pathname}
            close={close}
          />
        ))}
      </div>
    </div>
  );
}

export const Sidebar = ({ sidebar: customSidebar }: SidebarProps = {}) => {
  const pathname = usePathname();
  const { logout } = useAuthStore();
  const { isOpen, close, isCollapsed, toggleCollapse } = useSidebarStore();
  const { sidebar: storeSidebar } = useAuthStore();
  const sidebar = customSidebar !== undefined ? customSidebar : storeSidebar;
  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);
  // Tenant logo when the workspace has one; the app icon is the fallback.
  const workspaceLogo = activeWorkspace?.logoUrl
    ? resolveIdentityLogoSrc(activeWorkspace.logoUrl)
    : null;
  const { currentRole, isGlobalAdmin } = useWorkspaceRole();
  const { t } = useTranslation();

  // Resetear collapsed al cambiar de desktop → mobile (orientación o resize)
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const handler = (e: MediaQueryListEvent) => {
      if (!e.matches) {
        // Viewport cayó debajo de md: resetear collapsed
        useSidebarStore.setState({ isCollapsed: false });
      }
    };
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  // "Nueva venta" solo en contextos de negocio reales: org activa, sin admin
  // global ni paciente.
  const showCreate =
    activeWorkspace?.type === "ORGANIZATION" && !isGlobalAdmin;

  // Secciones visibles calculadas fuera del JSX (puras): el divisor entre
  // grupos sale del índice, sin contadores mutantes en render.
  const navSections = (sidebar || [])
    .map((section, idx) => {
      const items = (section?.items || []).filter((subItem) => {
        const link = subItem?.link || "";
        const title = subItem?.title || "";


        // The personal workspace has no administration screen of its own.
        // Also hide if the organization cannot have a team (maxSeats <= 1).
        if (
          (link.includes("/dashboard/organization") ||
            link.includes("tab=organization")) &&
          (activeWorkspace?.type === "PERSONAL" ||
            (activeWorkspace?.maxSeats != null && activeWorkspace.maxSeats <= 1))
        ) {
          return false;
        }
        const neededPermission = permissionForPath(link);
        if (
          neededPermission &&
          activeWorkspace?.permissions?.length &&
          !activeWorkspace.permissions.includes(neededPermission)
        ) {
          return false;
        }
        return true;
      });

      if (items.length === 0) return null;

      return { section, idx, items };
    })
    .filter(
      (entry): entry is NonNullable<typeof entry> => entry !== null,
    );

  return (
    <>
      {/* Overlay para móvil */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs md:hidden"
          onClick={close}
        />
      )}

      <div
        className={clsx(
          "fixed inset-y-0 left-0 z-50 transition-all duration-300 ease-in-out md:static md:shadow-none print:hidden shadow-xl",
          "bg-secondary text-secondary-content border-r border-secondary-content/10",
          isCollapsed ? "md:w-[72px]" : "md:w-[280px]",
          "w-[280px]",
          isOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0",
        )}
      >
        <div className="flex flex-col h-full">
          {/* Proj row: marca + contexto (estilo .proj de Northpeak) */}
          <div className="flex flex-col flex-shrink-0 px-3 pt-3.5 pb-3 border-b border-secondary-content/10">
            <InternalLink
              href="/dashboard"
              className={clsx(
                "flex items-center gap-[11px] w-full py-1 rounded-[7px] text-left transition-colors hover:bg-secondary-content/[0.08] focus-visible:outline-2 focus-visible:outline-primary",
                isCollapsed && "justify-center px-0",
              )}
            >
              {workspaceLogo ? (
                // The logo host (MinIO) is not in `images.remotePatterns`.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={workspaceLogo}
                  alt={activeWorkspace?.name || "Logo del negocio"}
                  className="w-7 h-7 flex-none rounded-full object-cover shadow-[0_0_0_2px_rgba(178,148,74,0.45)]"
                />
              ) : (
                // Brand glyph, not a chip: no plate, no ring. The mask paints
                // the asset with `currentColor` (`bg-current`), so it follows
                // the sidebar's light/dark text color with no JS.
                <span
                  role="img"
                  aria-label="Socius ERP"
                  className="w-7 h-7 flex-none bg-current"
                  style={{
                    maskImage: "url(/bombillo.svg)",
                    maskSize: "contain",
                    maskRepeat: "no-repeat",
                    maskPosition: "center",
                    WebkitMaskImage: "url(/bombillo.svg)",
                    WebkitMaskSize: "contain",
                    WebkitMaskRepeat: "no-repeat",
                    WebkitMaskPosition: "center",
                  }}
                />
              )}
              {!isCollapsed && (
                <span className="flex-1 min-w-0">
                  <b className="block text-base font-bold leading-tight tracking-[-0.014em] truncate">
                    {activeWorkspace?.name || "Socius ERP"}
                  </b>
                  <span className="block text-[12px] text-secondary-content/70 truncate">
                    {activeWorkspace?.type === "ORGANIZATION"
                      ? "Espacio de negocio"
                      : "Espacio personal"}
                    {currentRole ? ` · ${currentRole.replace("CLINIC_", "")}` : ""}
                  </span>
                </span>
              )}
            </InternalLink>

            {/* CTA estilo .create */}
            {showCreate && (
              <InternalLink
                href="/dashboard/pos"
                onClick={close}
                className={clsx(
                  "mt-3 flex items-center gap-2 h-9 px-3 rounded-[7px] text-primary-content text-[15px] font-bold tracking-[-0.008em] transition-all",
                  "bg-primary hover:bg-[var(--brand-primary-hover)] hover:-translate-y-px active:translate-y-0",
                  "focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2",
                  isCollapsed && "justify-center px-0",
                )}
                title={isCollapsed ? "Nueva venta" : undefined}
              >
                <Plus size={15} strokeWidth={2.3} className="flex-none" />
                {!isCollapsed && (
                  <span className="flex-1 text-left">Nueva venta</span>
                )}
              </InternalLink>
            )}
          </div>

          {/* Nav Items */}
          <nav className="sidebar-nav flex-1 py-4 px-3 overflow-y-auto">
            {navSections.map((entry) => (
              <Fragment key={entry.section?.icon || entry.section?.title || entry.idx}>
                <SidebarSection
                  title={entry.section?.title || ""}
                  items={entry.items}
                  isCollapsed={isCollapsed}
                  pathname={pathname}
                  close={close}
                />
              </Fragment>
            ))}
          </nav>

          {/* Footer estilo .rail-foot */}
          <div className="mt-auto px-3 pt-3 pb-3 border-t border-secondary-content/10">
            {/* Feedback */}
            <label
              htmlFor="feedback-drawer"
              title={isCollapsed ? t("common.sidebar.feedback") : undefined}
              className={clsx(
                "flex items-center gap-3 h-9 px-3 rounded-[7px] text-[15px] font-semibold tracking-[0.008em] text-primary bg-primary/15 hover:bg-primary/25 border border-primary/30 transition-colors cursor-pointer group",
                isCollapsed && "justify-center px-0",
              )}
            >
              <MessageSquarePlus size={17} className="flex-none text-primary" />
              {!isCollapsed && (
                <span className="flex-1 truncate text-left">
                  {t("common.sidebar.feedback")}
                </span>
              )}
            </label>

            {/* Logout */}
            <button
              onClick={() => {
                close();
                logout();
                window.location.href = "/";
              }}
              title={isCollapsed ? t("common.auth.logout") : undefined}
              className={clsx(
                "flex items-center gap-3 h-9 px-3 rounded-[7px] text-[15px] font-semibold tracking-[0.008em] w-full text-secondary-content/85 hover:bg-error/20 hover:text-error transition-colors cursor-pointer border-0 bg-transparent",
                isCollapsed && "justify-center px-0",
              )}
            >
              <LogOut size={17} className="flex-none" />
              {!isCollapsed && (
                <span className="flex-1 truncate text-left">
                  {t("common.auth.logout")}
                </span>
              )}
            </button>

            {/* Divider */}
            <div className="h-px bg-secondary-content/15 my-3" />

            {/* Collapse (desktop only) */}
            <button
              onClick={toggleCollapse}
              className={clsx(
                "hidden md:flex items-center gap-3 h-9 px-3 rounded-[7px] text-[15px] font-semibold tracking-[0.008em] w-full text-secondary-content/85 hover:bg-secondary-content/[0.08] hover:text-secondary-content transition-all cursor-pointer border-0 bg-transparent",
                isCollapsed && "justify-center px-0",
              )}
              title={
                isCollapsed
                  ? t("common.sidebar.expand")
                  : t("common.sidebar.collapse")
              }
            >
              {isCollapsed ? (
                <ChevronRight size={17} className="flex-none" />
              ) : (
                <ChevronLeft size={17} className="flex-none" />
              )}
              {!isCollapsed && (
                <span className="flex-1 truncate text-left">
                  {t("common.sidebar.collapse")}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>
    </>
  );
};
