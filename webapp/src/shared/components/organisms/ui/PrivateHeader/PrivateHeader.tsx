"use client";

import { useState, useRef, useEffect } from "react";
import { Bell, Menu, ChevronDown, User, LogOut, CheckCheck, Clock, Settings } from "lucide-react";
import { useAuthStore } from "@/shared/store/auth/useAuthStore";
import { useSidebarStore } from "@/shared/store/ui/useSidebarStore";
import { authStorage } from "@/shared/lib/auth.storage";
import { apiClient } from "@/shared/api/api.client";
import { ExchangeEndpoints } from "@/features/exchange/services/exchange.endpoints";
import { Avatar } from "@/shared/components/atoms/Avatar";
import { Button } from "@/shared/components/atoms/Button";
import { Text } from "@/shared/components/atoms/Text";
import { InternalLink } from "@/shared/components/atoms/InternalLink";
import { ThemeToggle } from "@/shared/components/molecules/ThemeToggle";
import { useTranslation } from "@/context/i18n.context";
import { useNotifications } from "@/features/user/hooks/useNotifications";
import { UserNotificationsSection } from "@/features/user/components/sections/UserNotificationSection";
import { useWorkspaceStore } from "@/shared/store/workspace/useWorkspaceStore";
import { roleLabel } from "@/features/user/lib/role-label";
import { planBadge } from "@/features/user/lib/plan-badge";

// Importaciones de Notificaciones

