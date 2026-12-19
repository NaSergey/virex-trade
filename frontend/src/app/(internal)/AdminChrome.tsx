'use client';

import { Suspense, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Check, ChevronRight, CircleUserRound, Menu, Search, Volume2, VolumeX, X } from 'lucide-react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { AuthGuard, useAuth } from '@/features/auth';
import { Button } from '@/shared/ui/Button';
import { EmptyState } from '@/shared/ui/EmptyState';
import { LocaleSwitch } from '@/shared/ui/LocaleSwitch';
import { Wrap } from '@/shared/ui/Wrap';
import { adminPath } from '@/shared/lib/utils/admin-host';
import { setSoundOn, soundOn } from '@/views/english/game/sound';
import { currentSection, findItems, sections } from './admin-sections';
import s from './admin-chrome.module.css';

const toLogin = (path:string) => '/login?next='+encodeURIComponent(adminPath(path));

export function AdminChrome({children,terminalHref}:{children:ReactNode;terminalHref:string}) {
  const t=useTranslations('adminShell');
  const {user,loading}=useAuth();
  return <>
    <Suspense fallback={<div className={s.bar}/>}>
      <Navigation terminalHref={terminalHref}/>
    </Suspense>
    <AuthGuard loginUrl={toLogin}>
      {!loading && user && !user.isAdmin
        ? <Wrap page><EmptyState title={t('deniedTitle')}>{t('deniedBody')}</EmptyState></Wrap>
        : children}
    </AuthGuard>
  </>;
}

function Navigation({terminalHref}:{terminalHref:string}) {
  const path=adminPath(usePathname());
  const mode=useSearchParams().get('mode');
  const {section,item}=currentSection(path,mode);
  const [selected,setSelected]=useState(section);
  const [search,setSearch]=useState('');
  const [account,setAccount]=useState(false);
  const dialog=useRef<HTMLDialogElement>(null);
  const list=useRef<HTMLDivElement>(null);
  const matches=(search.trim()?sections:[selected]).map(group=>({
    group,items:findItems(group,search),
  })).filter(row=>row.items.length);
  function open(profile:boolean) {
    setSearch('');
    setSelected(section);
    setAccount(profile);
    dialog.current?.showModal();
    if(list.current)list.current.scrollTop=0;
  }
  function close(){dialog.current?.close();}
  function leave(e:React.MouseEvent<HTMLAnchorElement>) {
    if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    if(document.querySelector('[data-dealer-unsaved]')&&!confirm('Закрыть настройки без сохранения?')){
      e.preventDefault();
      return;
    }
    close();
  }
  return <>
    <header className={s.bar} data-admin-header="">
      <div className={s.row}>
        <button className={s.trigger} onClick={()=>open(false)} aria-haspopup="dialog" aria-label={'Все разделы. '+section.title+' · '+item.label}>
          <Menu size={22}/><span className={s.location}>
            <small>{section.title}</small><strong>{item.label}</strong>
          </span>
        </button>
        <div id="adm-m-slot" className={s.tools}/>
        <button className={s.icon} onClick={()=>open(true)} aria-label="Аккаунт и настройки" aria-haspopup="dialog"><CircleUserRound size={22}/></button>
      </div>
    </header>
    <dialog ref={dialog} className={s.dialog} aria-label={account?'Аккаунт':'Все разделы'}
      onClick={e=>{if(e.target===e.currentTarget)close();}}
      onKeyDown={e=>{if(e.key==='Escape')e.stopPropagation();}}>
      <div className={s.panel}>
        <div className={s.title}>
          <strong>{account?'Аккаунт':'Все разделы'}</strong>
          <button className={s.icon} onClick={close} aria-label="Закрыть"><X size={20}/></button>
        </div>
        {account?<Account close={close}/>:<>
          <label className={s.search}>
            <Search size={17}/>
            <input type="search" placeholder="Найти раздел или упражнение" aria-label="Поиск по меню" value={search}
              onChange={e=>{setSearch(e.target.value);if(list.current)list.current.scrollTop=0;}}/>
          </label>
          <div className={s.columns}>
            {!search.trim()&&<nav className={s.groups} aria-label="Разделы">
              {sections.map(group=><button key={group.title} aria-pressed={group===selected}
                onClick={()=>{setSelected(group);if(list.current)list.current.scrollTop=0;}}>
                <group.icon size={17}/>{group.title}
              </button>)}
            </nav>}
            <div className={s.items} ref={list}>
              {!matches.length&&<p role="status">Ничего не найдено</p>}
              {matches.map(({group,items})=><nav key={group.title} aria-label={group.title}>
                {search.trim()&&<small>{group.title}</small>}
                {items.map(entry=>entry.href==='terminal'
                  ? <a key={entry.href} href={terminalHref} onClick={leave}>{entry.label}<ArrowUpRight size={16}/></a>
                  : <Link key={entry.href} href={entry.href} prefetch={false} onClick={leave}
                      aria-current={entry===item?'page':undefined}>
                      {entry.label}{entry===item?<Check size={16}/>:<ChevronRight size={15}/>}
                    </Link>)}
              </nav>)}
            </div>
          </div>
        </>}
      </div>
    </dialog>
  </>;
}

function Account({close}:{close:()=>void}) {
  const t=useTranslations('adminShell');
  const {user,logout}=useAuth();
  const [sound,setSound]=useState(soundOn);
  return <div className={s.account}>
    <strong>{user?.email}</strong>
    <div>Язык <LocaleSwitch className="seg-tight"/></div>
    <button aria-pressed={sound} onClick={()=>{setSoundOn(!sound);setSound(!sound);}}>
      {sound?<Volume2 size={19}/>:<VolumeX size={19}/>} Звук в играх · {sound?'вкл':'выкл'}
    </button>
    {user&&<Button variant="bare" tight onClick={()=>{close();void logout();}}>{t('logout')}</Button>}
  </div>;
}
