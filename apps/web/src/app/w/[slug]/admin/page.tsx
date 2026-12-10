import { redirect } from 'next/navigation';
import { hasAnyAdminPermission } from '@vo/rbac';
import { getAuthContext, getFastAuthClaims } from '@/lib/auth';
import { AdminDashboardClient } from '@/components/admin/AdminDashboardClient';

export default async function AdminPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  // Fast 0-DB JWT cookie check for instant route switch; strict live DB RBAC is enforced in /api/admin/bootstrap & all /api/admin/* routes
  const fastClaims = await getFastAuthClaims();
  if (!fastClaims) {
    const auth = await getAuthContext();
    if (!auth) {
      redirect('/login');
    }
    if (auth.company.slug !== slug) {
      redirect(`/w/${auth.company.slug}/admin`);
    }
    const allowed = hasAnyAdminPermission({
      statusState: auth.membership.statusState,
      isSystemAdmin: auth.role.isSystemAdmin,
      workspacePermissions: auth.role.workspacePermissions,
    });
    if (!allowed) {
      redirect(`/w/${auth.company.slug}/office`);
    }
    return <AdminDashboardClient companySlug={auth.company.slug} />;
  }

  return <AdminDashboardClient companySlug={slug} />;
}
