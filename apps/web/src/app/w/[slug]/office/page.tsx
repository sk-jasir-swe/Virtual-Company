import { redirect } from 'next/navigation';
import { getAuthContext } from '@/lib/auth';
import { VirtualOfficeWorkspace } from '@/components/office/VirtualOfficeWorkspace';

export default async function OfficePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const auth = await getAuthContext();

  if (!auth) {
    redirect('/login');
  }

  if (auth.company.slug !== slug) {
    redirect(`/w/${auth.company.slug}/office`);
  }

  return <VirtualOfficeWorkspace companySlug={auth.company.slug} />;
}
