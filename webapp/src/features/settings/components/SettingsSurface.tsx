"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import {
  Bell,
  Loader2,
  Save,
  Settings2,
  Truck,
  Wallet,
  Map,
  Coins,
  TruckElectric,
  Building2,
  Sparkles,
  Boxes,
  Briefcase,
  Store,
  Upload,
  BadgeDollarSign,
  Beef,
  CreditCard,
  MessageCircle,
  Palette,
  RotateCcw,
} from "lucide-react";
import { apiClient } from "@/shared/api/api.client";
import { useToastStore } from "@/shared/store/ui/useToastStore";
import { useAuthStore } from "@/shared/store/auth/useAuthStore";
import { useWorkspaceStore } from "@/shared/store/workspace/useWorkspaceStore";
import { Toggle } from "@/shared/components/atoms/Toggle";
import { Checkbox } from "@/shared/components/atoms/Checkbox";
import { SectionCard, SectionRow } from "@/shared/components/molecules/SectionCard";
import {
  BTN_GHOST,
  CTA_BRASS,
  INPUT,
  LABEL_SM,
} from "@/shared/lib/maison-style";
import {
  getTenantSettings,
  updateTenantSettings,
} from "@/features/settings/services/settings.service";
import { ShippingEndpoints } from "@/features/shipping/services/shipping.endpoints";
import { BranchEndpoints } from "@/features/branches/services/branches.endpoints";
import type { Branch } from "@/features/branches/types/branch.type";
import {
  branchSummary,
  buildBranchPayload,
  validateBranchForm,
  visibleBranches,
} from "@/features/branches/lib/branch-form";
import { PlanEndpoints } from "@/features/plans/services/plans.endpoints";
import {
  SettingsScopeProvider,
  useSettingsApi,
} from "../lib/settings-scope";
import {
  canSeeSettingsSection,
  isPlatformAdmin,
} from "../lib/settings-visibility";
import { organizationsService } from "@/features/organizations/service/organizations.service";
import { UnitsPanel } from "@/features/units/components/UnitsPanel";
import { SizesPanel } from "@/features/sizes/components/SizesPanel";
import { DecimalInput } from "@/shared/components/atoms/DecimalInput";
import { CategoriesPanel } from "@/features/categories/components/CategoriesPanel";
import {
  CreditSettingsPanel,
  NotificationsPanel,
  PaymentMethodsPanel,
  ReturnReasonsPanel,
} from "@/features/settings/components/SalesSettingsPanels";
import { CasheaSettingsPanel } from "./CasheaSettingsPanel";
import { OrganizationDashboardView } from "@/features/organization/components/OrganizationDashboardView";
import { IdentityPanel } from "@/features/identity/components/IdentityPanel";
import { PLAN_ORDER, type Plan } from "@/features/plans/types/plan.type";
import {
  COLLECTION_MESSAGE_MAX_LENGTH,
  COLLECTION_MESSAGE_PREVIEW_DATA,
  COLLECTION_MESSAGE_VARIABLES,
  DEFAULT_COLLECTION_MESSAGE,
  renderCollectionMessage,
} from "@/features/settings/lib/collection-message";
import {
  applySettingsPatch,
  patchAgency,
  patchCashShiftControl,
  patchCoordination,
  patchCurrency,
  patchDeliveryEnabled,
  patchDeliveryFee,
  patchFulfillmentType,
  patchInventoryUseRawMaterials,
  patchInventoryUseServices,
  patchStorefrontWhatsapp,
  patchRoutesEnabled,
} from "@/features/settings/lib/settings-form";
import {
  COORDINATION_LABELS,
  CURRENCY_LABELS,
  FULFILLMENT_TYPE_LABELS,
  type CoordinationMethod,
  type CurrencyVisibilityKey,
  type FulfillmentType,
  type TenantSettings,
  type TenantSettingsPatch,
} from "@/features/settings/types/tenant-settings.type";

interface ShippingAgency {
  id: string;
  key: string;
  name: string;
}

type SettingsTabKey =
  | "general"
  | "identity"
  | "organization"
  | "store"
  | "inventory"
  | "payments"
  | "cashea"
  | "credit"
  | "returns"
  | "notifications";

/** Card blanca redondeada del lenguaje de settings (ver settings.jpg). */
function SectionPanel(props: ComponentProps<typeof SectionCard>) {
  return <SectionCard variant="soft" {...props} />;
}

/**
 * Tenant configuration (S4): the six checks the backend exposes at
 * GET/PATCH /api/settings. Every change is saved immediately and optimistically;
 * a rejected patch (the backend validates strictly) restores the previous value.
 * S5 restyle: Maison chrome (eyebrow header, brass tabs, hairline cards); the
 * tabs, panels, gates and every save/patch call stay untouched.
 */
