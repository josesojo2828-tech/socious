import { redirect } from "next/navigation";

export default function IdentityIndexPage() {
  redirect("/dashboard/configuracion?tab=identity");
}