export const PrivateHeader = () => {
  const { user, logout } = useAuthStore();
  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);
  const { t } = useTranslation();
  const { toggle, toggleCollapse } = useSidebarStore();
  const { notifications, fetchNotifications, markAllAsRead } = useNotifications();

  // Polling automático de notificaciones cada 30 segundos
  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(() => {
      fetchNotifications();
    }, 30000);
    return () => clearInterval(interval);
  }, [fetchNotifications]);

  // Estados para Dropdowns
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [rates, setRates] = useState<{
    rateBcv: number;
    rateUsdt: number;
  } | null>(null);

  useEffect(() => {
    let alive = true;
    void apiClient
      .get<{ rateBcv: number | string; rateUsdt: number | string }>(
        ExchangeEndpoints.latest,
      )
      .then(({ data }) => {
        if (!alive) return;
        const rateBcv = Number(data?.rateBcv);
        const rateUsdt = Number(data?.rateUsdt);
        if (rateBcv > 0 || rateUsdt > 0) {
          setRates({
            rateBcv: rateBcv > 0 ? rateBcv : 0,
            rateUsdt: rateUsdt > 0 ? rateUsdt : 0,
          });
        }
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [activeWorkspace?.id]);

  // Refs para detectar clics fuera
  const profileRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  // Contador de no leídas
  const unreadCount = (notifications || []).filter(n => !n?.read).length;

  // Lógica de cierre unificada
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      // Cerrar perfil si hace clic fuera
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setIsProfileOpen(false);
      }
      // Cerrar notificaciones si hace clic fuera
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setIsNotifOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleToggle = () => {
    if (typeof window !== "undefined" && window.innerWidth >= 768) {
      toggleCollapse();
    } else {
      toggle();
    }
  };

  // Plan and expiry of the active workspace. Organization workspaces carry the
  // plan from /my-workspaces; the personal one falls back to the session
  // subscription.
  const personalSubscription = user?.subscriptions?.[0];
  const badge =
    planBadge({
      planName:
        activeWorkspace?.type === "ORGANIZATION"
          ? activeWorkspace.planName
          : personalSubscription?.plan?.name,
      endDate:
        activeWorkspace?.type === "ORGANIZATION"
          ? activeWorkspace.subscriptionEndDate
          : personalSubscription?.endDate,
    }) ?? null;

  return (
    <div className="relative h-full px-4 md:px-8 flex items-center justify-between transition-colors duration-300 bg-transparent text-[#261a66] dark:text-[#e6e1d5]">

      {/* Izquierda: Toggle Menu + Workspace Switcher */}
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          className="hover:bg-[#f1f2f5] text-[#575d67] border-0 p-2 dark:hover:bg-[#1b1e24] dark:text-[#9aa1ad]"
          onClick={handleToggle}
        >
          <Menu size={22} className="text-[#261a66]/70 dark:text-[#c9ced6]" />
        </Button>

      </div>

      {/* Derecha: Tasas, Notificaciones y Perfil */}
      <div className="flex items-center gap-3 md:gap-6">

        {/* Tasas del día: BCV y USDT */}
        <div className="hidden md:flex items-center gap-2 rounded-full border border-[#261a66]/10 bg-white/60 px-3 py-1 font-mono text-[11px] tabular-nums text-[#261a66] dark:border-white/10 dark:bg-white/5 dark:text-[#e6e1d5]">
          <span>
            <span className="text-[#261a66]/50 dark:text-slate-400">BCV:</span>{" "}
            {rates?.rateBcv
              ? rates.rateBcv.toLocaleString("es-VE", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })
              : "—"}
          </span>
          <span aria-hidden className="h-3 w-px bg-[#261a66]/15 dark:bg-white/15" />
          <span>
            <span className="text-[#261a66]/50 dark:text-slate-400">USDT:</span>{" "}
            {rates?.rateUsdt
              ? rates.rateUsdt.toLocaleString("es-VE", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })
              : "—"}
          </span>
        </div>

        <ThemeToggle />

        {/* Plan y vencimiento de la suscripción */}
        {badge && (
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold tracking-wide border transition-colors ${
              badge.tone === "danger"
                ? "bg-red-500/90 text-white border-red-400/50"
                : badge.tone === "warning"
                  ? "bg-amber-400/90 text-black border-amber-300/50"
                  : "bg-[#261a66]/[0.05] text-[#261a66]/70 border-[#261a66]/15 dark:bg-white/5 dark:text-[#c9ced6] dark:border-white/10"
            }`}
            title={badge.title}
          >
            <Clock size={11} className="shrink-0" />
            <span className="hidden sm:inline">{badge.label}</span>
            <span className="sm:hidden">
              {badge.daysRemaining === null
                ? "∞"
                : badge.daysRemaining < 0
                  ? "Vencida"
                  : `${badge.daysRemaining}d`}
            </span>
          </span>
        )}

        {/* Dropdown de Notificaciones */}
        <div className="relative" ref={notifRef}>
          <Button
            variant="ghost"
            onClick={() => {
              setIsNotifOpen(!isNotifOpen);
              setIsProfileOpen(false); // Cerrar el otro por si acaso
            }}
            className={`relative text-[#575d67] hover:bg-[#f1f2f5] hover:text-[#171a1f] border-0 transition-all dark:text-[#9aa1ad] dark:hover:bg-[#1b1e24] dark:hover:text-white ${isNotifOpen ? 'bg-[#ef5f18]/12 text-[#c24a10] dark:bg-[#ef5f18]/20 dark:text-[#ffb594]' : ''}`}
          >
            <Bell size={20} />
            {unreadCount > 0 && (
              <span className="absolute top-2 right-2 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-[10px] font-bold text-white border-2 border-white dark:border-[#111317] animate-in zoom-in">
                {unreadCount > 9 ? '+9' : unreadCount}
              </span>
            )}
          </Button>

          {/* Menú de Notificaciones */}
          {isNotifOpen && (
            <div className="fixed top-16 left-4 right-4 sm:absolute sm:top-auto sm:left-auto sm:right-0 sm:mt-3 w-auto sm:w-80 md:w-[400px] bg-base-100 text-base-content rounded-2xl shadow-2xl border border-base-300 z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200 max-h-[80vh]">
              <div className="p-4 border-b border-base-300 flex justify-between items-center bg-base-200/50">
                <Text as="h3" className="font-bold text-base-content">Notificaciones</Text>
                <div className="flex items-center gap-2">
                  {unreadCount > 0 && (
                    <button
                      onClick={() => markAllAsRead()}
                      className="text-[11px] font-extrabold text-indigo-600 hover:text-indigo-800 dark:text-indigo-400 flex items-center gap-1 hover:underline transition-all bg-indigo-50 dark:bg-indigo-950/40 px-2.5 py-1 rounded-lg border border-indigo-100 dark:border-indigo-900/40"
                      title="Marcar todas las notificaciones como leídas"
                    >
                      <CheckCheck size={14} />
                      Marcar todo leído
                    </button>
                  )}
                  {unreadCount > 0 && (
                    <span className="text-[10px] font-bold uppercase tracking-wider text-primary bg-primary/10 px-2 py-1 rounded-lg">
                      {unreadCount} nuevas
                    </span>
                  )}
                </div>
              </div>

              {/* Contenedor con Scroll para la lista */}
              <div className="max-h-[400px] overflow-y-auto custom-scrollbar">
                <UserNotificationsSection />
              </div>

            </div>
          )}
        </div>

        {/* Separador */}
        <div className="h-6 w-px bg-[#261a66]/10 dark:bg-white/10 hidden md:block"></div>

        {/* Dropdown de Usuario */}
        <div className="relative" ref={profileRef}>
          <Button
            onClick={() => {
              setIsProfileOpen(!isProfileOpen);
              setIsNotifOpen(false); // Cerrar el otro por si acaso
            }}
            variant="ghost"
            className="hover:bg-[#261a66]/[0.05] text-[#0f0a26] dark:hover:bg-[#1b1e24] dark:text-[#e7eaef] border-0 px-2 gap-3 rounded-[7px]"
          >
            <div className="text-right hidden md:block">
              <Text as={'p'} className="text-sm font-semibold text-[#0f0a26] dark:text-white leading-none">@{user?.username}</Text>
              <Text as={'p'} className="text-[10px] font-bold text-[#c24a10] dark:text-[#ffb594] uppercase tracking-wider mt-1">
                {roleLabel({
                  permitName: user?.permits?.name,
                  workspaceType: activeWorkspace?.type,
                  organizationRole: activeWorkspace?.role,
                  planName: user?.subscriptions?.[0]?.plan?.name,
                })}
              </Text>
            </div>
            <Avatar
              size="sm"
              shape="circle"
              src={user?.avatarUrl}
              initials={`${user?.firstName?.[0] || ''}${user?.lastName?.[0] || ''}`}
            />
            <ChevronDown size={14} className={`text-[#767d89] dark:text-[#848b97] transition-transform duration-200 ${isProfileOpen ? 'rotate-180' : ''}`} />
          </Button>

          {/* Menú de Perfil */}
          {isProfileOpen && (
            <div className="absolute right-0 mt-3 w-56 bg-base-100 text-base-content rounded-2xl shadow-2xl border border-base-300 py-2 z-50 animate-in fade-in slide-in-from-top-2 duration-200">
              <div className="px-4 py-2 border-b border-base-300 mb-1">
                <p className="text-xs text-base-content/50">Conectado como</p>
                <p className="text-sm font-bold text-base-content truncate">{user?.email}</p>
              </div>

              <InternalLink
                href={'/dashboard/profile'}
                className="flex items-center gap-3 px-4 py-2.5 text-sm text-base-content/70 hover:bg-base-200 hover:text-primary transition-colors"
                onClick={() => setIsProfileOpen(false)}
              >
                <User size={16} /> {t('common.auth.profile')}
              </InternalLink>

              <InternalLink
                href={'/dashboard/configuracion'}
                className="flex items-center gap-3 px-4 py-2.5 text-sm text-base-content/70 hover:bg-base-200 hover:text-primary transition-colors"
                onClick={() => setIsProfileOpen(false)}
              >
                <Settings size={16} /> Configuración
              </InternalLink>

              <div className="h-px bg-base-300 my-1 mx-2"></div>

              <div className="px-2">
                <Button
                  onClick={() => {
                    authStorage.clearTokens();
                    logout();
                    window.location.href = "/";
                  }}
                  variant="error"
                  className="w-full flex items-center justify-start gap-3 px-4 py-2.5 text-sm font-semibold transition-all rounded-xl"
                >
                  <LogOut size={16} /> {t('common.auth.logout')}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};