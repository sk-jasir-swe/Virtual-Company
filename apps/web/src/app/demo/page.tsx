import { DemoOfficeWorkspace } from '@/components/demo/DemoOfficeWorkspace';
import { publicPageMetadata } from '@/lib/site';

export const metadata = publicPageMetadata(
  '/demo',
  'Virtual Office Demo | RemoteAtrium',
  'Tour the Meridian Labs demo office in RemoteAtrium. Switch between the 2D and 3D floor plans, knock on a cabin door, and try the whiteboard without signing up.',
);

export default async function DemoPage({
  searchParams,
}: {
  searchParams: Promise<{ tour?: string }>;
}) {
  const params = await searchParams;
  return <DemoOfficeWorkspace initialTour={params.tour ?? null} />;
}
