"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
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
import { AuthHeroSlider } from "@/shared/components/molecules/AuthHeroSlider/AuthHeroSlider";
import { SociusBulb } from "@/shared/components/atoms/SociusBulb";

/** Auth field language — Maison navy border, brass focus (not Daisy indigo). */
const AUTH_INPUT =
  "w-full rounded-xl border border-[#261a66]/15 dark:border-white/15 bg-white/80 dark:bg-[#0b0718]/60 px-4 py-3.5 text-[#0f0a26] dark:text-[#e5e8ef] placeholder:text-[#261a66]/35 dark:placeholder:text-[#e5e8ef]/30 focus:border-[#ef5f18] focus:ring-4 focus:ring-[#ef5f18]/15 outline-none transition-all font-medium disabled:opacity-50";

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
    <div className="min-h-screen flex flex-col bg-[#e5e8ef]/50 dark:bg-[#0b0718] text-[#0f0a26] dark:text-[#e5e8ef] font-sans antialiased selection:bg-[#ef5f18] selection:text-[#0f0a26]">
      {/* Main Content Area */}
      <div className="flex-1 flex w-full overflow-hidden">
        {/* Left Panel: Desktop Hero Branding */}
        <section className="hidden lg:flex lg:w-[45%] xl:w-[42%] relative overflow-hidden border-r border-[#261a66]/10 dark:border-white/10">
          <AuthHeroSlider />
        </section>

        {/* Right Panel: Login Form */}
        <section className="flex-1 flex items-center justify-center p-6 sm:p-10 md:p-16 lg:p-20">
          <div className="w-full max-w-md space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Header / Intro */}
            <div className="space-y-4 text-center lg:text-left">
              <Link href="/" className="inline-flex items-center gap-3 group mb-1">
                <SociusBulb
                  size={52}
                  className="text-[#261a66] dark:text-[#e5e8ef] shrink-0 transition-transform group-hover:scale-105"
                />
                <div className="flex flex-col text-left">
                  <span className="font-display text-2xl font-bold tracking-tight text-[#0f0a26] dark:text-[#e5e8ef] leading-none">
                    Socius
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#ef5f18] font-semibold mt-1">
                    ERP
                  </span>
                </div>
              </Link>
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#ef5f18]">
                {t("auth.welcome_back") || "Bienvenido de nuevo"}
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-semibold leading-none tracking-tight text-[#0f0a26] dark:text-[#e5e8ef]">
                Entrá a tu negocio
              </h1>
              <p className="text-sm text-[#261a66]/65 dark:text-[#e5e8ef]/55 font-medium">
                {t("common.auth.no_account") || "¿No tenés una cuenta?"}{" "}
                <Link
                  href="/register"
                  className="text-[#ef5f18] font-bold hover:underline transition-all inline-flex items-center gap-1"
                >
                  {t("auth.register_link") || "Registrate gratis"}
                  <ArrowRight size={14} />
                </Link>
              </p>
            </div>

            {/* Error Feedback Alert */}
            {authError && (
              <div className="p-4 rounded-xl bg-[#c63749]/10 border border-[#c63749]/25 text-[#c63749] text-sm font-semibold animate-in shake duration-300 flex items-center gap-3">
                <AlertCircle size={20} className="shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            {/* Success Feedback Alert */}
            {isSuccess && (
              <div className="p-4 rounded-xl bg-[#128454]/10 border border-[#128454]/25 text-[#128454] text-sm font-semibold animate-in fade-in duration-300 flex items-center gap-3">
                <CheckCircle2 size={20} className="shrink-0" />
                <span>
                  {t("auth.login_success") ||
                    "¡Éxito! Redirigiendo a la plataforma..."}
                </span>
              </div>
            )}

            {/* Form */}
            <form className="space-y-5" onSubmit={handleSubmit}>
              {/* Email Field */}
              <div className="space-y-2">
                <label className="block font-mono text-[10px] uppercase tracking-[0.16em] text-[#261a66]/60 dark:text-[#e5e8ef]/50 ml-1">
                  {t("form.labels.email") || "Correo electrónico"}
                </label>
                <div className="relative group">
                  <div className="absolute left-4 top-1/2 -translate-y-1/2 text-[#261a66]/40 group-focus-within:text-[#ef5f18] transition-colors">
                    <Mail size={18} />
                  </div>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={isPending}
                    placeholder={
                      t("form.placeholders.email") || "correo@ejemplo.com"
                    }
                    className={`${AUTH_INPUT} pl-11`}
                    required
                  />
                </div>
              </div>

              {/* Password Field */}
              <div className="space-y-2">
                <div className="flex justify-between items-center px-1">
                  <label className="block font-mono text-[10px] uppercase tracking-[0.16em] text-[#261a66]/60 dark:text-[#e5e8ef]/50">
                    {t("form.labels.password") || "Contraseña"}
                  </label>
                  <Link
                    href="/forgot-password"
                    className="text-[11px] font-semibold text-[#ef5f18] hover:underline transition-colors"
                  >
                    {t("common.auth.forgot_password") ||
                      "¿Olvidaste tu contraseña?"}
                  </Link>
                </div>
                <div className="relative group">
                  <div className="absolute left-4 top-1/2 -translate-y-1/2 text-[#261a66]/40 group-focus-within:text-[#ef5f18] transition-colors">
                    <Lock size={18} />
                  </div>
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={isPending}
                    placeholder="••••••••"
                    className={`${AUTH_INPUT} pl-11 pr-12`}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-[#261a66]/40 hover:text-[#261a66] dark:text-[#e5e8ef]/40 dark:hover:text-[#e5e8ef] transition-colors p-1 rounded-lg"
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {/* Submit Button — brass CTA, same as landing */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isPending}
                  className="w-full py-4 rounded-2xl bg-[#ef5f18] hover:bg-[#ff7a3d] active:scale-[0.99] text-[#0f0a26] font-semibold text-base shadow-[0_10px_26px_-12px_rgba(178,148,74,0.75)] transition-all flex items-center justify-center gap-3 disabled:opacity-60 disabled:cursor-not-allowed group"
                >
                  {isPending ? (
                    <>
                      <Loader2 size={20} className="animate-spin" />
                      <span>
                        {isSuccess
                          ? t("auth.login_success") || "¡Éxito! Redirigiendo..."
                          : t("auth.login_loading") ||
                            "Iniciando sesión..."}
                      </span>
                    </>
                  ) : (
                    <>
                      <span>{t("form.buttons.login") || "Iniciar Sesión"}</span>
                      <ArrowRight
                        size={18}
                        className="group-hover:translate-x-1 transition-transform"
                      />
                    </>
                  )}
                </button>
              </div>
            </form>

            <p className="text-center text-xs text-[#261a66]/55 dark:text-[#e5e8ef]/45 font-medium">
              ¿Primera vez?{" "}
              <Link
                href="/tutoriales"
                className="text-[#c24a10] dark:text-[#ffb594] underline hover:text-[#ef5f18] font-semibold transition-colors"
              >
                Mirá los tutoriales
              </Link>
            </p>

            {/* Legal Notice */}
            <p className="text-center text-xs text-[#261a66]/45 dark:text-[#e5e8ef]/40 leading-relaxed font-medium">
              Al iniciar sesión, aceptás nuestros{" "}
              <Link
                href="/terms"
                className="text-[#261a66]/70 dark:text-[#e5e8ef]/60 underline hover:text-[#ef5f18] font-semibold transition-colors"
              >
                Términos de Servicio
              </Link>{" "}
              y{" "}
              <Link
                href="/privacy"
                className="text-[#261a66]/70 dark:text-[#e5e8ef]/60 underline hover:text-[#ef5f18] font-semibold transition-colors"
              >
                Política de Privacidad
              </Link>
              .
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
