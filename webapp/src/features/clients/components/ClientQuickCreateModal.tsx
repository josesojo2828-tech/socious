"use client";

import { useState } from "react";
import { UserPlus } from "lucide-react";
import { apiClient } from "@/shared/api/api.client";
import { useToastStore } from "@/shared/store/ui/useToastStore";
import { useModalStore } from "@/shared/store/ui/useModalStore";
import { Button } from "@/shared/components/atoms/Button";
import { Input } from "@/shared/components/atoms/Input";
import { LABEL_SM } from "@/shared/lib/maison-style";
import { ClientEndpoints } from "@/features/clients/services/clients.endpoints";
import type { Client } from "@/features/clients/types/client.type";
import {
  buildClientPayload,
  validateClientForm,
  type ClientForm as ClientFormValues,
} from "@/features/clients/lib/client-form";

const EMPTY_FORM: ClientFormValues = {
  name: "",
  taxId: "",
  phone: "",
  email: "",
};

function apiMessage(error: unknown, fallback: string): string {
  const maybe = error as { response?: { data?: { message?: string } } };
  return maybe?.response?.data?.message || fallback;
}

export interface ClientQuickCreateModalProps {
  /** Receives the client the API created so the caller can select it at once. */
  onCreated: (client: Client) => void;
}

/**
 * Lightweight client creation from the POS: the fields a walk-in customer
 * needs to be attached to a sale. The full CRM form stays in Clientes.
 */
export function ClientQuickCreateModal({
  onCreated,
}: ClientQuickCreateModalProps) {
  const { addToast } = useToastStore();
  const { closeModal } = useModalStore();

  const [form, setForm] = useState<ClientFormValues>(EMPTY_FORM);
  const [busy, setBusy] = useState<boolean>(false);

  const patchForm = (patch: Partial<ClientFormValues>) =>
    setForm((current) => ({ ...current, ...patch }));

  const close = () => closeModal();

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const validation = validateClientForm(form);
    if (validation) {
      addToast({ type: "warning", title: "Clientes", message: validation });
      return;
    }

    setBusy(true);
    try {
      const { data } = await apiClient.post<Client>(
        ClientEndpoints.list,
        buildClientPayload(form),
      );
      addToast({
        type: "success",
        title: "Clientes",
        message: "Cliente creado.",
      });
      onCreated(data);
      close();
    } catch (error) {
      addToast({
        type: "error",
        title: "Clientes",
        message: apiMessage(error, "No se pudo crear el cliente."),
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="flex items-center gap-2 text-xs uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
        <UserPlus className="h-4 w-4 text-[#b2944a]" />
        Nuevo cliente
      </div>

      <p className="text-sm text-slate-500 dark:text-slate-400">
        Completá los datos mínimos y el cliente quedará seleccionado en la venta.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className={`${LABEL_SM} sm:col-span-2`}>
          Nombre *
          <Input
            required
            className="mt-1"
            value={form.name}
            onChange={(event) => patchForm({ name: event.target.value })}
            placeholder="Nombre y apellido"
          />
        </label>

        <label className={LABEL_SM}>
          Documento (RIF / cédula)
          <Input
            className="mt-1"
            value={form.taxId ?? ""}
            onChange={(event) => patchForm({ taxId: event.target.value })}
            placeholder="V-12345678"
          />
        </label>

        <label className={LABEL_SM}>
          Teléfono
          <Input
            className="mt-1"
            value={form.phone ?? ""}
            onChange={(event) => patchForm({ phone: event.target.value })}
            placeholder="0414-0000000"
          />
        </label>

        <label className={`${LABEL_SM} sm:col-span-2`}>
          Correo
          <Input
            type="email"
            className="mt-1"
            value={form.email ?? ""}
            onChange={(event) => patchForm({ email: event.target.value })}
            placeholder="cliente@correo.com"
          />
        </label>
      </div>

      <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-white/10">
        <Button variant="ghost" onClick={close} disabled={busy}>
          Cancelar
        </Button>
        <Button
          type="submit"
          variant="primary"
          loading={busy}
          loadingText="Guardando…"
        >
          Crear cliente
        </Button>
      </div>
    </form>
  );
}
