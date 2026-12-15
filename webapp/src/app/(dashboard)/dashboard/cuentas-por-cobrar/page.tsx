import { redirect } from "next/navigation";

export default function ReceivablesIndexPage() {
  redirect("/dashboard/cobros-pagos?tab=cobros");
}
