import { redirect } from "next/navigation";

export default function MaterialsIndexPage() {
  redirect("/dashboard/inventario?tab=materiales");
}
