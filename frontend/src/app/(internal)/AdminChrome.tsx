'use client';

import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  ArrowLeft,
  ChevronRight,
  ChevronDown,
  LayoutGrid,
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
import {
  currentSection,
  findItems,
  sections,
  quickLinks,
  overview,
  type Section,
} from './admin-sections';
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

function shortcutLabel(entry: (typeof destinations)[number]) {
  if (entry.label !== 'Сегодня') return entry.label;
  return entry.href === '/plan' ? 'План' : 'Английский';
}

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
  function pin(target: typeof item) {
    setStored(
      (pinned.includes(target)
        ? pinned.filter((d) => d !== target)
        : [target, ...pinned]
      )
        .map((d) => d.href)
        .join('|'),
    );
  }
  const [chosen, choose] = useState<Section | null>(null);
  const favorites: Section = {
    title: 'Закреплённые',
    icon: Bookmark,
    items: pinned,
  };
  const selected = chosen?.title === favorites.title ? favorites : chosen;
  const [search, setSearch] = useState('');
  const [account, setAccount] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const matches = (search.trim() ? sections : selected ? [selected] : [])
    .map((group) => ({
      group,
      items: findItems(group, search),
    }))
    .filter((row) => row.items.length);
  function selectPage(group: Section | null) {
    choose(group);
    setSearch('');
    if (list.current) list.current.scrollTop = 0;
  }
  function open(profile: boolean, group: Section | null = null) {
    choose(group);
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
            className={s.icon + ' ' + s.mobileMenu}
            onClick={() => open(false)}
            aria-label="Все разделы"
            aria-haspopup="dialog"
          >
            <Menu size={22} />
          </Button>
          <Button
            variant="none"
            className={s.trigger}
            onClick={() => open(false, section)}
            aria-haspopup="dialog"
            aria-label={'Меню. ' + section.title + ' · ' + item.label}
          >
            <span className={s.location}>
              <small className="lbl">{section.title}</small>
              <strong>{item.label}</strong>
            </span>
          </Button>
          <DesktopNavigation
            section={section}
            item={item}
            terminalHref={terminalHref}
            leave={leave}
          />
          <span className={s.desktopCurrent} title={item.label}>{item.label}</span>
          <Button
            variant="none"
            className={s.icon + ' ' + s.desktopSearch}
            onClick={() => open(false)}
            title="Поиск по меню"
            aria-label="Поиск по меню"
            aria-haspopup="dialog"
          >
            <Search size={19} />
          </Button>
          <div id="adm-m-slot" className={s.tools} />
          <Button
            variant="none"
            className={s.icon}
            onClick={() => pin(item)}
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
                {shortcutLabel(d)}
              </Link>
            ))}
          </nav>
        )}
      </header>
      <nav className={'tabbar ' + s.quick} aria-label="Быстрый доступ">
        {quickLinks(pinned).map(({ item: target, icon: Icon, caption }) => (
          <Link
            key={target.href}
            href={target.href}
            aria-label={target.label === 'Сегодня' ? caption : target.label}
            prefetch={false}
            onClick={leave}
            aria-current={target === item ? 'page' : undefined}
          >
            <Icon size={19} />
            <span>{caption}</span>
          </Link>
        ))}
        <Button
          variant="none"
          onClick={() => open(false)}
          aria-haspopup="dialog"
        >
          <LayoutGrid size={19} />
          Все
        </Button>
      </nav>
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
                  onKeyDown={(event) => {
                    if (
                      event.key === 'Enter' &&
                      matches.length === 1 &&
                      matches[0].items.length === 1 &&
                      search.trim() &&
                      !event.nativeEvent.isComposing
                    ) {
                      event.preventDefault();
                      list.current?.querySelector('a')?.click();
                    }
                  }}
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
              {!search.trim() &&
                (selected ? (
                  <Button
                    variant="none"
                    className={s.back}
                    onClick={() => selectPage(null)}
                  >
                    <ArrowLeft size={17} />
                    Все разделы
                  </Button>
                ) : (
                  <nav aria-label="Все разделы">
                    {[...(pinned.length ? [favorites] : []), ...sections].map(
                      (group) => (
                        <Button
                          variant="none"
                          key={group.title}
                          className={s.section}
                          onClick={() => selectPage(group)}
                        >
                          <group.icon size={19} />
                          <span>
                            {group.title}
                            <span className="muted">
                              {overview[group.title] ??
                                pinned.map(shortcutLabel).join(' · ')}
                            </span>
                          </span>
                          <ChevronRight size={16} />
                        </Button>
                      ),
                    )}
                  </nav>
                ))}
              {search.trim() && !matches.length && (
                <p role="status">Ничего не найдено</p>
              )}
              {!search.trim() && selected === favorites && !pinned.length && (
                <p>Нет закреплённых страниц</p>
              )}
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
                      <div className={s.entry} key={entry.href}>
                        <Link
                          href={entry.href}
                          prefetch={false}
                          onClick={leave}
                          aria-current={entry === item ? 'page' : undefined}
                        >
                          {group === favorites
                            ? shortcutLabel(entry)
                            : entry.label}
                        </Link>
                        <Button
                          variant="none"
                          className={s.save}
                          aria-label={
                            (pinned.includes(entry)
                              ? 'Открепить '
                              : 'Закрепить ') +
                            shortcutLabel(entry)
                          }
                          aria-pressed={pinned.includes(entry)}
                          onClick={() => pin(entry)}
                        >
                          <Bookmark
                            size={17}
                            fill={
                              pinned.includes(entry) ? 'currentColor' : 'none'
                            }
                          />
                        </Button>
                      </div>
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

