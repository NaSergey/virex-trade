import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { proxy } from './proxy';

const request=(host:string,path:string)=>new NextRequest('https://'+host+path,{headers:{host}});
describe('roulette dealer routes',()=>{
  it('allows guests through both public training tabs',()=>{
    for(const path of ['/roulette-dealer','/roulette-dealer?mode=rates','/roulette-dealer?mode=positions']){
      expect(proxy(request('trade-play.com',path)).headers.get('x-middleware-next')).toBe('1');
    }
  });
  it('redirects journal links to the public main domain, preserving mode',()=>{
    expect(proxy(request('journal.trade-play.com','/roulette-dealer?mode=rates')).headers.get('location')).toBe('https://trade-play.com/roulette-dealer?mode=rates');
  });
  it('keeps admin routes protected',()=>{
    expect(proxy(request('admin.trade-play.com','/english/roulette')).headers.get('location')).toContain('/login?next=');
    expect(proxy(request('admin.trade-play.com','/english/roulette?mode=rates')).headers.get('location')).toContain('%3Fmode%3Drates');
  });
});
