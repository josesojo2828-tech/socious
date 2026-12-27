import { Injectable, Optional } from "@nestjs/common";
import { PrismaService } from "nestjs-prisma";
import UserReporitory from "../user/repository/user.repository";
import PermitReporitory from "../permit/repository/permit.repository";
import { ModuleService } from "../module-framework/services/module.service";
import { TenantSettingsService } from "src/shared/services/tenant-settings.service";
import {
  SidebarItem,
  SidebarSection,
  TabItem,
} from "src/shared/types/dashboard.type";
import { User } from "src/shared/types/schema.types";

@Injectable()
export class DashboardService {
  constructor(
    private userRepository: UserReporitory,
    private permitRepository: PermitReporitory,
    private moduleService: ModuleService,
    private readonly tenantSettings: TenantSettingsService,
    @Optional() private readonly prisma?: PrismaService,
  ) { }

  async getSidebarSections({ id, permits, modules = [], isPremium = false, isGlobalRole = false, organizationId }: { id: string; permits: string[]; modules?: string[]; isPremium?: boolean; isGlobalRole?: boolean; organizationId?: string | null }): Promise<SidebarSection[]> {
    if (!permits || permits.length === 0) return [];

    const sections: SidebarSection[] = [];

    if (isGlobalRole) {
      // =========================================================================
      // SECCIONES PARA ADMIN / SUPERADMIN (isGlobalRole)
      // Tres pilares: dashboard de plataforma, usuarios y configuración.
      // Nada del ERP del tenant y nada de módulos/finanzas/feedback.
      // =========================================================================

      // 1. Dashboard de plataforma (métricas reales de /platform-stats).
      sections.push({
        title: "common.sidebar.general_analytics",
        icon: "dashboard",
        items: [
          {
            title: "common.sidebar.dashboard",
            icon: "clipboard2-data-fill",
            link: "/dashboard/analytics",
          },
        ],
      });

      // 2. Gestión de Usuarios
      sections.push({
        title: "common.sidebar.user_management",
        icon: "users",
        items: [
          {
            title: "common.sidebar.users",
            icon: "people-fill",
            link: "/dashboard/users",
          },
        ],
      });

      // 3. Configuración de Plataforma
      sections.push({
        title: "common.sidebar.platform_config",
        icon: "settings",
        items: [
          {
            title: "common.sidebar.system_settings",
            icon: "settings",
            link: "/dashboard/admin/settings",
          },
          {
            title: "common.sidebar.countries",
            icon: "globe",
            link: "/dashboard/admin/countries",
          },
          {
            title: "common.sidebar.permits",
            icon: "permit",
            link: "/dashboard/permits",
          },
          {
            title: "Organizaciones",
            icon: "building",
            link: "/dashboard/admin/organizations",
          },
          {
            title: "common.sidebar.subscription_plans",
            icon: "fingerprint",
            link: "/dashboard/subscription",
          },
          {
            title: "common.sidebar.active_subscriptions",
            icon: "fingerprint",
            link: "/dashboard/users/subscriptions",
          },
          {
            title: "Tutoriales",
            icon: "video",
            link: "/dashboard/admin/tutorials",
          },
        ],
      });
    } else {
      // =========================================================================
      // SECCIONES DEL TENANT (no global)
      // =========================================================================

      // =========================================================================
      // SECCIONES DEL TENANT (no global)
      //
      // Un solo grupo plano con el menú diario del negocio. Las pantallas que
      // agrupan varias vistas (Cobros / Pagos e Inventario) exponen sus propias
      // pestañas; el resto de las rutas sigue existiendo, pero no se anuncia en
      // el rail.
      // =========================================================================
      const tenantItems: SidebarItem[] = [
        {
          title: "common.sidebar.dashboard",
          icon: "clipboard2-data-fill",
          link: "/dashboard",
        },
      ];

      // ERP entries require an organization: without one every mutation
      // answers 403, so the sidebar must not advertise them. The personal
      // context keeps the general panel only.
      if (organizationId) {
        tenantItems.push(
          {
            title: "Vender",
            icon: "calculator",
            link: "/dashboard/pos",
          },
          {
            title: "Comprar",
            icon: "archive",
            link: "/dashboard/compras",
          },
          {
            title: "Ventas",
            icon: "receipt",
            link: "/dashboard/ventas",
          },
          {
            title: "Caja",
            icon: "wallet",
            link: "/dashboard/caja",
          },
          {
            title: "Clientes",
            icon: "users",
            link: "/dashboard/clientes",
          },
          {
            title: "Proveedores",
            icon: "store",
            link: "/dashboard/proveedores",
          },
          {
            title: "Cobros / Pagos",
            icon: "credit-card",
            link: "/dashboard/cobros-pagos",
          },
          {
            title: "Finanzas",
            icon: "arrows-down-up",
            link: "/dashboard/finanzas",
          },
          {
            title: "Inventario",
            icon: "package",
            link: "/dashboard/inventario",
          },
          {
            title: "Reportes",
            icon: "bar-chart",
            link: "/dashboard/reportes",
          },
          ...(modules.includes("CATALOG_ONLINE") && modules.includes("ORDERS")
            ? [
                {
                  title: "Pedidos / Web",
                  icon: "shopping-bag",
                  link: "/dashboard/pedidos",
                },
              ]
            : []),
        );
      }

      sections.push({
        title: "",
        icon: "menu",
        items: tenantItems,
      });
    }

    return sections;
  }