/** На ПК разделы доступны сразу; раскрытие не перекрывает рабочий экран. */
function DesktopNavigation({
  section,
  item,
  terminalHref,
  leave,
}: {
  section: Section;
  item: (typeof destinations)[number];
  terminalHref: string;
  leave: (event: React.MouseEvent<HTMLAnchorElement>) => void;
}) {
  const nav = useRef<HTMLElement>(null);
  const [expanded, setExpanded] = useState<Section | null>(null);

  useEffect(() => {
    if (!expanded) return;
    const outside = (event: PointerEvent) => {
      if (!nav.current?.contains(event.target as Node)) setExpanded(null);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [expanded]);

  function follow(event: React.MouseEvent<HTMLAnchorElement>) {
    leave(event);
    if (!event.defaultPrevented) setExpanded(null);
  }

  return (
    <nav
      ref={nav}
      className={s.desktopNav}
      aria-label="Разделы админки"
      onPointerLeave={(event) => {
        if (event.pointerType === 'mouse') setExpanded(null);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setExpanded(null);
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !expanded) return;
        event.preventDefault();
        event.stopPropagation();
        nav.current?.querySelector<HTMLButtonElement>('[aria-expanded="true"]')?.focus();
        setExpanded(null);
      }}
    >
      {sections.map((group) => (
        <div
          key={group.title}
          className={s.desktopGroup}
          onPointerEnter={(event) => {
            if (event.pointerType === 'mouse') setExpanded(group);
          }}
        >
          <Button
            variant="none"
            className={s.desktopTab}
            data-active={group === section}
            aria-expanded={group === expanded}
            aria-controls={'admin-desktop-' + sections.indexOf(group)}
            onClick={() => setExpanded(group)}
          >
            <group.icon size={16} />
            {group.title}
            <ChevronDown size={13} className={s.desktopChevron} />
          </Button>
          <div
            id={'admin-desktop-' + sections.indexOf(group)}
            className={s.desktopDropdown}
            hidden={group !== expanded}
          >
            {group.items.map((entry) =>
              entry.href === 'terminal' ? (
                <a key={entry.href} href={terminalHref} onClick={follow}>
                  {entry.label}
                  <ArrowUpRight size={15} />
                </a>
              ) : (
                <Link
                  key={entry.href}
                  href={entry.href}
                  prefetch={false}
                  onClick={follow}
                  aria-current={entry === item ? 'page' : undefined}
                >
                  {entry.label}
                </Link>
              ),
            )}
          </div>
        </div>
      ))}
    </nav>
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
