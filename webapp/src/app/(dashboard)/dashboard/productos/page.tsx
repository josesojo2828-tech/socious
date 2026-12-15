import { redirect } from "next/navigation";

export default function ProductsIndexPage() {
  redirect("/dashboard/inventario?tab=productos");
}
