import { redirect } from "next/navigation";

export default function ServicesIndexPage() {
  redirect("/dashboard/inventario?tab=servicios");
}
