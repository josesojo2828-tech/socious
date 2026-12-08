'use client';

import {
  Activity,
  Calendar,
  CreditCard,
  Info,
  LogIn,
  Receipt,
  Users,
  Wallet,
} from 'lucide-react';
import { Field, SectionCard, StatusPill } from './SectionCard';
import { KpiCard, KpiGrid } from '@/shared/components/molecules/KpiCard';
import type {
  UserDetailStats,
  UserDetailSubscription,
  UserDetailUser,
  UserDetailWallet,
} from '@/types/backend/user-detail.type';

interface GeneralTabProps {
  user: UserDetailUser;
  wallet: UserDetailWallet | null;
  subscription: UserDetailSubscription | null;
  stats: UserDetailStats;
}

export function GeneralTab({ user, wallet, subscription, stats }: GeneralTabProps) {
  const name =
    user.fullName ||
    `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() ||
    user.email;
  const displayBalance = wallet ? `$${Number(wallet.balance).toFixed(2)}` : 'Sin billetera';
  const subscriptionPlanName = subscription
    ? `${subscription.plan.name} — $${Number(subscription.plan.price).toFixed(2)}`
    : 'Sin suscripción';

  return (
    <div className="space-y-6">
      {/* Stats Cards Row */}
      <KpiGrid columns={3}>
        <KpiCard
          icon={<Wallet size={16} />}
          value={displayBalance}
          label="Billetera"
        />
        <KpiCard
          icon={<CreditCard size={16} />}
          value={subscriptionPlanName}
          label="Suscripción"
          compactValue
        />
        <KpiCard
          icon={<LogIn size={16} />}
          value={String(stats.totalLogins)}
          label="Inicios de sesión"
        />
        <KpiCard
          icon={<Users size={16} />}
          value={String(stats.totalReferrals)}
          label="Referidos"
        />
        <KpiCard
          icon={<Receipt size={16} />}
          value={String(stats.totalTransactions)}
          label="Transacciones"
        />
        <KpiCard
          icon={<Activity size={16} />}
          value={String(stats.totalActivityLogs)}
          label="Registros de actividad"
        />
      </KpiGrid>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Personal Info */}
        <SectionCard title="Información personal" icon={Info}>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <Field label="Nombre completo">{name}</Field>
            <Field label="Email">
              <span className="break-all">{user.email}</span>
            </Field>
            <Field label="Username">
              <span className="font-mono">{user.username ? `@${user.username}` : '—'}</span>
            </Field>
            <Field label="Fecha de registro">
              {new Date(user.createdAt).toLocaleDateString('es-ES', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
              })}
            </Field>
          </div>

          {user.referralCode && (
            <div className="pt-3 mt-4 border-t border-base-300">
              <Field label="Código de referido">
                <span className="font-mono text-sm font-bold text-indigo-600 dark:text-indigo-400">
                  {user.referralCode}
                </span>
              </Field>
            </div>
          )}

          {user.referredBy && (
            <div className="pt-3 mt-4 border-t border-base-300">
              <Field label="Referido por">
                <p>{user.referredBy.fullName}</p>
                <p className="text-xs text-base-content/70">{user.referredBy.email}</p>
              </Field>
            </div>
          )}
        </SectionCard>

        {/* Account overview */}
        <SectionCard title="Resumen de la cuenta" icon={Calendar}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <Field label="Estado">
              <StatusPill status={user.status} />
            </Field>
            <Field label="Rol / Permiso">
              <span className="badge badge-sm border-none px-2.5 py-1 font-bold bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300">
                {user.permitName}
              </span>
            </Field>
            <Field label="Permiso" className="sm:col-span-2">
              <p className="text-sm text-base-content/80">
                {user.permitDescription || 'Sin descripción'}
              </p>
            </Field>
            <Field label="Último inicio de sesión">
              {stats.lastLogin
                ? new Date(stats.lastLogin).toLocaleString('es-ES')
                : 'Nunca'}
            </Field>
            <Field label="Última IP">
              <span className="font-mono">{stats.lastLoginIp || 'N/A'}</span>
            </Field>
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
