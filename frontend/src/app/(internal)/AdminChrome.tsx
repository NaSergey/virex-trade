'use client';

import { Suspense, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Bookmark,
  CircleUserRound,
  Menu,
  Search,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { AuthGuard, useAuth } from '@/features/auth';
import { Button } from '@/shared/ui/Button';
import { EmptyState } from '@/shared/ui/EmptyState';
import { LocaleSwitch } from '@/shared/ui/LocaleSwitch';
import { Wrap } from '@/shared/ui/Wrap';
import { usePersistentValue } from '@/shared/lib/storage/usePersistentValue';
import { adminPath } from '@/shared/lib/utils/admin-host';
import { setSoundOn, soundOn } from '@/views/english/game/sound';
import { currentSection, findItems, sections } from './admin-sections';
import s from './admin-chrome.module.css';

const toLogin = (path: string) =>
  '/login?next=' + encodeURIComponent(adminPath(path));

export function AdminChrome({
  children,
  terminalHref,
}: {
  children: ReactNode;
  terminalHref: string;
}) {
  const t = useTranslations('adminShell');
  const { user, loading } = useAuth();
  return (
    <>
      <Suspense fallback={<div className={s.bar} />}>
        <Navigation terminalHref={terminalHref} />
      </Suspense>
      <AuthGuard loginUrl={toLogin}>
        {!loading && user && !user.isAdmin ? (
          <Wrap page>
            <EmptyState title={t('deniedTitle')}>{t('deniedBody')}</EmptyState>
          </Wrap>
        ) : (
          children
        )}
      </AuthGuard>
    </>
  );
}

const destinations = sections.flatMap((group) => group.items);
const decode = (raw: string | null) => raw ?? '';
const encode = (raw: string) => raw || null;

function Navigation({ terminalHref }: { terminalHref: string }) {
  const path = adminPath(usePathname());
  const mode = useSearchParams().get('mode');
  const { section, item } = currentSection(path, mode);
  const { user } = useAuth();
  const [stored, setStored] = usePersistentValue<string>(
    'admin.pins.v1.' + (user?.id ?? 'guest'),
    decode,
    '',
    encode,
  );
  const pinned = stored
    .split('|')
    .flatMap((href) =>
      destinations.filter((d) => d.href === href && href !== 'terminal'),
    );
  const active = pinned.includes(item);
  const pinTitle = active ? 'Открепить страницу' : 'Закрепить страницу';
  function pin() {
    setStored(
      (active ? pinned.filter((d) => d !== item) : [item, ...pinned])
        .map((d) => d.href)
        .join('|'),
    );
  }
  const [search, setSearch] = useState('');
  const [account, setAccount] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const matches = sections
    .map((group) => ({
      group,
      items: findItems(group, search),
    }))
    .filter((row) => row.items.length);
  function open(profile: boolean) {
    setSearch('');
    setAccount(profile);
    dialog.current?.showModal();
    if (list.current) list.current.scrollTop = 0;
  }
  function close() {
    dialog.current?.close();
  }
  function leave(e: React.MouseEvent<HTMLAnchorElement>) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (
      document.querySelector('[data-dealer-unsaved]') &&
      !confirm('Закрыть настройки без сохранения?')
    ) {
      e.preventDefault();
      return;
    }
    close();
  }
  return (
    <>
      <header className={'top ' + s.bar} data-admin-header="">
        <div className={'top-in ' + s.row}>
          <Button
            variant="none"
            className={s.trigger}
            onClick={() => open(false)}
            aria-haspopup="dialog"
            aria-label={'Все разделы. ' + section.title + ' · ' + item.label}
          >
            <Menu size={22} />
            <span className={s.location}>
              <small className="lbl">{section.title}</small>
              <strong>{item.label}</strong>
            </span>
          </Button>
          <div id="adm-m-slot" className={s.tools} />
          <Button
            variant="none"
            className={s.icon}
            onClick={pin}
            title={pinTitle}
            aria-label={pinTitle}
            aria-pressed={active}
          >
            <Bookmark size={19} fill={active ? 'currentColor' : 'none'} />
          </Button>
          <Button
            variant="none"
            className={s.icon}
            onClick={() => open(true)}
            aria-label="Аккаунт и настройки"
            aria-haspopup="dialog"
          >
            <CircleUserRound size={22} />
          </Button>
        </div>
        {!!pinned.length && (
          <nav
            className={'adm-nav ' + s.pins}
            aria-label="Закреплённые страницы"
          >
            {pinned.map((d) => (
              <Link
                key={d.href}
                href={d.href}
                prefetch={false}
                onClick={leave}
                aria-current={d === item ? 'page' : undefined}
              >
                {d.label === 'Сегодня'
                  ? d.href === '/plan'
                    ? 'План'
                    : 'Английский'
                  : d.label}
              </Link>
            ))}
          </nav>
        )}
      </header>
      <dialog
        ref={dialog}
        className={s.dialog}
        aria-label={account ? 'Аккаунт' : 'Все разделы'}
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') e.stopPropagation();
        }}
      >
        <div className={s.panel}>
          <div className={s.title}>
            <Button
              variant="none"
              className={s.icon}
              onClick={close}
              aria-label="Закрыть"
            >
              <X size={20} />
            </Button>
            {account ? (
              <strong className="lbl">Аккаунт</strong>
            ) : (
              <label className={s.search}>
                <Search size={18} />
                <input
                  type="search"
                  className="in"
                  placeholder="Найти раздел или упражнение"
                  aria-label="Поиск по меню"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    if (list.current) list.current.scrollTop = 0;
                  }}
                />
              </label>
            )}
          </div>
          {account ? (
            <Account close={close} />
          ) : (
            <div className={s.items} ref={list}>
              {!matches.length && <p role="status">Ничего не найдено</p>}
              {matches.map(({ group, items }) => (
                <nav key={group.title} aria-label={group.title}>
                  <small className="lbl">
                    <group.icon size={15} />
                    {group.title}
                  </small>
                  {items.map((entry) =>
                    entry.href === 'terminal' ? (
                      <a key={entry.href} href={terminalHref} onClick={leave}>
                        {entry.label}
                        <ArrowUpRight size={16} />
                      </a>
                    ) : (
                      <Link
                        key={entry.href}
                        href={entry.href}
                        prefetch={false}
                        onClick={leave}
                        aria-current={entry === item ? 'page' : undefined}
                      >
                        {entry.label}
                      </Link>
                    ),
                  )}
                </nav>
              ))}
            </div>
          )}
        </div>
      </dialog>
    </>
  );
}

function Account({ close }: { close: () => void }) {
  const t = useTranslations('adminShell');
  const { user, logout } = useAuth();
  const [sound, setSound] = useState(soundOn);
  return (
    <div className={s.account}>
      <strong>{user?.email}</strong>
      <div>
        Язык <LocaleSwitch className="seg-tight" />
      </div>
      <Button
        variant="none"
        aria-pressed={sound}
        onClick={() => {
          setSoundOn(!sound);
          setSound(!sound);
        }}
      >
        {sound ? <Volume2 size={19} /> : <VolumeX size={19} />} Звук в играх ·{' '}
        {sound ? 'вкл' : 'выкл'}
      </Button>
      {user && (
        <Button
          variant="bare"
          tight
          onClick={() => {
            close();
            void logout();
          }}
        >
          {t('logout')}
        </Button>
      )}
    </div>
  );
}
