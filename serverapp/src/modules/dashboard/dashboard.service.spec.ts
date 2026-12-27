import { DashboardService } from "./dashboard.service";
import PermitModel from "../permit/model/permit.model";
import type { SidebarSection } from "src/shared/types/dashboard.type";

/**
 * Sidebar contract for Socius ERP: one flat tenant menu in a fixed order plus
 * the three platform-admin pillars. Combined screens (Cobros / Pagos and
 * Inventario) own their in-page tabs, so the rail advertises one entry each.
 */
const makeService = (
  activeModules: { key: string; name: string; icon: string | null }[] = [],
) =>
  new DashboardService({} as any, new PermitModel() as any, {
    listActive: async () => activeModules,
  } as any, {
    get: jest.fn().mockResolvedValue({
      cash: { shiftControl: true },
      routes: { enabled: true },
      inventory: { useRawMaterials: true, useServices: true },
    }),
  } as any);

const linksOf = (sections: SidebarSection[]): string[] =>
  sections.flatMap((section) => section.items.map((item) => item.link));

const titlesOf = (sections: SidebarSection[]): string[] =>
  sections.flatMap((section) => section.items.map((item) => item.title));

const BASE_PERMITS = ["PERMIT_DASHBOARD", "CLIENT_LIST_OWN", "PRODUCT_LIST_OWN"];