  getTabs({ id, permits, modules = [], isGlobalRole = false }: { id: string; permits: string[]; modules?: string[]; isGlobalRole?: boolean }) {
    const tabs: TabItem[] = [];
    const hasModule = (key: string) => modules.includes(key);

    if (permits.includes(this.permitRepository.PERMIT_DASHBOARD_TAB_OVERVIEW))
      tabs.push({
        title: "dashboard.tabs.overview",
        icon: "clipboard2-data-fill",
        link: "/dashboard",
      });
    if (permits.includes(this.permitRepository.PERMIT_DASHBOARD_TAB_ANALYTICS))
      tabs.push({
        title: "dashboard.tabs.analytics",
        icon: "chart-bar-fill",
        link: "/dashboard/analytics",
      });
    if (permits.includes(this.permitRepository.PERMIT_DASHBOARD_TAB_REPORTS))
      tabs.push({
        title: "dashboard.tabs.reports",
        icon: "file-text-fill",
        link: "/dashboard/reports",
      });
    if (permits.includes(this.permitRepository.PERMIT_DASHBOARD_TAB_ALERTS))
      tabs.push({
        title: "dashboard.tabs.alerts",
        icon: "bell-fill",
        link: "/dashboard/alerts",
      });
    if (permits.includes(this.permitRepository.PERMIT_DASHBOARD_TAB_EXPORT))
      tabs.push({
        title: "dashboard.tabs.export",
        icon: "file-arrow-down-fill",
        link: "/dashboard/export",
      });
    if (permits.includes(this.permitRepository.PERMIT_DASHBOARD_TAB_SETTINGS))
      tabs.push({
        title: "dashboard.tabs.settings",
        icon: "gear-fill",
        link: "/dashboard/settings",
      });
    if (
      permits.includes(this.permitRepository.PERMIT_DASHBOARD_TAB_WEBSITE) ||
      hasModule("INVENTORY") ||
      hasModule("POS") ||
      isGlobalRole
    )
      tabs.push({
        title: "dashboard.tabs.website",
        icon: "globe",
        link: "/dashboard/portfolio",
      });

    if (permits.includes(this.permitRepository.ACTIVITY_FEED))
      tabs.push({
        title: "dashboard.tabs.activity",
        icon: "activity",
        link: "/dashboard/activity",
      });

    // if(permits.includes(this.permitRepository.MY_CURRENT_ACTION_ADMINISTRATION)) tabs.push({ title: 'dashboard.tabs.user_action.administration', icon: 'administration', link: '/dashboard/' });
    // if(permits.includes(this.permitRepository.MY_CURRENT_ACTION_PAYMENT_METHOD)) tabs.push({ title: 'dashboard.tabs.user_action.payment_method', icon: 'payment-method', link: '/dashboard/payment-method' });
    // if(permits.includes(this.permitRepository.MY_CURRENT_ACTION_SUBSCRIPTION)) tabs.push({ title: 'dashboard.tabs.user_action.subscription', icon: 'card-fill', link: '/dashboard/subscription' });
    // if(permits.includes(this.permitRepository.MY_CURRENT_ACTION_WALLET)) tabs.push({ title: 'dashboard.tabs.user_action.wallet', icon: 'wallet-fill', link: '/dashboard/wallet' });

    return tabs;
  }

  getUserTabs({ id, permits }: { id: string; permits: string[] }) {
    const tabs: TabItem[] = [];

    if (
      permits.includes(this.permitRepository.MY_CURRENT_ACTION_ADMINISTRATION)
    )
      tabs.push({
        title: "dashboard.tabs.user_action.administration",
        icon: "administration",
        link: "/dashboard/",
      });
    if (
      permits.includes(this.permitRepository.MY_CURRENT_ACTION_ADMINISTRATION)
    )
      tabs.push({
        title: "dashboard.tabs.user_action.profile",
        icon: "profile",
        link: "/dashboard/profile",
      });

    // Payment method, subscription and wallet tabs removed: those live on
    // sub.nutringest.com now (see ODD `sub-webapp`).

    return tabs;
  }

  getCards() {
    return [
      {
        title: "Dashboard",
        icon: "clipboard2-data-fill",
        link: "/dashboard",
        badge: "New",
        badgeColor: "bg-emerald-100 text-emerald-600",
      },
      {
        title: "Users",
        icon: "people-fill",
        link: "/dashboard/users",
        badge: "New",
        badgeColor: "bg-green-100 text-green-600",
      },
      {
        title: "Files",
        icon: "archive",
        link: "/dashboard/files",
        badge: "New",
        badgeColor: "bg-yellow-100 text-yellow-600",
      },
      // Wallet, Payment Methods and Subscriptions cards removed: those live
      // on sub.nutringest.com now (see ODD `sub-webapp`).
    ];
  }
}
