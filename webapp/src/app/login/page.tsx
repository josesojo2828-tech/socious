"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

// Hooks y Stores
import { useAuthStore } from "@/shared/store/auth/useAuthStore";
import { useTranslation } from "@/context/i18n.context";

// Componentes
import { AuthBrandPanel } from "@/shared/components/organisms/AuthBrandPanel/AuthBrandPanel";
import { SociusBulb } from "@/shared/components/atoms/SociusBulb";

/** Auth field language — indigo hairline, orange focus ring. */
const FIELD =
  "h-12 w-full rounded-[4px] border border-secondary/15 bg-white px-4 text-[15px] font-medium text-base-content outline-none transition-[border-color,box-shadow] placeholder:font-normal placeholder:text-secondary/35 focus:border-primary focus:ring-4 focus:ring-primary/15 disabled:opacity-60";

const LABEL = "mb-1.5 block text-[13px] font-medium text-base-content/60";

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
    <div className="flex min-h-screen w-full bg-base-200 font-sans text-base-content antialiased selection:bg-primary selection:text-base-content">
      <AuthBrandPanel />

      <main className="flex flex-1 items-center justify-center px-6 py-16 sm:px-10">
        <div className="w-full max-w-[480px]">
          {/* Lockup compacto */}
          <Link
            href="/"
            className="mb-8 inline-flex items-center gap-2.5 text-secondary transition-opacity hover:opacity-80"
          >
            <SociusBulb size={31} className="shrink-0" />
            <span className="font-display text-[19px] font-semibold">
              Socius
            </span>
          </Link>

          <h1 className="font-display text-[32px] font-semibold leading-[1.12] tracking-[-0.015em] text-base-content">
            Iniciar sesión
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-base-content/70">
            Gestiona tu negocio desde una sola cuenta.
          </p>

          {/* Error Feedback Alert */}
          {authError && (
            <div
              role="alert"
              className="mt-6 flex items-center gap-3 rounded-[4px] border border-error/25 bg-error/10 p-3.5 text-sm font-medium text-error"
            >
              <AlertCircle size={18} className="shrink-0" />
              <span>{authError}</span>
            </div>
          )}

          {/* Success Feedback Alert */}
          {isSuccess && (
            <div
              role="status"
              className="mt-6 flex items-center gap-3 rounded-[4px] border border-success/25 bg-success/10 p-3.5 text-sm font-medium text-success"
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
                  size={16}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary/40"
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
                  className="block text-[13px] font-medium text-base-content/60"
                >
                  {t("form.labels.password") || "Contraseña"}
                </label>
                <Link
                  href="/forgot-password"
                  className="text-[13px] font-medium text-secondary underline underline-offset-2 transition-colors hover:text-base-content"
                >
                  {t("common.auth.forgot_password") ||
                    "¿Olvidaste tu contraseña?"}
                </Link>
              </div>
              <div className="relative">
                <Lock
                  size={16}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary/40"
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
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-[3px] p-1.5 text-secondary/40 transition-colors hover:text-secondary"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {/* Submit */}
            <button
              type="submit"
              disabled={isPending}
              className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-[4px] bg-primary text-[15px] font-semibold text-base-content transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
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
                  <span>{t("form.buttons.login") || "Iniciar sesión"}</span>
                  <ArrowRight size={16} />
                </>
              )}
            </button>
          </form>

          {/* Switch */}
          <p className="mt-5 text-sm text-base-content/70">
            ¿No tienes una cuenta?{" "}
            <Link
              href="/register"
              className="font-medium text-secondary underline underline-offset-2 transition-colors hover:text-base-content"
            >
              Regístrate
            </Link>
          </p>

          {/* Primer uso */}
          <p className="mt-3 text-xs text-base-content/60">
            ¿Primera vez?{" "}
            <Link
              href="/tutoriales"
              className="font-medium text-secondary underline underline-offset-2 transition-colors hover:text-base-content"
            >
              Mira los tutoriales
            </Link>
          </p>

          {/* Legal */}
          <p className="mt-6 text-xs leading-relaxed text-base-content/60">
            Al iniciar sesión aceptas los{" "}
            <Link
              href="/terms"
              className="font-medium text-secondary underline underline-offset-2 transition-colors hover:text-base-content"
            >
              Términos de Servicio
            </Link>{" "}
            y la{" "}
            <Link
              href="/privacy"
              className="font-medium text-secondary underline underline-offset-2 transition-colors hover:text-base-content"
            >
              Política de Privacidad
            </Link>{" "}
            de Socius.
          </p>
        </div>
      </main>
    </div>
  );
}
