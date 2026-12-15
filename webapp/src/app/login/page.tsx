"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Store,
  LogIn,
} from "lucide-react";

// Hooks y Stores
import { useAuthStore } from "@/shared/store/auth/useAuthStore";
import { useTranslation } from "@/context/i18n.context";

// Componentes
import { AuthBrandPanel } from "@/shared/components/organisms/AuthBrandPanel/AuthBrandPanel";
import { SociusBulb } from "@/shared/components/atoms/SociusBulb";

/** Auth field language — soft card input with leading icon. */
const FIELD =
  "h-[52px] w-full rounded-[14px] border border-slate-200 bg-slate-50/60 px-4 text-[15px] font-medium text-brand-ink outline-none transition-[border-color,box-shadow,background-color] placeholder:font-normal placeholder:text-slate-400 focus:border-secondary focus:bg-white focus:ring-4 focus:ring-secondary/10 disabled:opacity-60";

const LABEL = "mb-1.5 block text-[13px] font-medium text-slate-600";

export default function LoginPage() {
  const router = useRouter();
  const { t } = useTranslation();

  // Lógica de Autenticación
  const { login, isLoading, error: authError, user } = useAuthStore();

  // Single source of truth for the post-login destination. Previously a
  // mount effect pushed `/dashboard` while the submit handler scheduled
  // `/dashboard/subscription`, so the two raced and the plans screen could be
  // skipped (or shown and then yanked away).
  useEffect(() => {
    if (!user) return;
    if (user.mustChangePassword) {
      router.replace("/change-password");
      return;
    }
    router.replace(
      user.subscriptions?.length ? "/dashboard" : "/dashboard/subscription",
    );
  }, [user, router]);

  // Estados Locales
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const isPending = isLoading || isSuccess;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;

    try {
      await login(email, password);

      // Navigation is owned by the effect above, which reacts to `user`.
      setIsSuccess(true);
    } catch (err) {
      console.error("Login fallido", err);
    }
  };

  return (
    <div className="flex min-h-screen w-full bg-[#f6f8fc] font-sans text-base-content antialiased selection:bg-secondary selection:text-secondary-content">
      <AuthBrandPanel />

      <main className="flex flex-1 flex-col items-center justify-center px-5 py-10 sm:px-10">
        {/* Mobile lockup */}
        <Link
          href="/"
          className="mb-7 inline-flex items-center gap-2.5 text-secondary transition-opacity hover:opacity-80 lg:hidden"
        >
          <SociusBulb size={31} className="shrink-0" />
          <span className="text-[20px] font-semibold tracking-tight">
            Socius
          </span>
        </Link>

        <section className="w-full max-w-[460px] rounded-[28px] border border-slate-200/80 bg-white p-7 shadow-[0_24px_60px_-30px_rgba(15,23,42,0.22)] sm:p-10">
          {/* Header */}
          <div className="flex flex-col items-center text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-secondary/[0.08] text-secondary">
              <Store size={28} />
            </span>
            <h1 className="mt-5 text-[26px] font-semibold leading-tight tracking-[-0.02em] text-brand-ink">
              Bienvenido de nuevo
            </h1>
            <p className="mt-1.5 text-[14px] leading-relaxed text-slate-500">
              {t("auth.enter_credentials") ||
                "Ingresa tus credenciales para iniciar sesión."}
            </p>
          </div>

          {/* Error Feedback Alert */}
          {authError && (
            <div
              role="alert"
              className="mt-6 flex items-center gap-3 rounded-[14px] border border-error/25 bg-error/5 p-3.5 text-sm font-medium text-error"
            >
              <AlertCircle size={18} className="shrink-0" />
              <span>{authError}</span>
            </div>
          )}

          {/* Success Feedback Alert */}
          {isSuccess && (
            <div
              role="status"
              className="mt-6 flex items-center gap-3 rounded-[14px] border border-success/25 bg-success/5 p-3.5 text-sm font-medium text-success"
            >
              <CheckCircle2 size={18} className="shrink-0" />
              <span>
                {t("auth.login_success") ||
                  "¡Éxito! Redirigiendo a la plataforma..."}
              </span>
            </div>
          )}

          {/* Form */}
          <form className="mt-7 space-y-4" onSubmit={handleSubmit}>
            {/* Email */}
            <div>
              <label htmlFor="login-email" className={LABEL}>
                {t("form.labels.email") || "Correo electrónico"}
              </label>
              <div className="relative">
                <Mail
                  size={18}
                  className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                  aria-hidden
                />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={isPending}
                  placeholder={
                    t("form.placeholders.email") || "nombre@empresa.com"
                  }
                  className={`${FIELD} pl-11`}
                  required
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-3">
                <label
                  htmlFor="login-password"
                  className="block text-[13px] font-medium text-slate-600"
                >
                  {t("form.labels.password") || "Contraseña"}
                </label>
                <Link
                  href="/forgot-password"
                  className="text-[12px] font-semibold text-secondary transition-colors hover:text-primary"
                >
                  {t("common.auth.forgot_password") ||
                    "¿Olvidaste tu contraseña?"}
                </Link>
              </div>
              <div className="relative">
                <Lock
                  size={18}
                  className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                  aria-hidden
                />
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isPending}
                  placeholder="••••••••"
                  className={`${FIELD} pl-11 pr-12`}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={
                    showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
                  }
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-[3px] p-1.5 text-slate-400 transition-colors hover:text-secondary"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {/* Submit */}
            <button
              type="submit"
              disabled={isPending}
              className="mt-2 flex h-[52px] w-full items-center justify-center gap-2 rounded-[14px] bg-primary text-[15px] font-semibold text-base-content shadow-[0_12px_26px_-14px_rgba(239,95,24,0.7)] transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isPending ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  <span>
                    {isSuccess
                      ? t("auth.login_success") || "¡Éxito! Redirigiendo..."
                      : t("auth.login_loading") || "Iniciando sesión..."}
                  </span>
                </>
              ) : (
                <>
                  <LogIn size={17} />
                  <span>{t("form.buttons.login") || "Iniciar sesión"}</span>
                </>
              )}
            </button>
          </form>

          {/* Switch */}
          <div className="mt-6 flex items-center gap-3">
            <span className="h-px flex-1 bg-slate-200" />
            <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-slate-400">
              o
            </span>
            <span className="h-px flex-1 bg-slate-200" />
          </div>

          <Link
            href="/register"
            className="mt-5 flex h-[48px] w-full items-center justify-center rounded-[14px] border border-slate-200 bg-white text-[14px] font-semibold text-secondary transition-colors hover:border-secondary/30 hover:bg-secondary/[0.04]"
          >
            ¿No tienes una cuenta? Regístrate
          </Link>

          {/* Primer uso */}
          <p className="mt-4 text-center text-xs text-slate-500">
            ¿Primera vez?{" "}
            <Link
              href="/tutoriales"
              className="font-semibold text-secondary underline underline-offset-2 transition-colors hover:text-primary"
            >
              Mira los tutoriales
            </Link>
          </p>
        </section>

        {/* Footer */}
        <footer className="mt-5 flex flex-col items-center gap-2 text-center text-[11px] text-slate-400">
          <p>
            Al iniciar sesión aceptas los{" "}
            <Link
              href="/terms"
              className="font-medium text-slate-500 underline underline-offset-2 transition-colors hover:text-secondary"
            >
              Términos de Servicio
            </Link>{" "}
            y la{" "}
            <Link
              href="/privacy"
              className="font-medium text-slate-500 underline underline-offset-2 transition-colors hover:text-secondary"
            >
              Política de Privacidad
            </Link>{" "}
            de Socius.
          </p>
          <p>© 2026 Socius · ERP &amp; POS</p>
        </footer>
      </main>
    </div>
  );
}
