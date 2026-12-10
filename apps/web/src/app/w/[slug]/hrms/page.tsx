import { redirect } from 'next/navigation';
import { getAuthContext } from '@/lib/auth';
import { HrmsConsoleClient } from '@/components/hrms/HrmsConsoleClient';

export default async function HrmsPage({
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
    redirect(`/w/${auth.company.slug}/hrms`);
  }

  return <HrmsConsoleClient companySlug={auth.company.slug} />;
}