export interface SettingsSurfaceProps {
  /**
   * Organización que se configura. `null` = la del workspace activo (pantalla
   * del cliente). Con un id, cada request viaja con `X-Workspace-Id`: así el
   * admin edita al cliente desde la ficha sin cambiar de contexto.
   */
  organizationId?: string | null;
  /** Nombre del cliente para el encabezado. */
  organizationName?: string | null;
  /** Slug público del cliente (la tienda muestra su URL, no la del admin). */
  organizationSlug?: string | null;
  /** Dentro de otra pantalla (ficha): sin el atajo a Carga inicial. */
  embedded?: boolean;
}

export function SettingsSurface({
  organizationId = null,
  organizationName = null,
  organizationSlug = null,
  embedded = false,
}: SettingsSurfaceProps = {}) {
  const { addToast } = useToastStore();
  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);
  const user = useAuthStore((s) => s.user);
  /** Un CLINIC_ADMIN del cliente NO es admin de plataforma (S3). */
  const platformAdmin = isPlatformAdmin(user);
  const api = useSettingsApi();
  const [settings, setSettings] = useState<TenantSettings | null>(null);
  const [agencies, setAgencies] = useState<ShippingAgency[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [tab, setTab] = useState<SettingsTabKey>("general");

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get("tab");
      if (
        tabParam &&
        [
          "general",
          "identity",
          "organization",
          "store",
          "inventory",
          "payments",
          "cashea",
          "credit",
          "returns",
          "notifications",
        ].includes(tabParam)
      ) {
        setTab(tabParam as SettingsTabKey);
      }
    }
  }, []);
  const [whatsappInput, setWhatsappInput] = useState<string>("");
  const [paymentsInstructions, setPaymentsInstructions] = useState<string>("");
  const [collectionMessage, setCollectionMessage] = useState<string>(
    DEFAULT_COLLECTION_MESSAGE,
  );
  const collectionMessageRef = useRef<HTMLTextAreaElement>(null);
  /** Flag mayorista (S1): solo el admin lo escribe, va por su propio endpoint. */
  const [isWholesaler, setIsWholesaler] = useState<boolean>(false);
  const [wholesalerBusy, setWholesalerBusy] = useState<boolean>(false);
  /** Flag carnes y procesados (S1): solo admin plataforma. */
  const [isMeatProcessing, setIsMeatProcessing] = useState<boolean>(false);
  const [meatProcessingBusy, setMeatProcessingBusy] = useState<boolean>(false);
  const [branchName, setBranchName] = useState<string>("");
  const [branchAddress, setBranchAddress] = useState<string>("");

  useEffect(() => {
    if (settings) setWhatsappInput(settings.storefront?.whatsapp ?? "");
  }, [settings]);

  useEffect(() => {
    if (settings) {
      setPaymentsInstructions(settings.payments?.instructions ?? "");
      setCollectionMessage(
        settings.payments?.collectionMessage ?? DEFAULT_COLLECTION_MESSAGE,
      );
      setIsWholesaler(Boolean(settings.wholesaler));
      setIsMeatProcessing(Boolean(settings.meatProcessing ?? settings.isMeatProcessing));
    }
  }, [settings]);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const [current, agencyList, branchList, planPage] = await Promise.all([
          getTenantSettings(organizationId),
          api.get<ShippingAgency[]>(ShippingEndpoints.agencies),
          api
            .get<Branch[]>(BranchEndpoints.list)
            .catch(() => ({ data: [] as Branch[] })),
          api
            .get<{ list: Plan[] }>(PlanEndpoints.list, {
              params: { limit: 20, selected: true },
            })
            .catch(() => ({ data: { list: [] as Plan[] } })),
        ]);
        if (cancelled) return;
        setSettings(current);
        setAgencies(agencyList.data);
        setBranches(branchList.data);
        setPlans(planPage.data.list ?? []);
      } catch {
        if (!cancelled) {
          addToast({
            type: "error",
            title: "Configuración",
            message: "No se pudo cargar la configuración del negocio.",
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [addToast, api, organizationId]);

  const save = async (
    build: (current: TenantSettings) => TenantSettingsPatch,
  ): Promise<void> => {
    if (!settings) return;

    const patch = build(settings);
    const previous = settings;
    setSettings(applySettingsPatch(settings, patch));
    setSaving(true);

    try {
      const fresh = await updateTenantSettings(patch, organizationId);
      setSettings(fresh);
      // Solo los ajustes que alimentan el sidebar (caja, rutas, tienda,
      // inventario) justifican refrescarlo. El resto se queda en su lugar:
      // nada de recargar la sesión entera ni volver a pintar toda la lista.
      if (patch.cash || patch.routes || patch.storefront || patch.inventory) {
        void useAuthStore.getState().refreshSidebar();
      }
    } catch (error) {
      setSettings(previous);
      // The plan/organization gates answer 403 with the explanation — show it as is.
      const message =
        (error as { response?: { data?: { message?: string } } })?.response?.data
          ?.message ?? "No se pudo guardar el cambio. Volvemos al valor anterior.";
      addToast({
        type: "error",
        title: "Configuración",
        message,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateBranch = async (): Promise<void> => {
    const validation = validateBranchForm(branchName);
    if (validation) {
      addToast({ type: "warning", title: "Sucursales", message: validation });
      return;
    }

    setSaving(true);
    try {
      await api.post(
        BranchEndpoints.list,
        buildBranchPayload(branchName, branchAddress),
      );
      const { data } = await api.get<Branch[]>(BranchEndpoints.list);
      setBranches(data);
      setBranchName("");
      setBranchAddress("");
      addToast({
        type: "success",
        title: "Sucursales",
        message: "Sucursal creada.",
      });
    } catch (error) {
      // The plan capacity gate answers 409 with the explanation — show it as is.
      const message =
        (error as { response?: { data?: { message?: string } } })?.response?.data
          ?.message ?? "No se pudo crear la sucursal.";
      addToast({ type: "error", title: "Sucursales", message });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
      </div>
    );
  }

  if (!settings) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-2 text-center">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          No se pudo cargar la configuración.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className={BTN_GHOST}
        >
          <Settings2 className="h-4 w-4" /> Reintentar
        </button>
      </div>
    );
  }

  const fulfillmentTypes = Object.keys(
    FULFILLMENT_TYPE_LABELS,
  ) as FulfillmentType[];
  const currencyKeys = Object.keys(CURRENCY_LABELS) as CurrencyVisibilityKey[];
  const coordinationMethods = Object.keys(
    COORDINATION_LABELS,
  ) as CoordinationMethod[];
  // Shipping, delivery and routes live in the AVANZADO+ plans; a Básico
  // tenant never sees the switches for features their plan does not include.
  const planModules = settings.planModules ?? [];
  const canManageShipping = planModules.includes("SHIPPING");
  const canManageRoutes = planModules.includes("ROUTES");
  // The public storefront is AVANZADO+ (`CATALOG_ONLINE`); Básico must not
  // see the tab at all, not even a disabled one.
  const canManageStore = planModules.includes("CATALOG_ONLINE");
  // Identity belongs to the active workspace. When an admin configures another
  // client's organization from the user detail, that panel is not available
  // here (its endpoints are scoped to the active workspace, not X-Workspace-Id).
  const canManageIdentity =
    !organizationId && activeWorkspace?.type === "ORGANIZATION";
  // STUDIO bundles materials + services: both switches ship ON and stay
  // locked, so the plan's promise is not undone by an accidental toggle.
  const isStudioPlan = settings.planId === "STUDIO";
  // Unpublished plans (`selected === false`) stay out of the settings grid; a
  // missing flag counts as published so an older backend cannot empty it.
  const publishedPlans = plans.filter((plan) => plan.selected !== false);

  const targetOrganizationId = organizationId ?? activeWorkspace?.id ?? null;

  const toggleWholesaler = async (next: boolean): Promise<void> => {
    if (!targetOrganizationId) return;
    setWholesalerBusy(true);
    const previous = isWholesaler;
    setIsWholesaler(next);
    try {
      await organizationsService.setWholesaler(targetOrganizationId, next);
      addToast({
        type: "success",
        title: "Mayorista",
        message: next
          ? "El cliente ahora carga precios de mayoreo."
          : "El cliente deja de usar precios de mayoreo.",
      });
    } catch (error) {
      setIsWholesaler(previous);
      addToast({
        type: "error",
        title: "Mayorista",
        message:
          (error as { response?: { data?: { message?: string } } })?.response
            ?.data?.message ?? "No se pudo cambiar el flag mayorista.",
      });
    } finally {
      setWholesalerBusy(false);
    }
  };

  const insertCollectionVariable = (token: string): void => {
    const el = collectionMessageRef.current;
    const current = collectionMessage;
    const start = el?.selectionStart ?? current.length;
    const end = el?.selectionEnd ?? current.length;
    const next = (
      current.slice(0, start) +
      token +
      current.slice(end)
    ).slice(0, COLLECTION_MESSAGE_MAX_LENGTH);
    setCollectionMessage(next);
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      const cursor = Math.min(start + token.length, next.length);
      el.setSelectionRange(cursor, cursor);
    });
  };

  const toggleMeatProcessing = async (next: boolean): Promise<void> => {
    if (!targetOrganizationId) return;
    setMeatProcessingBusy(true);
    const previous = isMeatProcessing;
    setIsMeatProcessing(next);
    try {
      await organizationsService.setMeatProcessing(targetOrganizationId, next);
      addToast({
        type: "success",
        title: "Carnes y Procesados",
        message: next
          ? "Módulo de carnicería y despiece activado para el cliente."
          : "Módulo de carnicería y despiece desactivado.",
      });
    } catch (error) {
      setIsMeatProcessing(previous);
      addToast({
        type: "error",
        title: "Carnes y Procesados",
        message:
          (error as { response?: { data?: { message?: string } } })?.response
            ?.data?.message ?? "No se pudo cambiar el tipo de empresa.",
      });
    } finally {
      setMeatProcessingBusy(false);
    }
  };

  const settingsTabs: { key: SettingsTabKey; label: string; icon: LucideIcon }[] = [
    { key: "general", label: "General", icon: Settings2 },
    ...(canManageIdentity
      ? [{ key: "identity" as const, label: "Identidad", icon: Palette }]
      : []),
    { key: "organization", label: "Organización y Equipo", icon: Building2 },
    ...(canManageStore && canSeeSettingsSection("store", platformAdmin)
      ? [{ key: "store" as const, label: "Tienda", icon: Store }]
      : []),
    { key: "inventory", label: "Inventario", icon: Boxes },
    { key: "payments", label: "Pagos", icon: Wallet },
    { key: "cashea", label: "Cashea (BNPL)", icon: CreditCard },
    { key: "credit", label: "Ventas a crédito", icon: BadgeDollarSign },
    ...(canSeeSettingsSection("returns", platformAdmin)
      ? [{ key: "returns" as const, label: "Devoluciones", icon: RotateCcw }]
      : []),
    ...(planModules.includes("NOTIFICATIONS") &&
    canSeeSettingsSection("notifications", platformAdmin)
      ? [{ key: "notifications" as const, label: "Notificaciones", icon: Bell }]
      : []),
  ];

  return (
    <SettingsScopeProvider organizationId={organizationId}>
      <div
        className={
          embedded
            ? "space-y-6"
            : "-m-4 md:-m-6 min-h-[calc(100vh-4rem)] bg-[#f6f8fc] p-4 md:p-6 dark:bg-slate-950"
        }
      >
        <div
          className={
            embedded
              ? "space-y-6"
              : "mx-auto w-full max-w-[1500px] space-y-6"
          }
        >
          <header className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-4">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 bg-white text-secondary shadow-[0_14px_30px_-22px_rgba(15,23,42,0.35)] dark:border-white/10 dark:bg-slate-900">
                <Settings2 size={27} />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                  <span className="max-w-[220px] truncate">
                    {organizationName ?? activeWorkspace?.name ?? "Socius ERP"}
                  </span>
                  <span
                    className="h-1 w-1 rounded-full bg-primary"
                    aria-hidden
                  />
                  <span>
                    {organizationId ? "Configurando cliente" : "Ajustes"}
                  </span>
                  <span
                    className="h-1 w-1 rounded-full bg-primary"
                    aria-hidden
                  />
                  <span className="font-mono normal-case tracking-normal">
                    {planModules.length} módulos
                  </span>
                </div>
                <h1 className="mt-1 text-[30px] font-bold leading-none tracking-[-0.025em] text-brand-ink dark:text-slate-50">
                  Configuración
                </h1>
                <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                  Personaliza y administra tu negocio. Los cambios se guardan
                  solos.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-2 rounded-full border border-slate-200/80 bg-white px-3.5 py-2 text-xs font-medium text-slate-600 shadow-[0_10px_24px_-20px_rgba(15,23,42,0.4)] dark:border-white/10 dark:bg-slate-900 dark:text-slate-300">
                {saving ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Guardando…
                  </>
                ) : (
                  <>
                    <Save className="h-3.5 w-3.5 text-emerald-600" /> Guardado
                  </>
                )}
              </span>
              {embedded ? null : (
                <Link
                  href="/dashboard/configuracion/init"
                  className="inline-flex items-center gap-2 rounded-full border border-slate-200/80 bg-white px-4 py-2 text-xs font-semibold text-secondary shadow-[0_10px_24px_-20px_rgba(15,23,42,0.4)] transition-colors hover:border-secondary/30 hover:bg-secondary/[0.04] dark:border-white/10 dark:bg-slate-900 dark:text-slate-100"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Carga inicial
                </Link>
              )}
            </div>
          </header>

          <nav
            aria-label="Secciones de configuración"
            className="flex flex-wrap gap-2.5"
          >
            {settingsTabs.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                aria-current={tab === key ? "page" : undefined}
                className={
                  tab === key
                    ? "inline-flex items-center gap-2 rounded-[16px] bg-secondary px-4 py-2.5 text-sm font-semibold text-secondary-content shadow-[0_12px_26px_-14px_rgba(38,26,102,0.65)]"
                    : "inline-flex items-center gap-2 rounded-[16px] bg-secondary/[0.06] px-4 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-secondary/[0.1] hover:text-secondary dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
                }
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}
          </nav>

          {tab === "general" ? (
            <div className="grid items-start gap-5 lg:grid-cols-2">
      {platformAdmin && targetOrganizationId ? (
        <SectionPanel
          icon={<BadgeDollarSign className="h-5 w-5" />}
          title="Mayorista"
          description="El cliente carga mínimo y costo por unidad de mayoreo en sus productos y materiales. La venta aplica ese precio sola cuando la cantidad llega al mínimo."
        >
          <SectionRow
            label="Vender a precio de mayoreo"
            hint={
              isWholesaler
                ? "Activo: los formularios muestran mayoreo y las ventas lo aplican por cantidad."
                : "Inactivo: los campos de mayoreo no se muestran y las ventas usan el precio de venta."
            }
          >
            <Toggle
              checked={isWholesaler}
              disabled={wholesalerBusy}
              onChange={(event) => void toggleWholesaler(event.target.checked)}
            />
          </SectionRow>
        </SectionPanel>
      ) : null}

      {platformAdmin && targetOrganizationId ? (
        <SectionPanel
          icon={<Beef className="h-5 w-5" />}
          title="Carnes y Procesados"
          description="Habilita el módulo de carnicería: compra en canal, despiece de animales/piezas, balance de masa y cálculo de mermas."
        >
          <SectionRow
            label="Módulo de Carnes y Despiece"
            hint={
              isMeatProcessing
                ? "Activo: el cliente puede registrar compra de canales y despiece a cortes con cálculo de merma."
                : "Inactivo: la organización trabaja con el inventario estándar."
            }
          >
            <Toggle
              checked={isMeatProcessing}
              disabled={meatProcessingBusy}
              onChange={(event) => void toggleMeatProcessing(event.target.checked)}
            />
          </SectionRow>
        </SectionPanel>
      ) : null}

      {canSeeSettingsSection("cash", platformAdmin) ? (
      <SectionPanel
        icon={<Wallet className="h-5 w-5" />}
        title="Caja"
        description="Con el control activo cada turno se abre y se cierra; apagado, la caja queda siempre activa y el cuadre es diario."
      >
        <SectionRow
          label="Control de apertura y cierre de caja"
          hint="Recomendado para comercios establecidos con arqueo por turno."
        >
          <Toggle
            checked={settings.cash.shiftControl}
            onChange={() => void save(patchCashShiftControl)}
          />
        </SectionRow>
      </SectionPanel>
      ) : null}

      <SectionPanel
        icon={<Coins className="h-5 w-5" />}
        title="Monedas visibles"
        description="Solo cambia lo que se muestra: los montos siempre se guardan en USD, Bs y USDT."
      >
        <div className="grid sm:grid-cols-2 gap-x-6">
          {currencyKeys.map((key) => (
            <SectionRow key={key} label={CURRENCY_LABELS[key]}>
              <Checkbox
                checked={settings.currencies[key]}
                onChange={(event) =>
                  void save((current) =>
                    patchCurrency(current, key, event.target.checked),
                  )
                }
              />
            </SectionRow>
          ))}
        </div>
      </SectionPanel>

      {canManageShipping && canSeeSettingsSection("shipping", platformAdmin) ? (
        <>
      <SectionPanel
        icon={<Truck className="h-5 w-5" />}
        title="Tipos de entrega"
        description="Lo que el cliente puede elegir al hacer el pedido, y cómo se coordina la entrega."
      >
        <div className="grid sm:grid-cols-2 gap-x-6">
          {fulfillmentTypes.map((type) => {
            const enabled = settings.fulfillment.enabledTypes.includes(type);
            return (
              <SectionRow key={type} label={FULFILLMENT_TYPE_LABELS[type]}>
                <Checkbox
                  checked={enabled}
                  onChange={(event) =>
                    void save((current) =>
                      patchFulfillmentType(current, type, event.target.checked),
                    )
                  }
                />
              </SectionRow>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
          Sin ningún tipo marcado, todos los pedidos se coordinan con el dueño.
        </p>
        <div className="mt-3 flex items-center justify-between gap-4 border-t border-[#261a66]/10 pt-3 dark:border-white/10">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            Coordinación por defecto
          </p>          <select
            className={`w-auto ${INPUT}`}
            value={settings.fulfillment.coordination}
            onChange={(event) =>
              void save((current) =>
                patchCoordination(
                  current,
                  event.target.value as CoordinationMethod,
                ),
              )
            }
          >
            {coordinationMethods.map((method) => (
              <option key={method} value={method}>
                {COORDINATION_LABELS[method]}
              </option>
            ))}
          </select>
        </div>
      </SectionPanel>

      <SectionPanel
        icon={<TruckElectric className="h-5 w-5" />}
        title="Agencias de envío"
        description="Las agencias habilitadas son las que el cliente elige al pedir envío."
      >
        {agencies.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Todavía no hay agencias cargadas.
          </p>
        ) : (
          <div className="grid sm:grid-cols-2 gap-x-6">
            {agencies.map((agency) => (
              <SectionRow key={agency.id} label={agency.name}>
                <Checkbox
                  checked={settings.shipping.enabledAgencies.includes(
                    agency.key,
                  )}
                  onChange={(event) =>
                    void save((current) =>
                      patchAgency(current, agency.key, event.target.checked),
                    )
                  }
                />
              </SectionRow>
            ))}
          </div>
        )}
      </SectionPanel>

      <SectionPanel
        icon={<Truck className="h-5 w-5" />}
        title="Delivery"
        description="Cobro de envío a domicilio; el monto se congela en cada pedido."
      >
        <SectionRow label="Habilitar delivery">
          <Toggle
            checked={settings.delivery.enabled}
            onChange={(event) =>
              void save((current) =>
                patchDeliveryEnabled(current, event.target.checked),
              )
            }
          />
        </SectionRow>
        <SectionRow label="Costo del delivery (USD)" hint="Se aplica a los pedidos de tipo delivery.">
          <DecimalInput
            mode="money"
            disabled={!settings.delivery.enabled}
            value={settings.delivery.feeUSD}
            onValueChange={(text) =>
              void save(() => patchDeliveryFee(Number(text) || 0))
            }
            className={`w-28 font-mono tabular-nums disabled:opacity-50 ${INPUT}`}
          />
        </SectionRow>
      </SectionPanel>
        </>
      ) : null}

      {canManageRoutes && canSeeSettingsSection("routes", platformAdmin) ? (
        <SectionPanel
          icon={<Map className="h-5 w-5" />}
          title="Rutas de entrega"
          description="Agrupa los pedidos de un día en una ruta. Al habilitarlo aparece la opción en el menú lateral."
        >
          <SectionRow label="Trabajar por rutas">
            <Toggle
              checked={settings.routes.enabled}
              onChange={(event) =>
                void save((current) =>
                  patchRoutesEnabled(current, event.target.checked),
                )
              }
            />
          </SectionRow>
        </SectionPanel>
      ) : null}

      {settings?.manualGrants?.includes("BRANCHES") ? (
      <SectionPanel
        icon={<Building2 className="h-5 w-5" />}
        title="Sucursales"
        description={`${branchSummary(branches).included} incluida(s) en tu plan · ${branchSummary(branches).extra} creada(s)`}
      >
        {visibleBranches(branches).length > 0 ? (
          <div className="mb-3 space-y-1">
            {visibleBranches(branches).map((branch) => (
              <SectionRow
                key={branch.id}
                label={branch.name}
                hint={branch.address ?? "Sin dirección"}
              >
                <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  {(branch._count?.sales ?? 0)} venta(s) ·{" "}
                  {(branch._count?.orders ?? 0)} pedido(s)
                </span>
              </SectionRow>
            ))}
          </div>
        ) : (
          <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">
            Tu plan trae una sucursal activa desde la creación del negocio. Las
            sucursales adicionales se suman acá.
          </p>
        )}

        <div className="flex flex-wrap items-end gap-3 border-t border-[#261a66]/10 pt-3 dark:border-white/10">
          <label className={LABEL_SM}>
            Nueva sucursal
            <input
              type="text"
              value={branchName}
              onChange={(event) => setBranchName(event.target.value)}
              placeholder="Sucursal Norte"
              className={`mt-1 w-56 ${INPUT}`}
            />
          </label>
          <label className={LABEL_SM}>
            Dirección (opcional)
            <input
              type="text"
              value={branchAddress}
              onChange={(event) => setBranchAddress(event.target.value)}
              placeholder="Av. Principal 123"
              className={`mt-1 w-64 ${INPUT}`}
            />
          </label>
          <button
            type="button"
            disabled={saving || !branchName.trim()}
            onClick={() => void handleCreateBranch()}
            className={`px-4 py-2 text-sm ${CTA_BRASS}`}
          >
            Agregar sucursal
          </button>
        </div>
      </SectionPanel>
      ) : null}

      {canSeeSettingsSection("plans", platformAdmin) ? (
      <SectionPanel
        icon={<Sparkles className="h-5 w-5" />}
        title="Planes"
        description="Precios por usuario y mes; se cambian desde la plataforma, no desde acá."
      >
        {(() => {
          const currentPlanId = settings?.planId ?? null;
          const currentPlan =
            publishedPlans.find((plan) => plan.id === currentPlanId) ?? null;
          return (
            <>
              <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">
                Suscripción actual:{" "}
                <span className="font-semibold text-[#0f0a26] dark:text-slate-100">
                  {currentPlan?.name ?? "Sin plan activo"}
                </span>
              </p>
              {publishedPlans.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  No se pudieron cargar los planes.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-3">
                  {[...publishedPlans]
                    .sort((a, b) => {
                      const order = (plan: Plan) => {
                        const index = PLAN_ORDER.indexOf(
                          plan.id as (typeof PLAN_ORDER)[number],
                        );
                        return index === -1 ? 99 : index;
                      };
                      return order(a) - order(b);
                    })
                    .map((plan) => {
                      const isCurrent = plan.id === currentPlanId;
                      return (
                        <div
                          key={plan.id}
                          aria-current={isCurrent ? "true" : undefined}
                          className={`rounded-xl border p-3 transition-colors ${
                            isCurrent
                              ? "border-[#ef5f18] bg-[#ef5f18]/5 ring-2 ring-[#ef5f18]/25 dark:border-[#ffb594]"
                              : "border-[#261a66]/12 dark:border-white/10"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-semibold text-[#0f0a26] dark:text-slate-100">
                              {plan.name}
                            </p>
                            {isCurrent ? (
                              <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-emerald-700 dark:text-emerald-300">
                                Plan actual
                              </span>
                            ) : plan.badge ? (
                              <span className="rounded-full border border-[#ef5f18]/40 bg-[#ef5f18]/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#c24a10] dark:text-[#ffb594]">
                                {plan.badge}
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#0f0a26] dark:text-slate-100">
                            ${Number(plan.price).toFixed(2)}
                            <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                              {" "}
                              /mes
                            </span>
                          </p>
                          <ul className="mt-2 space-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {(plan.content?.features ?? []).map((feature) => (
                              <li key={feature}>• {feature}</li>
                            ))}
                          </ul>
                          {plan.content?.capacity ? (
                            <p className="mt-2 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                              {plan.content.capacity.maxBranches} sucursal(es) ·{" "}
                              {plan.content.capacity.includedSeats} empleado(s)
                            </p>
                          ) : null}
                        </div>
                      );
                    })}
                </div>
              )}
            </>
          );
        })()}
      </SectionPanel>
      ) : null}
            </div>
          ) : null}

      {tab === "identity" && canManageIdentity ? (
        <IdentityPanel embedded />
      ) : null}

      {tab === "organization" ? (
        <div className="space-y-6">
          <OrganizationDashboardView />
        </div>
      ) : null}

      {tab === "store" && canManageStore && canSeeSettingsSection("store", platformAdmin) && settings ? (
        <>
      <SectionPanel
        icon={<Store className="h-5 w-5" />}
        title="Tienda pública"
        description={`Tu tienda vive en /${organizationSlug ?? activeWorkspace?.slug ?? "tu-usuario"}. Los clientes arman el pedido y coordinan el pago por WhatsApp.`}
      >
        <SectionRow
          label="WhatsApp para coordinar pagos"
          hint="Con código de país, solo números (ej. 584241234567). Vacío = sin botón de WhatsApp."
        >
          <div className="flex items-center gap-2">
            <input
              value={whatsappInput}
              onChange={(event) => setWhatsappInput(event.target.value)}
              inputMode="numeric"
              placeholder="584241234567"
              className={`w-44 font-mono ${INPUT}`}
            />
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                void save(() => patchStorefrontWhatsapp(whatsappInput))
              }
              className="inline-flex items-center justify-center rounded-xl bg-[#261a66] px-3 py-2 text-sm font-semibold text-[#e5e8ef] transition-colors hover:bg-[#33237f] disabled:opacity-50"
            >
              Guardar
            </button>
          </div>
        </SectionRow>
      </SectionPanel>

        </>
      ) : null}

      {tab === "inventory" ? (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          {settings && canSeeSettingsSection("rawMaterials", platformAdmin) ? (
            <SectionPanel
              icon={<Boxes className="h-5 w-5" />}
              title="Materia prima"
              description="Productos compuestos (BOM): al vender, el sistema descuenta los insumos del inventario. Activa también la pantalla Materiales."
            >
              <SectionRow
                label="Trabajar con materia prima"
                hint={
                  isStudioPlan
                    ? "Incluido en el plan Studio: siempre activo."
                    : "Activo: aparece la pantalla Materiales, el form de producto muestra la sección de componentes y las ventas bloquean si falta insumo."
                }
              >
                <Toggle
                  checked={settings.inventory.useRawMaterials}
                  disabled={isStudioPlan}
                  onChange={() => void save(patchInventoryUseRawMaterials)}
                />
              </SectionRow>
            </SectionPanel>
          ) : null}
          {settings && canSeeSettingsSection("services", platformAdmin) ? (
            <SectionPanel
              icon={<Briefcase className="h-5 w-5" />}
              title="Servicios"
              description="Habilita la pantalla de servicios: productos sin stock que se venden desde el POS."
            >
              <SectionRow
                label="Trabajar con servicios"
                hint={
                  isStudioPlan
                    ? "Incluido en el plan Studio: siempre activo."
                    : "Activo: aparece la pantalla Servicios para cargar y editar servicios. Inactivo: la pantalla y su entrada del menú quedan ocultas."
                }
              >
                <Toggle
                  checked={settings.inventory.useServices}
                  disabled={isStudioPlan}
                  onChange={() => void save(patchInventoryUseServices)}
                />
              </SectionRow>
            </SectionPanel>
          ) : null}
          <UnitsPanel />
          <SizesPanel />
          <CategoriesPanel />
        </div>
      ) : null}

      {tab === "payments" ? (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          {settings ? (
            <section className="space-y-3 rounded-[22px] border border-slate-200/80 bg-white p-5 shadow-[0_18px_45px_-32px_rgba(15,23,42,0.35)] dark:border-white/10 dark:bg-slate-900/60">
              <div>
                <h2 className="text-base font-semibold text-[#0f0a26] dark:text-slate-100">
                  Datos del pago
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Cuentas, Pago Móvil o instrucciones que el vendedor tiene a
                  mano al cobrar. Se guarda al salir del campo.
                </p>
              </div>
              <textarea
                value={paymentsInstructions}
                onChange={(event) =>
                  setPaymentsInstructions(event.target.value.slice(0, 2000))
                }
                onBlur={() => {
                  if (paymentsInstructions !== settings.payments.instructions) {
                    void save(() => ({
                      payments: { instructions: paymentsInstructions },
                    }));
                  }
                }}
                rows={5}
                maxLength={2000}
                placeholder="Pago Móvil 0414-1234567 · CI 12345678 · cuenta USD banco 0102..."
                className="w-full rounded-xl border border-[#261a66]/12 bg-white px-3 py-2 text-sm text-[#0f0a26] focus:outline-none focus:ring-2 focus:ring-[#ef5f18]/40 dark:border-white/10 dark:bg-slate-950 dark:text-slate-100"
              />
              <p className="text-right font-mono text-[10px] text-slate-400">
                {paymentsInstructions.length}/2000
              </p>
            </section>
          ) : null}
          <PaymentMethodsPanel />
          {settings ? (
            <SectionPanel
              className="lg:col-span-2"
              icon={<MessageCircle className="h-5 w-5" />}
              title="Mensaje de cobro"
              description="Plantilla para los recordatorios de cobro. Tocá una variable para insertarla donde está el cursor. El método de pago sale del marcado como principal en Métodos de pago. Se guarda al salir del campo."
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Variables:
                  </span>
                  {COLLECTION_MESSAGE_VARIABLES.map((variable) => (
                    <button
                      key={variable.key}
                      type="button"
                      title={variable.hint}
                      onClick={() => insertCollectionVariable(variable.token)}
                      className="inline-flex items-center rounded-full border border-secondary/20 bg-secondary/[0.05] px-2.5 py-1 font-mono text-[11px] font-semibold text-secondary transition-colors hover:bg-secondary/[0.1] dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
                    >
                      {variable.token}
                    </button>
                  ))}
                </div>

                <textarea
                  ref={collectionMessageRef}
                  value={collectionMessage}
                  onChange={(event) =>
                    setCollectionMessage(
                      event.target.value.slice(0, COLLECTION_MESSAGE_MAX_LENGTH),
                    )
                  }
                  onBlur={() => {
                    if (
                      collectionMessage !==
                      (settings.payments.collectionMessage ??
                        DEFAULT_COLLECTION_MESSAGE)
                    ) {
                      void save(() => ({
                        payments: { collectionMessage },
                      }));
                    }
                  }}
                  rows={4}
                  maxLength={COLLECTION_MESSAGE_MAX_LENGTH}
                  placeholder={DEFAULT_COLLECTION_MESSAGE}
                  className="w-full rounded-xl border border-[#261a66]/12 bg-white px-3 py-2 text-sm text-[#0f0a26] focus:outline-none focus:ring-2 focus:ring-[#ef5f18]/40 dark:border-white/10 dark:bg-slate-950 dark:text-slate-100"
                />

                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
                  <span>
                    El monto se muestra en dólares y bolívares usando la tasa BCV.
                  </span>
                  <span className="font-mono">
                    {collectionMessage.length}/{COLLECTION_MESSAGE_MAX_LENGTH}
                  </span>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-white/10 dark:bg-slate-950/30">
                  <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                    Vista previa
                  </p>
                  <p className="whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-200">
                    {renderCollectionMessage(
                      collectionMessage,
                      COLLECTION_MESSAGE_PREVIEW_DATA,
                    )}
                  </p>
                </div>
              </div>
            </SectionPanel>
          ) : null}
        </div>
      ) : null}

      {tab === "cashea" && settings ? (
        <CasheaSettingsPanel settings={settings} onSaved={setSettings} />
      ) : null}

      {tab === "credit" && settings ? (
        <CreditSettingsPanel
          settings={settings}
          save={async (patch) => save(() => patch as TenantSettingsPatch)}
        />
      ) : null}

      {tab === "returns" && canSeeSettingsSection("returns", platformAdmin) && settings ? (
        <ReturnReasonsPanel
          settings={settings}
          save={async (patch) => save(() => patch as TenantSettingsPatch)}
        />
      ) : null}

      {tab === "notifications" && canSeeSettingsSection("notifications", platformAdmin) && settings ? (
        <NotificationsPanel
          settings={settings}
          save={async (patch) => save(() => patch as TenantSettingsPatch)}
        />
      ) : null}
        </div>
      </div>
    </SettingsScopeProvider>
  );
}