describe("DashboardService — entitlement-driven sidebar", () => {
  const ORIGINAL_FLAG = process.env.MODULE_FRAMEWORK_ENABLED;

  beforeEach(() => {
    process.env.MODULE_FRAMEWORK_ENABLED = "true";
  });

  afterAll(() => {
    if (ORIGINAL_FLAG === undefined) {
      delete process.env.MODULE_FRAMEWORK_ENABLED;
    } else {
      process.env.MODULE_FRAMEWORK_ENABLED = ORIGINAL_FLAG;
    }
  });

  it("renders the tenant menu as one flat section in the requested order", async () => {
    const sections = await makeService([
      { key: "CATALOG_ONLINE", name: "Tienda", icon: "store" },
      { key: "ORDERS", name: "Pedidos", icon: "shopping-bag" },
      { key: "STATIONS", name: "Espacios", icon: "building" },
      { key: "AGENDA", name: "Agenda", icon: "calendar" },
      { key: "ROUTES", name: "Rutas", icon: "route" },
    ]).getSidebarSections({
      id: "u1",
      permits: BASE_PERMITS,
      modules: ["CATALOG_ONLINE", "ORDERS", "STATIONS", "AGENDA", "ROUTES"],
      organizationId: "org-1",
    });

    expect(sections).toHaveLength(1);
    expect(sections[0].title).toBe("");
    expect(sections[0].items.map((item) => item.title)).toEqual([
      "common.sidebar.dashboard",
      "Vender",
      "Comprar",
      "Ventas",
      "Caja",
      "Clientes",
      "Proveedores",
      "Cobros / Pagos",
      "Finanzas",
      "Inventario",
      "Reportes",
      "Pedidos / Web",
    ]);
    expect(sections[0].items.map((item) => item.link)).toEqual([
      "/dashboard",
      "/dashboard/pos",
      "/dashboard/compras",
      "/dashboard/ventas",
      "/dashboard/caja",
      "/dashboard/clientes",
      "/dashboard/proveedores",
      "/dashboard/cobros-pagos",
      "/dashboard/finanzas",
      "/dashboard/inventario",
      "/dashboard/reportes",
      "/dashboard/pedidos",
    ]);
  });

  it("keeps only Inicio in the personal context", async () => {
    const sections = await makeService().getSidebarSections({
      id: "u1",
      permits: BASE_PERMITS,
      modules: [],
      organizationId: null,
    });

    expect(sections).toHaveLength(1);
    expect(titlesOf(sections)).toEqual(["common.sidebar.dashboard"]);
    expect(linksOf(sections)).toEqual(["/dashboard"]);
  });

  it("never renders the retired nutrition routes", async () => {
    const links = linksOf(
      await makeService([
        { key: "PORTFOLIO", name: "Portafolio", icon: null },
        { key: "COMMUNITY", name: "Comunidad", icon: null },
      ]).getSidebarSections({
        id: "u1",
        permits: BASE_PERMITS,
        modules: ["PORTFOLIO", "COMMUNITY", "INSTITUTIONAL_FOOD"],
        organizationId: "org-1",
      }),
    );

    expect(links).not.toContain("/dashboard/portfolio");
    expect(links).not.toContain("/dashboard/community");
    expect(links).not.toContain("/dashboard/institutional");
  });

  it("does not advertise the old split entries or secondary module screens", async () => {
    const links = linksOf(
      await makeService([{ key: "ORDERS", name: "Pedidos", icon: null }]).getSidebarSections({
        id: "u1",
        permits: BASE_PERMITS,
        modules: ["CATALOG_ONLINE", "ORDERS", "ROUTES"],
        organizationId: "org-1",
      }),
    );

    expect(links).toContain("/dashboard/pedidos");
    expect(links).toContain("/dashboard/caja");
    expect(links).toContain("/dashboard/finanzas");
    for (const hidden of [
      "/dashboard/tienda",
      "/dashboard/cuentas-por-cobrar",
      "/dashboard/cuentas-por-pagar",
      "/dashboard/productos",
      "/dashboard/materiales",
      "/dashboard/servicios",
      "/dashboard/rutas",
      "/dashboard/espacios",
      "/dashboard/agenda",
      "/dashboard/configuracion",
    ]) {
      expect(links).not.toContain(hidden);
    }
  });

  it("hides Pedidos / Web on plans without the storefront modules", async () => {
    const links = linksOf(
      await makeService([
        { key: "ORDERS", name: "Pedidos", icon: null },
      ]).getSidebarSections({
        id: "u1",
        permits: BASE_PERMITS,
        modules: ["ORDERS"],
        organizationId: "org-1",
      }),
    );
    expect(links).not.toContain("/dashboard/pedidos");
  });

  it("keeps the fixed global-role sections regardless of modules", async () => {
    const sections = await makeService().getSidebarSections({
      id: "admin-1",
      permits: ["PERMIT_DASHBOARD"],
      modules: [],
      isGlobalRole: true,
    });

    const links = linksOf(sections);
    expect(sections.length).toBeGreaterThan(0);
    expect(links).toContain("/dashboard/users");
    expect(links).not.toContain("/dashboard/campus");
    expect(links).not.toContain("/dashboard/universities");
  });

  it("offers the admin organizations screen from platform_config (BRANCHES grants)", async () => {
    const sections = await makeService().getSidebarSections({
      id: "admin-1",
      permits: ["PERMIT_DASHBOARD"],
      modules: [],
      isGlobalRole: true,
    });

    const platformConfig = sections.find(
      (section) => section.title === "common.sidebar.platform_config",
    );
    expect(platformConfig?.items.map((item) => item.link)).toContain(
      "/dashboard/admin/organizations",
    );
  });

  it("gives the admin only the three pillars: dashboard, users and settings", async () => {
    const sections = await makeService().getSidebarSections({
      id: "admin-1",
      permits: ["PERMIT_DASHBOARD"],
      modules: [],
      isGlobalRole: true,
    });

    const links = linksOf(sections);
    expect(links).toContain("/dashboard/analytics");
    expect(links).toContain("/dashboard/users");
    expect(links).toContain("/dashboard/admin/settings");
    expect(links).not.toContain("/dashboard");
    expect(links).not.toContain("/dashboard/pos");
  });

  it("drops the module catalog from the admin sidebar", async () => {
    const sections = await makeService([
      { key: "ATTENDANCE_CONTROL", name: "Asistencia", icon: "calendar" },
      { key: "INVENTORY", name: "Inventario", icon: "package" },
    ]).getSidebarSections({
      id: "admin-1",
      permits: ["PERMIT_DASHBOARD"],
      modules: [],
      isGlobalRole: true,
    });

    expect(
      sections.some((section) => section.title === "common.sidebar.modules"),
    ).toBe(false);
  });

  it("exposes the storefront tab only when a business module is entitled", () => {
    const service = makeService();

    expect(
      service
        .getTabs({ id: "u1", permits: [], modules: ["INVENTORY"] })
        .map((tab) => tab.link),
    ).toContain("/dashboard/portfolio");

    expect(
      service
        .getTabs({ id: "u1", permits: [], modules: [] })
        .map((tab) => tab.link),
    ).not.toContain("/dashboard/portfolio");
  });
});
