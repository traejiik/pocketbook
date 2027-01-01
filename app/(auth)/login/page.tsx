import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { LoginForm } from './LoginForm';
import { shortEmail } from '@/lib/owner/email';
import { ownerOrder } from '@/lib/owner/order';
import { appVersion } from '@/lib/version';

export const dynamic = 'force-dynamic';

export default async function LoginPage({ searchParams }: {
  searchParams: Promise<{ passwordChanged?: string }>;
}) {
  const owner = await prisma.user.findFirst({ orderBy: ownerOrder, select: { displayName: true, email: true } });
  if (!owner) redirect('/setup');
  const settings = await prisma.appSettings.findUnique({ where: { id: 'singleton' }, select: { instanceName: true, showFullEmail: true } });
  // Shortened here, so the whole address never reaches a browser that has not signed in.
  const email = settings?.showFullEmail ? owner.email : shortEmail(owner.email);
  const version = appVersion();
  const instanceName = settings?.instanceName ?? '';
  const host = (await headers()).get('host') ?? '';
  return <LoginForm displayName={owner.displayName} email={email} version={version} instanceName={instanceName} host={host} passwordChanged={(await searchParams).passwordChanged === '1'} />;
}
