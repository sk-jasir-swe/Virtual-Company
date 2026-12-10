import type { Metadata } from 'next';
import { DemoOfficeWorkspace } from '@/components/demo/DemoOfficeWorkspace';

export const metadata: Metadata = {
  title: 'Interactive Demo — Commonfloor Virtual Office',
  description:
    'Experience Commonfloor live without signing up: explore the 3D headquarters and 2D floor plan, knock on executive cabins, draw on the room whiteboard, chat with simulated colleagues, and test RBAC roles.',
};

export default async function DemoPage({
  searchParams,
}: {
  searchParams: Promise<{ tour?: string }>;
}) {
  const params = await searchParams;
  return <DemoOfficeWorkspace initialTour={params.tour ?? null} />;
}
