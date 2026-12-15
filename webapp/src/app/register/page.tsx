'use client';

import { useSearchParams, useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  User,
  Mail,
  Lock,
  ArrowRight,
  Loader2,
  Eye,
  EyeOff,
  UserCircle,
  UserPlus,
  AlertCircle,
} from 'lucide-react';

import { apiClient } from '@/shared/api/api.client';
import { authStorage } from '@/shared/lib/auth.storage';
import { useToastStore } from '@/shared/store/ui/useToastStore';
import { useAuthStore } from '@/shared/store/auth/useAuthStore';
import type { User as SessionUser } from "@/types/backend/schema.types";
import { RegisterFormData, registerSchema } from '@/features/user/schemas/auth.schema';
import { useTranslation } from "@/context/i18n.context";

import { AuthBrandPanel } from "@/shared/components/organisms/AuthBrandPanel/AuthBrandPanel";
import { SociusBulb } from "@/shared/components/atoms/SociusBulb";

/**
 * `t()` devuelve el PATH de la clave cuando no la encuentra (ver
 * `src/context/i18n.context.tsx`, paso 5). Por eso `t(clave) || fallback`
 * nunca dispara el fallback y el usuario ve el path crudo
 * (por ejemplo `form.labels.birth_date`). Este helper resuelve la clave y,
 * si falta, falla de forma explícita en desarrollo y devuelve una etiqueta
 * de último recurso en producción: nunca renderiza un path.
 */
function requireTranslation(
  t: (key: string) => string,
  key: string,
  fallback: string,
): string {
  const value = t(key);

  if (typeof value !== 'string' || value.trim() === '' || value === key) {
    if (process.env.NODE_ENV !== 'production') {
      throw new Error(`[i18n] Falta la clave de traducción: "${key}"`);
    }
    console.error(`[i18n] Falta la clave de traducción: "${key}"`);
    return fallback;
  }

  return value;
}

/** Auth field language — soft card input with leading icon. */
const FIELD =
  "h-[52px] w-full rounded-[14px] border border-slate-200 bg-slate-50/60 px-4 text-[15px] font-medium text-brand-ink outline-none transition-[border-color,box-shadow,background-color] placeholder:font-normal placeholder:text-slate-400 focus:border-secondary focus:bg-white focus:ring-4 focus:ring-secondary/10 disabled:opacity-60";

const FIELD_ERROR = "border-error ring-4 ring-error/15";

const LABEL = "mb-1.5 block text-[13px] font-medium text-slate-600";

function RegisterFormContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { addToast } = useToastStore();
  const { t, language } = useTranslation();
  const { user } = useAuthStore();

  useEffect(() => {
    if (user) {
      router.replace('/dashboard/subscription');
    }
  }, [user, router]);

  const refParam = searchParams.get('ref') || '';

  // S7 (legal-compliance): etiqueta de la fecha de nacimiento. La clave debe
  // existir en todos los locales (lo garantiza `register.form.spec.ts`).
  const birthDateLabel = requireTranslation(
    t,
    'form.labels.birth_date',
    language === 'es' ? 'Fecha de Nacimiento' : 'Date of Birth',
  );

  // Estados para mostrar u ocultar contraseñas
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [termsError, setTermsError] = useState(false);

  // La duración del trial es una configuración de plataforma que el admin
  // edita en Configuración (`DEFAULT_TRIAL_DAYS`). El endpoint devuelve el
  // valor ya resuelto (setting → env → 14), el mismo que el backend aplica al
  // crear el workspace, así que el CTA nunca promete un número distinto.
  //
  // Arranca en `null` a propósito: hasta que llega la respuesta no mostramos
  // ningún número. Inventar un default acá es exactamente el bug que se está
  // corrigiendo.
  const [trialDays, setTrialDays] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;

    apiClient
      .get<{ days?: number }>('/api/system-settings/trial-days')
      .then((res) => {
        const days = Number(res.data?.days);
        if (!cancelled && Number.isFinite(days) && days > 0) {
          setTrialDays(days);
        }
      })
      .catch(() => {
        // Sin red: el botón queda sin número antes que mostrar uno falso.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      email: '',
      password: '',
      confirmPassword: '',
      referralCode: refParam,
      gender: undefined,
      birthDate: '',
    },
  });

  useEffect(() => {
    if (refParam) {
      setValue('referralCode', refParam);
    }
  }, [refParam, setValue]);

  const onSubmit = async (data: RegisterFormData) => {
    if (!acceptedTerms) {
      setTermsError(true);
      return;
    }
    setTermsError(false);

    try {
      const response = await apiClient.post<{
        tokens?: { access_token: string; refresh_token: string };
        // The store holds a full User; refreshSession() reloads the complete
        // record right after, so the registration payload may be partial.
        user?: SessionUser;
      }>('/api/auth/register', { ...data, acceptedTerms: true });

      const { tokens, user: newUser } = response.data || {};

      if (tokens?.access_token && tokens?.refresh_token) {
        authStorage.setTokens(tokens.access_token, tokens.refresh_token);
      }

      if (newUser) {
        useAuthStore.setState({
          user: newUser,
          isAuthenticated: true,
          isLoading: false,
        });
        useAuthStore.getState().refreshSession().catch(() => {});
      }

      addToast({
        type: 'success',
        title: t('auth.welcome_title') || '¡Registro exitoso!',
        message: 'Tu cuenta ha sido creada exitosamente. Seleccioná tu plan para comenzar.',
      });

      // The account is safe; the business profile is the next step.
      router.push('/onboarding/business');
    } catch (error) {
      console.error(error);
      const apiMsg =
        (error as { response?: { data?: { message?: string } } })?.response
          ?.data?.message || 'Error al completar el registro. Intentalo de nuevo.';
      addToast({
        type: 'error',
        title: 'Error de registro',
        message: apiMsg,
      });
    }
  };

  return (
    <section className="w-full max-w-[620px] rounded-[28px] border border-slate-200/80 bg-white p-7 shadow-[0_24px_60px_-30px_rgba(15,23,42,0.22)] sm:p-9">
      {/* Header */}
      <div className="flex flex-col items-center text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-secondary/[0.08] text-secondary">
          <UserPlus size={28} />
        </span>
        <h1 className="mt-5 text-[26px] font-semibold leading-tight tracking-[-0.02em] text-brand-ink">
          Crea tu cuenta
        </h1>
        <p className="mt-1.5 text-[14px] leading-relaxed text-slate-500">
          Creamos la cuenta a nombre del titular del negocio.
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="mt-7 space-y-4">
        {/* Nombre & Apellido */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="reg-first-name" className={LABEL}>
              {t('form.labels.firstName') || 'Nombre'}
            </label>
            <div className="relative">
              <User
                size={18}
                aria-hidden
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                id="reg-first-name"
                type="text"
                autoComplete="given-name"
                {...register('firstName')}
                placeholder={t('form.placeholders.first_name') || 'Tu nombre'}
                className={`${FIELD} pl-11 ${errors.firstName ? FIELD_ERROR : ''}`}
              />
            </div>
            {errors.firstName && (
              <span className="mt-1 block text-xs font-medium text-error">
                {errors.firstName.message}
              </span>
            )}
          </div>

          <div>
            <label htmlFor="reg-last-name" className={LABEL}>
              {t('form.labels.lastName') || 'Apellido'}
            </label>
            <div className="relative">
              <User
                size={18}
                aria-hidden
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                id="reg-last-name"
                type="text"
                autoComplete="family-name"
                {...register('lastName')}
                placeholder={t('form.placeholders.last_name') || 'Tu apellido'}
                className={`${FIELD} pl-11 ${errors.lastName ? FIELD_ERROR : ''}`}
              />
            </div>
            {errors.lastName && (
              <span className="mt-1 block text-xs font-medium text-error">
                {errors.lastName.message}
              </span>
            )}
          </div>
        </div>

        {/* Email */}
        <div>
          <label htmlFor="reg-email" className={LABEL}>
            {t('form.labels.email') || 'Correo electrónico'}
          </label>
          <div className="relative">
            <Mail
              size={18}
              aria-hidden
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              id="reg-email"
              type="email"
              autoComplete="email"
              {...register('email')}
              placeholder={t('form.placeholders.email') || 'nombre@empresa.com'}
              className={`${FIELD} pl-11 ${errors.email ? FIELD_ERROR : ''}`}
            />
          </div>
          {errors.email && (
            <span className="mt-1 block text-xs font-medium text-error">
              {errors.email.message}
            </span>
          )}
        </div>

        {/* Género & Fecha de Nacimiento */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="reg-gender" className={LABEL}>
              {t('form.labels.gender') || 'Género'}
            </label>
            <div className="relative">
              <UserCircle
                size={18}
                aria-hidden
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <select
                id="reg-gender"
                {...register('gender')}
                className={`${FIELD} appearance-none pl-11 pr-10 ${errors.gender ? FIELD_ERROR : ''}`}
              >
                <option value="">
                  {t('form.placeholders.select_gender') || 'Seleccionar género'}
                </option>
                <option value="MALE">
                  {t('form.gender_options.male') || 'Masculino'}
                </option>
                <option value="FEMALE">
                  {t('form.gender_options.female') || 'Femenino'}
                </option>
                <option value="OTHER">
                  {t('form.gender_options.other') || 'Otro'}
                </option>
              </select>
              <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                <svg
                  className="h-4 w-4 fill-current"
                  viewBox="0 0 20 20"
                  aria-hidden
                >
                  <path d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" />
                </svg>
              </span>
            </div>
            {errors.gender && (
              <span className="mt-1 block text-xs font-medium text-error">
                {errors.gender.message}
              </span>
            )}
          </div>

          {/* Fecha de Nacimiento — S7 (legal-compliance): gate de edad */}
          <div>
            <label htmlFor="reg-birth-date" className={LABEL}>
              {birthDateLabel}
            </label>
            <input
              id="reg-birth-date"
              type="date"
              {...register('birthDate')}
              className={`${FIELD} ${errors.birthDate ? FIELD_ERROR : ''}`}
            />
            {errors.birthDate && (
              <span className="mt-1 block text-xs font-medium text-error">
                {errors.birthDate.message}
              </span>
            )}
          </div>
        </div>

        {/* Contraseña & Confirmación */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="reg-password" className={LABEL}>
              {t('form.labels.password') || 'Contraseña'}
            </label>
            <div className="relative">
              <Lock
                size={18}
                aria-hidden
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                id="reg-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                {...register('password')}
                placeholder="••••••••"
                className={`${FIELD} pl-11 pr-12 ${errors.password ? FIELD_ERROR : ''}`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={
                  showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'
                }
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-[3px] p-1.5 text-slate-400 transition-colors hover:text-secondary"
                tabIndex={-1}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {errors.password && (
              <span className="mt-1 block text-xs font-medium text-error">
                {errors.password.message}
              </span>
            )}
          </div>

          <div>
            <label htmlFor="reg-confirm-password" className={LABEL}>
              {t('form.labels.password_confirm') || 'Confirmar Contraseña'}
            </label>
            <div className="relative">
              <Lock
                size={18}
                aria-hidden
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                id="reg-confirm-password"
                type={showConfirmPassword ? 'text' : 'password'}
                autoComplete="new-password"
                {...register('confirmPassword')}
                placeholder="••••••••"
                className={`${FIELD} pl-11 pr-12 ${errors.confirmPassword ? FIELD_ERROR : ''}`}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                aria-label={
                  showConfirmPassword
                    ? 'Ocultar contraseña'
                    : 'Mostrar contraseña'
                }
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-[3px] p-1.5 text-slate-400 transition-colors hover:text-secondary"
                tabIndex={-1}
              >
                {showConfirmPassword ? (
                  <EyeOff size={18} />
                ) : (
                  <Eye size={18} />
                )}
              </button>
            </div>
            {errors.confirmPassword && (
              <span className="mt-1 block text-xs font-medium text-error">
                {errors.confirmPassword.message}
              </span>
            )}
          </div>
        </div>

        {/* Términos y condiciones */}
        <div className="pt-1">
          <label
            htmlFor="reg-terms"
            className="group flex cursor-pointer select-none items-start gap-2.5"
          >
            <input
              id="reg-terms"
              type="checkbox"
              checked={acceptedTerms}
              onChange={(e) => {
                setAcceptedTerms(e.target.checked);
                if (e.target.checked) setTermsError(false);
              }}
              className="mt-0.5 h-4 w-4 cursor-pointer rounded-[3px] border-2 border-slate-300 accent-secondary"
            />
            <span className="text-xs leading-relaxed text-slate-600">
              Acepto los{' '}
              <Link
                href="/terms"
                className="font-semibold text-secondary underline underline-offset-2 hover:text-primary"
              >
                Términos de Servicio
              </Link>{' '}
              y la{' '}
              <Link
                href="/privacy"
                className="font-semibold text-secondary underline underline-offset-2 hover:text-primary"
              >
                Política de Privacidad
              </Link>{' '}
              de Socius.
            </span>
          </label>
          {termsError && (
            <div className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-error">
              <AlertCircle size={14} />
              <span>Debes aceptar los términos y condiciones para continuar.</span>
            </div>
          )}
        </div>

        {/* Submit */}
        <button
          type="submit"
          disabled={isSubmitting}
          className="mt-2 flex h-[52px] w-full items-center justify-center gap-2 rounded-[14px] bg-primary text-[15px] font-semibold text-base-content shadow-[0_12px_26px_-14px_rgba(239,95,24,0.7)] transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? (
            <>
              <Loader2 size={18} className="animate-spin" />
              <span>{t('auth.register_loading') || 'Creando cuenta...'}</span>
            </>
          ) : (
            <>
              <span>
                {trialDays
                  ? `Crear mi cuenta gratis (${trialDays} días)`
                  : 'Crear mi cuenta gratis'}
              </span>
              <ArrowRight size={16} />
            </>
          )}
        </button>
      </form>

      <div className="mt-6 flex items-center gap-3">
        <span className="h-px flex-1 bg-slate-200" />
        <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-slate-400">
          o
        </span>
        <span className="h-px flex-1 bg-slate-200" />
      </div>

      <Link
        href="/login"
        className="mt-5 flex h-[48px] w-full items-center justify-center rounded-[14px] border border-slate-200 bg-white text-[14px] font-semibold text-secondary transition-colors hover:border-secondary/30 hover:bg-secondary/[0.04]"
      >
        ¿Ya tienes una cuenta? Inicia sesión
      </Link>
    </section>
  );
}

export default function RegisterPage() {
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

        <Suspense
          fallback={
            <div className="flex items-center justify-center py-12">
              <Loader2 size={32} className="animate-spin text-secondary" />
            </div>
          }
        >
          <RegisterFormContent />
        </Suspense>

        <footer className="mt-5 text-center text-[11px] text-slate-400">
          © 2026 Socius · ERP &amp; POS
        </footer>
      </main>
    </div>
  );
}
