import { redirect } from 'next/navigation';
import { getAuthContext, getFastAuthClaims } from '@/lib/auth';
import { HrmsConsoleClient } from '@/components/hrms/HrmsConsoleClient';

export default async function HrmsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  // Fast 0-DB JWT cookie check for instant route switch; strict live DB auth & RBAC is enforced in /api/hrms/bootstrap & all /api/hrms/* routes
  const fastClaims = await getFastAuthClaims();
  if (!fastClaims) {
    const auth = await getAuthContext();
    if (!auth) {
      redirect('/login');
    }
    if (auth.company.slug !== slug) {
      redirect(`/w/${auth.company.slug}/hrms`);
    }
    return <HrmsConsoleClient companySlug={auth.company.slug} />;
  }

  return <HrmsConsoleClient companySlug={slug} />;
}
