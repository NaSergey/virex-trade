import type { ReactNode } from 'react';
import { headers } from 'next/headers';
import { JOURNAL_URL } from '@/shared/config/site';
import { HOME_OF, journalHost } from '@/shared/lib/utils/app-part';
import { AdminChrome } from '../../(internal)/AdminChrome';

/**
 * Страницы админки за входом. Адреса на поддомене — без `/admin`: `proxy.ts`
 * переписывает `admin.<домен>/saved` сюда, в `/admin/saved`. Сам вход
 * (`/login`) — вне этой группы, без обвязки.
 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const host = (await headers()).get('host');
  const terminalHref = `${host ? `//${journalHost(host)}` : JOURNAL_URL}${HOME_OF.journal}`;
  return <AdminChrome terminalHref={terminalHref}>{children}</AdminChrome>;
}
