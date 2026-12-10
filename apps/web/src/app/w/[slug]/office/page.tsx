import { redirect } from 'next/navigation';
import { getAuthContext, getFastAuthClaims } from '@/lib/auth';
import { VirtualOfficeWorkspace } from '@/components/office/VirtualOfficeWorkspace';

export default async function OfficePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  // Fast 0-DB JWT cookie check for instant navigation; full DB auth & tenant check runs in /api/office/bootstrap
  const fastClaims = await getFastAuthClaims();
  if (!fastClaims) {
    const auth = await getAuthContext();
    if (!auth) {
      redirect('/login');
    }
    if (auth.company.slug !== slug) {
      redirect(`/w/${auth.company.slug}/office`);
    }
    return <VirtualOfficeWorkspace companySlug={auth.company.slug} />;
  }

  return <VirtualOfficeWorkspace companySlug={slug} />;
}
