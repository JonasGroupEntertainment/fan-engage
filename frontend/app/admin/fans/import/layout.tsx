import { superAdminOnly } from "@/lib/admin-guard";

/** Importing fans is for platform super admins (see ./actions.ts). */
export default async function FanImportLayout({ children }: { children: React.ReactNode }) {
  await superAdminOnly("/admin/fans/import");
  return <>{children}</>;
}
