"use client";

import {
  Users,
  CreditCard,
  Layers,
  Settings,
  Plus,
  Search,
  Filter,
  ChevronLeft,
  ChevronRight,
  Shield,
  Wallet,
  Pencil,
  Trash,
  FileText,
  GraduationCap,
  Check,
  X,
  Eye
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { notFound, useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "@/context/i18n.context";
import { useAdminCrud } from "@/features/dashboard/hooks/useAdminCrud";
import { DashboardEndpoints } from "@/features/dashboard/service/dashboard.endpoints";
import { useModalStore } from "@/shared/store/ui/useModalStore";
import { DynamicRenderForm } from "@/shared/components/organisms/DynamicForm/DynamicRenderForm";
import { DeleteAlert } from "@/shared/components/organisms/crud/AlertDelete";
import { apiClient } from "@/shared/api/api.client";
import { ensureString } from "@/shared/lib/utils";
import { UniversityFormModal } from "@/features/dashboard/components/UniversityFormModal";
import { useAuthStore } from "@/shared/store/auth/useAuthStore";
import { TransactionConfirmModal } from "@/features/dashboard/components/TransactionConfirmModal";
import {
  BRASS_DOT,
  CARD,
  CTA_BRASS,
  EYEBROW,
  GLASS,
  INPUT,
  LABEL_SM,
  PAGE_TITLE,
  TABLE_HEAD,
  TABLE_ROW,
} from "@/shared/lib/maison-style";

/**
 * Loose row shape the generic table consumes. The API answers heterogeneous
 * records per entity; the typed fields are exactly the ones the rows touch.
 */
interface CrudItem {
  [key: string]: unknown;
  id: string;
  firstName?: string | null;
  lastName?: string | null;
  username?: string | null;
  email?: string | null;
  status?: string | null;
  createdAt?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  plan?: { name?: string | null } | null;
  user?: { email?: string | null } | null;
  referenceCode?: string | null;
  amount?: number | string | null;
  type?: string | null;
  paymentMethod?: {
    name?: string | null;
    paymentMethod?: { name?: string | null } | null;
  } | null;
  message?: string | null;
  active?: boolean | null;
  name?: string | null;
  title?: string | null;
  code?: string | null;
  description?: string | null;
  list?: unknown[] | null;
  userId?: string | null;
  balance?: number | string | null;
  currency?: string | null;
  key?: string | null;
  shortName?: string | null;
  isActive?: boolean | null;
}

/** Narrow shapes the two domain modals expect (type-level casts only). */
type UniversityModalRow = { id: string; name: string; shortName?: string; isActive?: boolean };
type TransactionModalRow = {
  id: string;
  referenceCode?: string;
  amount: number;
  status: string;
  type: string;
  createdAt?: string;
  paymentMethod?: { paymentMethod?: { name: string } };
  user?: { email: string; firstName?: string; lastName?: string };
};

interface EntityConfig {
  title: string;
  description: string;
  icon: LucideIcon;
  columns: string[];
  renderRow: (item: CrudItem) => ReactNode;
}

interface GenericCrudPageProps {
  entity?: string;
}

export default function GenericCrudPage({ entity: overrideEntity }: GenericCrudPageProps) {
  const { t } = useTranslation();
  const params = useParams();
  const router = useRouter();

  const entity = overrideEntity || (typeof params?.entity === 'string' ? params.entity : '');

  const ENTITY_CONFIG: Record<string, EntityConfig> = {
    users: {
      title: t('dashboard.entities.users.title'),
      description: t('dashboard.entities.users.description'),
      icon: Users,
      columns: [
        t('dashboard.entities.users.columns.name'),
        t('dashboard.entities.users.columns.username'),
        t('dashboard.entities.users.columns.email'),
        t('dashboard.entities.users.columns.status'),
        t('dashboard.entities.users.columns.created')
      ],
      renderRow: (item) => (
        <>
          <td className="px-3.5 py-2.5 font-medium text-[#0f0a26] dark:text-slate-100">
            {item.firstName || item.lastName ? `${item.firstName ?? ''} ${item.lastName ?? ''}` : 'Sin nombre'}
          </td>
          <td className="px-3.5 py-2.5 font-mono text-slate-500 dark:text-slate-400">@{item.username || 'n/a'}</td>
          <td className="px-3.5 py-2.5 text-slate-500 dark:text-slate-400">{item.email}</td>
          <td className="px-3.5 py-2.5">
            <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${item.status === 'ACTIVE' ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20 dark:text-emerald-400' :
                item.status === 'SUSPENDED' ? 'bg-amber-500/10 text-amber-600 border-amber-500/20 dark:text-amber-400' :
                  'bg-slate-500/10 text-slate-500 border-slate-500/20 dark:text-slate-400'
              }`}>
              {item.status || 'UNKNOWN'}
            </span>
          </td>
          <td className="px-3.5 py-2.5 font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '-'}
          </td>
        </>
      )
    },
    subscriptions: {
      title: t('dashboard.entities.subscriptions.title'),
      description: t('dashboard.entities.subscriptions.description'),
      icon: Layers,
      columns: [
        t('dashboard.entities.subscriptions.columns.plan'),
        t('dashboard.entities.subscriptions.columns.startDate'),
        t('dashboard.entities.subscriptions.columns.endDate'),
        t('dashboard.entities.subscriptions.columns.status'),
        t('dashboard.entities.subscriptions.columns.email'),
        t('dashboard.entities.subscriptions.columns.created')
      ],
      renderRow: (item) => (
        <>
          <td className="px-3.5 py-2.5 font-medium text-[#0f0a26] dark:text-slate-100">
            {item.plan?.name || 'Plan básico'}
          </td>
          <td className="px-3.5 py-2.5 font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {item.startDate ? new Date(item.startDate).toLocaleDateString() : '-'}
          </td>
          <td className="px-3.5 py-2.5 font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {item.endDate ? new Date(item.endDate).toLocaleDateString() : '-'}
          </td>
          <td className="px-3.5 py-2.5">
            <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${item.status === 'ACTIVE' ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20 dark:text-emerald-400' :
                item.status === 'CANCELED' ? 'bg-red-500/10 text-red-600 border-red-500/20 dark:text-red-400' :
                  'bg-slate-500/10 text-slate-500 border-slate-500/20 dark:text-slate-400'
              }`}>
              {item.status || 'UNKNOWN'}
            </span>
          </td>
          <td className="px-3.5 py-2.5 text-slate-500 dark:text-slate-400">{item.user?.email || '-'}</td>
          <td className="px-3.5 py-2.5 font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '-'}
          </td>
        </>
      )
    },
    transactions: {
      title: t('dashboard.entities.transactions.title'),
      description: t('dashboard.entities.transactions.description'),
      icon: CreditCard,
      columns: [
        t('dashboard.entities.transactions.columns.reference'),
        t('dashboard.entities.transactions.columns.amount'),
        t('dashboard.entities.transactions.columns.status'),
        t('dashboard.entities.transactions.columns.type'),
        t('dashboard.entities.transactions.columns.method'),
        t('dashboard.entities.transactions.columns.user'),
        t('dashboard.entities.transactions.columns.created')
      ],
      renderRow: (item) => (
        <>
          <td className="px-3.5 py-2.5 font-mono tabular-nums font-medium text-[#0f0a26] dark:text-slate-100">
            {item.referenceCode || 'n/a'}
          </td>
          <td className="px-3.5 py-2.5 font-mono tabular-nums font-medium text-[#0f0a26] dark:text-slate-100">
            ${Number(item.amount || 0).toFixed(2)}
          </td>
          <td className="px-3.5 py-2.5">
            <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${item.status === 'SUCCESS' ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20 dark:text-emerald-400' :
                item.status === 'PENDING' ? 'bg-amber-500/10 text-amber-600 border-amber-500/20 dark:text-amber-400' :
                  item.status === 'FAILED' ? 'bg-red-500/10 text-red-600 border-red-500/20 dark:text-red-400' :
                    'bg-slate-500/10 text-slate-500 border-slate-500/20 dark:text-slate-400'
              }`}>
              {item.status || 'UNKNOWN'}
            </span>
          </td>
          <td className="px-3.5 py-2.5 text-slate-500 capitalize text-xs dark:text-slate-400">
            {item.type || '-'}
          </td>
          <td className="px-3.5 py-2.5 text-slate-500 dark:text-slate-400">
            {item.paymentMethod?.paymentMethod?.name || 'Manual'}
          </td>
          <td className="px-3.5 py-2.5 text-slate-500 dark:text-slate-400">{item.user?.email || '-'}</td>
          <td className="px-3.5 py-2.5 font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '-'}
          </td>
        </>
      )
    },
    feedback: {
      title: 'Feedback de Usuarios',
      description: 'Listado de comentarios, sugerencias y reportes enviados por los usuarios.',
      icon: Users,
      columns: [
        'Mensaje',
        'Email Usuario',
        'Fecha'
      ],
      renderRow: (item) => (
        <>
          <td className="px-3.5 py-2.5 font-medium text-[#0f0a26] max-w-md truncate dark:text-slate-100">
            {item.message}
          </td>
          <td className="px-3.5 py-2.5 text-slate-500 dark:text-slate-400">
            {item.user?.email || 'Anónimo'}
          </td>
          <td className="px-3.5 py-2.5 font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '-'}
          </td>
        </>
      )
    },
    'payment-methods': {
      title: 'Métodos de Pago de Usuarios',
      description: 'Gestión y visualización de tarjetas y métodos de pago registrados por los usuarios.',
      icon: CreditCard,
      columns: [
        'Usuario (Email)',
        'Proveedor',
        'Estado'
      ],
      renderRow: (item) => (
        <>
          <td className="px-3.5 py-2.5 font-medium text-[#0f0a26] dark:text-slate-100">
            {item.user?.email || '-'}
          </td>
          <td className="px-3.5 py-2.5 text-slate-500 dark:text-slate-400">
            {item.paymentMethod?.name || 'Tarjeta/Otro'}
          </td>
          <td className="px-3.5 py-2.5">
            <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${item.active ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20 dark:text-emerald-400' : 'bg-red-500/10 text-red-600 border-red-500/20 dark:text-red-400'
              }`}>
              {item.active ? 'Activo' : 'Inactivo'}
            </span>
          </td>
        </>
      )
    },
    permits: {
      title: 'Roles y Permisos',
      description: 'Gestión de roles de acceso y permisos asignables a los usuarios de la plataforma.',
      icon: Shield,
      columns: [
        'Nombre del Rol',
        'Descripción',
        'Permisos',
        'Fecha de Creación'
      ],
      renderRow: (item) => (
        <>
          <td className="px-3.5 py-2.5 font-semibold text-[#0f0a26] dark:text-slate-100">
            <div className="flex items-center gap-2">
              <Shield size={14} className="text-[#ef5f18]" />
              {item.name || 'Sin nombre'}
            </div>
          </td>
          <td className="px-3.5 py-2.5 text-slate-500 max-w-xs truncate dark:text-slate-400">
            {item.description || '-'}
          </td>
          <td className="px-3.5 py-2.5">
            <span className="inline-flex items-center rounded-full border border-violet-500/20 bg-violet-500/10 px-2.5 py-1 text-xs font-bold text-violet-600 dark:text-violet-400">
              {item.list?.length || 0} permisos
            </span>
          </td>
          <td className="px-3.5 py-2.5 font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '-'}
          </td>
        </>
      )
    },
    wallets: {
      title: 'Billeteras de Usuarios',
      description: 'Vista administrativa de todas las billeteras registradas en la plataforma.',
      icon: Wallet,
      columns: [
        'Usuario',
        'Balance',
        'Moneda',
        'Fecha de Creación'
      ],
      renderRow: (item) => (
        <>
          <td className="px-3.5 py-2.5 font-medium text-[#0f0a26] dark:text-slate-100">
            {item.user?.email || item.userId || '-'}
          </td>
          <td className="px-3.5 py-2.5">
            <span className={`font-mono tabular-nums font-bold ${
              Number(item.balance) > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500'
            }`}>
              ${Number(item.balance || 0).toFixed(2)}
            </span>
          </td>
          <td className="px-3.5 py-2.5 text-slate-500 dark:text-slate-400">
            {item.currency || 'USD'}
          </td>
          <td className="px-3.5 py-2.5 font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '-'}
          </td>
        </>
      )
    },
    'system-payment-methods': {
      title: 'Métodos de Pago del Sistema',
      description: 'Configuración de los métodos de pago disponibles en la plataforma.',
      icon: CreditCard,
      columns: [
        'Nombre',
        'Código',
        'Estado',
        'Fecha de Creación'
      ],
      renderRow: (item) => (
        <>
          <td className="px-3.5 py-2.5 font-medium text-[#0f0a26] dark:text-slate-100">
            <div className="flex items-center gap-2">
              <CreditCard size={14} className="text-[#ef5f18]" />
              {item.name || '-'}
            </div>
          </td>
          <td className="px-3.5 py-2.5">
            <span className="inline-flex items-center rounded border border-[#150f2b]/10 bg-slate-100 px-2 py-1 font-mono text-xs font-semibold text-slate-600 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300">
              {item.code || '-'}
            </span>
          </td>
          <td className="px-3.5 py-2.5">
            <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${item.active ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20 dark:text-emerald-400' : 'bg-red-500/10 text-red-600 border-red-500/20 dark:text-red-400'
              }`}>
              {item.active ? 'Activo' : 'Inactivo'}
            </span>
          </td>
          <td className="px-3.5 py-2.5 font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '-'}
          </td>
        </>
      )
    },
    cms: {
      title: 'Contenido Corporativo (CMS)',
      description: 'Gestión de documentos corporativos (Términos, Privacidad, Misión, Visión, Objetivos).',
      icon: FileText,
      columns: [
        'Clave',
        'Título',
        'Descripción',
        'Fecha de Creación'
      ],
      renderRow: (item) => (
        <>
          <td className="px-3.5 py-2.5 font-medium text-[#0f0a26] dark:text-slate-100">
            <div className="flex items-center gap-2">
              <FileText size={14} className="text-[#ef5f18]" />
              {item.key || '-'}
            </div>
          </td>
          <td className="px-3.5 py-2.5 font-medium text-slate-500 dark:text-slate-400">
            {item.title || '-'}
          </td>
          <td className="px-3.5 py-2.5 text-slate-500 dark:text-slate-400">
            {item.description || '-'}
          </td>
          <td className="px-3.5 py-2.5 font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '-'}
          </td>
        </>
      )
    },
    universities: {
      title: 'Universidades',
      description: 'Gestión de universidades e instituciones educativas.',
      icon: GraduationCap,
      columns: [
        'Nombre',
        'Nombre Corto',
        'Estado',
        'Fecha de Creación'
      ],
      renderRow: (item) => (
        <>
          <td className="px-3.5 py-2.5 font-medium text-[#0f0a26] dark:text-slate-100">
            <div className="flex items-center gap-2">
              <GraduationCap size={14} className="text-[#ef5f18]" />
              {item.name || '-'}
            </div>
          </td>
          <td className="px-3.5 py-2.5">
            <span className="inline-flex items-center rounded border border-[#150f2b]/10 bg-slate-100 px-2 py-1 font-mono text-xs font-semibold text-slate-600 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300">
              {item.shortName || '-'}
            </span>
          </td>
          <td className="px-3.5 py-2.5">
            <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${item.isActive ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20 dark:text-emerald-400' : 'bg-red-500/10 text-red-600 border-red-500/20 dark:text-red-400'}`}>
              {item.isActive ? 'Activa' : 'Inactiva'}
            </span>
          </td>
          <td className="px-3.5 py-2.5 font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '-'}
          </td>
        </>
      )
    },
  };

  const config = ENTITY_CONFIG[entity];

  // Opciones de rol para el filtro de usuarios (Permit.name)
  const { data: permitsData } = useQuery({
    queryKey: ["admin-user-permit-options"],
    queryFn: async () => {
      const { data } = await apiClient.get(DashboardEndpoints.api.permits, {
        params: { limit: 100 },
      });
      return (data?.list ?? []) as { id: string; name: string }[];
    },
    enabled: entity === "users",
    staleTime: 5 * 60 * 1000,
  });

  const ROLE_LABELS: Record<string, string> = {
    ADMIN: "Administrador",
    USER: "Nutricionista",
    PATIENT: "Paciente",
    CLINIC: "Clínica",
  };

  const permitOptions = (permitsData ?? [])
    .filter((permit) => permit.name !== "SUPERADMIN")
    .map((permit) => ({
      name: permit.name,
      label: ROLE_LABELS[permit.name] ?? permit.name,
    }));

  const { openModal, closeModal } = useModalStore();

  const { user } = useAuthStore();

  const permissionsMap: Record<string, { create?: string; update?: string; delete?: string }> = {
    users: { update: "USER_UPDATE", delete: "USER_DELETE" },
    subscriptions: { update: "SUBSCRIPTION_UPDATE", delete: "SUBSCRIPTION_DELETE" },
    wallets: { update: "USER_WALLET_UPDATE" },
    "payment-methods": { update: "USER_PAYMENT_METHOD_UPDATE", delete: "USER_PAYMENT_METHOD_DELETE" },
    "system-payment-methods": { update: "PAYMENT_METHOD_UPDATE", delete: "PAYMENT_METHOD_DELETE" },
    cms: { create: "CMS_CREATED", update: "CMS_UPDATE", delete: "CMS_DELETE" },
    universities: { create: "UNIVERSITY_CREATED", update: "UNIVERSITY_UPDATED", delete: "UNIVERSITY_DELETED" },
  };

  const entityPerms = permissionsMap[entity];
  const userHasCreatePerm = entityPerms?.create ? user?.permits?.list?.includes(entityPerms.create) : true;
  const userHasUpdatePerm = entityPerms?.update ? user?.permits?.list?.includes(entityPerms.update) : true;
  const userHasDeletePerm = entityPerms?.delete ? user?.permits?.list?.includes(entityPerms.delete) : true;

  const supportsCreate = ['cms', 'universities'].includes(entity) && userHasCreatePerm;
  const supportsEdit = ['users', 'subscriptions', 'wallets', 'payment-methods', 'system-payment-methods', 'cms', 'universities'].includes(entity) && userHasUpdatePerm;
  const supportsDelete = ['users', 'subscriptions', 'payment-methods', 'system-payment-methods', 'cms', 'universities'].includes(entity) && userHasDeletePerm;

  const handleCreate = () => {
    let formPath = "";
    let sendPath = "";

    if (entity === 'cms') {
      formPath = `/api/cms/form/create`;
      sendPath = `/api/cms/create`;
    } else if (entity === 'universities') {
      openModal(
        <UniversityFormModal
          onClose={closeModal}
          onSuccess={() => {
            closeModal();
            fetchData({ page, limit: 10, q: searchTerm, status: statusFilter });
          }}
        />
      );
      return;
    }

    if (formPath) {
      openModal(
        <DynamicRenderForm
          path={formPath}
          pathSend={sendPath || undefined}
          cb={() => {
            closeModal();
            fetchData({
              page,
              limit: 10,
              q: searchTerm,
              status: statusFilter,
            });
          }}
        />
      );
    }
  };

  const handleUpdate = (item: CrudItem) => {
    let formPath = "";
    let sendPath = "";

    if (entity === 'users') {
      formPath = `/api/user/form/update?id=${item.id}`;
      sendPath = `/api/user/${item.id}/update`;
    } else if (entity === 'subscriptions') {
      formPath = `/api/user/form/subscription?id=${item.id}`;
      sendPath = `/api/user/subscriptions/${item.id}/update`;
    } else if (entity === 'wallets') {
      formPath = `/api/wallet/form/update?id=${item.id}`;
      sendPath = `/api/wallet/${item.id}/update`;
    } else if (entity === 'payment-methods') {
      formPath = `/api/user/form/payment-method?id=${item.id}&internal=update`;
      sendPath = `/api/user/payment-method/${item.id}/update`;
    } else if (entity === 'system-payment-methods') {
      formPath = `/api/payment-methods/form/update?id=${item.id}`;
      sendPath = `/api/payment-methods/${item.id}/update`;
    } else if (entity === 'cms') {
      formPath = `/api/cms/form/update?id=${item.id}`;
      sendPath = `/api/cms/${item.id}/update`;
    } else if (entity === 'universities') {
      openModal(
        <UniversityFormModal
          university={item as unknown as UniversityModalRow}
          onClose={closeModal}
          onSuccess={() => {
            closeModal();
            fetchData({ page, limit: 10, q: searchTerm, status: statusFilter });
          }}
        />
      );
      return;
    }

    if (formPath) {
      openModal(
        <DynamicRenderForm
          path={formPath}
          pathSend={sendPath || undefined}
          cb={() => {
            closeModal();
            fetchData({
              page,
              limit: 10,
              q: searchTerm,
              status: statusFilter,
            });
          }}
        />
      );
    }
  };

  const handleDelete = (item: CrudItem) => {
    let deletePath = "";

    if (entity === 'users') {
      deletePath = `/api/user/${item.id}/delete`;
    } else if (entity === 'subscriptions') {
      deletePath = `/api/user/subscriptions/${item.id}/delete`;
    } else if (entity === 'payment-methods') {
      deletePath = `/api/user/payment-method/${item.id}/delete`;
    } else if (entity === 'system-payment-methods') {
      deletePath = `/api/payment-methods/${item.id}/delete`;
    } else if (entity === 'cms') {
      deletePath = `/api/cms/${item.id}/delete`;
    } else if (entity === 'universities') {
      openModal(
        <DeleteAlert
          isOpen={true}
          onClose={closeModal}
          onConfirm={async () => {
            try {
              await apiClient.delete(`/api/universities/${item.id}`);
            } catch (err) {
              console.error(err);
            }
            closeModal();
            fetchData({ page, limit: 10, q: searchTerm, status: statusFilter });
          }}
          title={`Eliminar "${item.name}"`}
          description="Esta acción desactivará la universidad. No se eliminarán las solicitudes de campus asociadas."
        />
      );
      return;
    }

    if (deletePath) {
      openModal(
        <DeleteAlert
          isOpen={true}
          onClose={closeModal}
          onConfirm={async () => {
            try {
              await apiClient.post(deletePath);
            } catch (err) {
              console.error(err);
            }
            closeModal();
            fetchData({
              page,
              limit: 10,
              q: searchTerm,
              status: statusFilter,
            });
          }}
        />
      );
    }
  };

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [permitNames, setPermitNames] = useState<string[]>([]);
  const [emailVerified, setEmailVerified] = useState<"" | "true" | "false">("");

  const {
    data,
    loading,
    error,
    totalPages,
    total,
    fetchData: fetchDataRaw,
  } = useAdminCrud(entity);

  // Inyecta los filtros avanzados de usuarios en cada request del listado.
  const fetchData = useCallback(
    (params: { page: number; limit: number; q: string; status?: string }) =>
      fetchDataRaw({
        ...params,
        permitName: entity === "users" ? permitNames : undefined,
        emailVerified:
          entity === "users" && emailVerified !== ""
            ? emailVerified === "true"
            : undefined,
      }),
    [fetchDataRaw, entity, permitNames, emailVerified],
  );

  useEffect(() => {
    if (config) {
      fetchData({
        page,
        limit: 10,
        q: searchTerm,
        status: statusFilter,
      });
    }
  }, [entity, page, searchTerm, statusFilter, fetchData]);

  if (!config) {
    if (entity) return notFound();
    return null;
  }

  const Icon = config.icon || Settings;

  const handlePrevPage = () => {
    if (page > 1) setPage(page - 1);
  };

  const handleNextPage = () => {
    if (page < totalPages) setPage(page + 1);
  };

  return (
    <div className="px-4 py-6 space-y-6 font-sans">

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <div className={EYEBROW}>
            <span>Administración</span>
            <span className={BRASS_DOT} aria-hidden />
            <span className="truncate">{ensureString(config.title)}</span>
          </div>
          <h1 className={`${PAGE_TITLE} flex items-center gap-2 capitalize`}>
            <Icon className="text-[#ef5f18]" />
            {ensureString(config.title)}
          </h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{ensureString(config.description)}</p>
        </div>
        {supportsCreate && (
          <button
            onClick={handleCreate}
            className={`px-4 py-2.5 text-sm ${CTA_BRASS}`}
          >
            <Plus size={16} />
            Crear Nuevo
          </button>
        )}
      </div>

      {/* TOOLBAR / FILTROS */}
      <div className={`rounded-2xl p-4 sm:p-5 space-y-4 ${GLASS}`}>
        <div className="flex flex-col md:flex-row md:items-end gap-3">
          <div className="flex-1 min-w-0">
            <label
              htmlFor="entity-search"
              className={`${LABEL_SM} mb-1 font-semibold uppercase tracking-wider`}
            >
              Buscar
            </label>
            <div className="relative">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500"
                size={18}
              />
              <input
                id="entity-search"
                type="text"
                placeholder={`${t('dashboard.entities.common.search_in')} ${ensureString(config.title)}...`}
                className={`pl-10 ${INPUT}`}
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>
          <div className="w-full md:w-56">
            <label
              htmlFor="entity-status"
              className={`${LABEL_SM} mb-1 font-semibold uppercase tracking-wider`}
            >
              Estado
            </label>
            <div className="relative">
              <Filter
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500"
                size={16}
              />
              <select
                id="entity-status"
                className={`pl-9 ${INPUT}`}
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">Todos los estados</option>
                {entity === 'users' && (
                  <>
                    <option value="ACTIVE">Activo</option>
                    <option value="SUSPENDED">Suspendido</option>
                  </>
                )}
                {entity === 'subscriptions' && (
                  <>
                    <option value="ACTIVE">Activa</option>
                    <option value="CANCELED">Cancelada</option>
                  </>
                )}
                {entity === 'transactions' && (
                  <>
                    <option value="SUCCESS">Exitosa</option>
                    <option value="PENDING">Pendiente</option>
                    <option value="FAILED">Fallida</option>
                  </>
                )}
              </select>
            </div>
          </div>
        </div>

        {/* FILTROS AVANZADOS DE USUARIOS */}
        {entity === "users" && (
          <div className="border-t border-[#261a66]/10 dark:border-white/10 pt-4 space-y-4">
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className={`${LABEL_SM} font-semibold uppercase tracking-wider`}>
                  Tipo de usuario
                </span>
                {permitNames.length > 0 ? (
                  <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#c24a10] dark:text-[#ffb594]">
                    {permitNames.length} seleccionado(s)
                  </span>
                ) : null}
              </div>
              {permitOptions.length === 0 ? (
                <span className="text-xs text-slate-400 dark:text-slate-500">
                  Cargando roles...
                </span>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {permitOptions.map((permit) => {
                    const active = permitNames.includes(permit.name);
                    return (
                      <button
                        key={permit.name}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setPage(1);
                          setPermitNames((prev) =>
                            prev.includes(permit.name)
                              ? prev.filter((name) => name !== permit.name)
                              : [...prev, permit.name],
                          );
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? "border-[var(--brand-accent)] bg-[var(--brand-accent)] text-[var(--brand-accent-contrast)]"
                            : "border-[#261a66]/15 bg-transparent text-[#261a66]/70 hover:border-[var(--brand-primary)]/60 hover:text-[#261a66] dark:border-white/15 dark:text-slate-300 dark:hover:text-slate-100"
                        }`}
                      >
                        {active ? <Check size={12} /> : null}
                        {permit.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-end gap-4">
              <div className="w-full sm:w-56">
                <label
                  htmlFor="entity-email-verified"
                  className={`${LABEL_SM} mb-1 font-semibold uppercase tracking-wider`}
                >
                  Correo verificado
                </label>
                <select
                  id="entity-email-verified"
                  className={INPUT}
                  value={emailVerified}
                  onChange={(e) => {
                    setEmailVerified(e.target.value as "" | "true" | "false");
                    setPage(1);
                  }}
                >
                  <option value="">Todos</option>
                  <option value="true">Verificado</option>
                  <option value="false">No verificado</option>
                </select>
              </div>

              {(permitNames.length > 0 || emailVerified !== "" || statusFilter !== "") && (
                <button
                  type="button"
                  onClick={() => {
                    setPermitNames([]);
                    setEmailVerified("");
                    setStatusFilter("");
                    setPage(1);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-bold text-red-600 transition-colors hover:bg-red-500/20 cursor-pointer dark:text-red-400"
                >
                  <X size={14} /> Limpiar filtros
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ERROR MESSAGE */}
      {error && (
        <div className="p-4 rounded-xl text-sm border border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400">
          {error}
        </div>
      )}

      {/* TABLA GENÉRICA */}
      <div className={`rounded-2xl overflow-hidden ${CARD}`}>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className={TABLE_HEAD}>
                {config.columns.map((col, idx) => (
                  <th scope="col" key={idx} className="px-3.5 py-2.5 text-[10px] font-medium">{ensureString(col)}</th>
                ))}
                <th scope="col" className="px-3.5 py-2.5 text-right text-[10px] font-medium">{t('dashboard.entities.common.actions')}</th>
              </tr>
            </thead>
            <tbody className="text-sm">
              {loading ? (
                // Skeletons
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    {Array.from({ length: config.columns.length + 1 }).map((_, cIdx) => (
                      <td key={cIdx} className="px-3.5 py-2.5">
                        <div className="h-4 bg-slate-100 rounded w-2/3 dark:bg-slate-800"></div>
                      </td>
                    ))}
                  </tr>
                ))
              ) : data.length === 0 ? (
                <tr>
                  <td colSpan={config.columns.length + 1} className="px-6 py-10 text-center text-slate-500 dark:text-slate-400">
                    {t('dashboard.entities.common.no_data')}
                  </td>
                </tr>
              ) : (
                (data as CrudItem[]).map((item) => (
                  <tr key={item.id} className={TABLE_ROW}>
                    {config.renderRow(item)}
                    <td className="px-3.5 py-2.5 text-right">
                      <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                        {entity === 'transactions' && item.status === 'PENDING' && user?.permits?.list?.includes('TRANSACTION_UPDATE') && (
                          <>
                            <button
                              onClick={() => {
                                openModal(
                                  <TransactionConfirmModal
                                    transaction={item as unknown as TransactionModalRow}
                                    action="approve"
                                    onClose={closeModal}
                                    onSuccess={() => {
                                      closeModal();
                                      fetchData({
                                        page,
                                        limit: 10,
                                        q: searchTerm,
                                        status: statusFilter,
                                      });
                                    }}
                                  />
                                );
                              }}
                              className="p-1.5 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 rounded-lg transition-colors"
                              title="Aprobar pago"
                            >
                              <Check size={16} />
                            </button>
                            <button
                              onClick={() => {
                                openModal(
                                  <TransactionConfirmModal
                                    transaction={item as unknown as TransactionModalRow}
                                    action="reject"
                                    onClose={closeModal}
                                    onSuccess={() => {
                                      closeModal();
                                      fetchData({
                                        page,
                                        limit: 10,
                                        q: searchTerm,
                                        status: statusFilter,
                                      });
                                    }}
                                  />
                                );
                              }}
                              className="p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg transition-colors"
                              title="Rechazar pago"
                            >
                              <X size={16} />
                            </button>
                          </>
                        )}
                        {entity === 'users' && (
                          <button
                            onClick={() => router.push(`/dashboard/users/${item.id}`)}
                            className="p-1.5 text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-950/30 rounded-lg transition-colors"
                            title="Ver ficha"
                          >
                            <Eye size={16} />
                          </button>
                        )}
                        {supportsEdit && (
                          <button
                            onClick={() => handleUpdate(item)}
                            className="p-1.5 text-orange-500 hover:bg-orange-50 dark:hover:bg-orange-950/30 rounded-lg transition-colors"
                            title={t('actions.edit')}
                          >
                            <Pencil size={16} />
                          </button>
                        )}
                        {supportsDelete && (
                          <button
                            onClick={() => handleDelete(item)}
                            className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-colors"
                            title={t('actions.delete')}
                          >
                            <Trash size={16} />
                          </button>
                        )}
                        {!supportsEdit && !supportsDelete && !(entity === 'transactions' && item.status === 'PENDING' && user?.permits?.list?.includes('TRANSACTION_UPDATE')) && (
                          <span className="text-slate-400 dark:text-slate-500 text-xs font-medium">—</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINACIÓN */}
        {!loading && totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-[#150f2b]/12 px-6 py-3 text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
            <span className="font-mono tabular-nums">
              Mostrando {data.length} de {total} registros
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={handlePrevPage}
                disabled={page === 1}
                className="p-1.5 rounded-lg border border-[#261a66]/15 text-[#261a66]/70 hover:bg-[#261a66]/[0.05] disabled:opacity-40 transition-colors dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/5"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="font-mono tabular-nums text-xs font-medium text-[#0f0a26] dark:text-slate-100">
                Página {page} de {totalPages}
              </span>
              <button
                onClick={handleNextPage}
                disabled={page === totalPages}
                className="p-1.5 rounded-lg border border-[#261a66]/15 text-[#261a66]/70 hover:bg-[#261a66]/[0.05] disabled:opacity-40 transition-colors dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/5"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
