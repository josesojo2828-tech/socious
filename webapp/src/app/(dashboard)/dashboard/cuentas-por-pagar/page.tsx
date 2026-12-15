import { redirect } from "next/navigation";

export default function PayablesIndexPage() {
  redirect("/dashboard/cobros-pagos?tab=pagos");
}
