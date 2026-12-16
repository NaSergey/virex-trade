import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { proxy } from './proxy';

function request(host: string, path: string) {
  return new NextRequest('https://' + host + path, { headers: { host } });
}

describe('public poker dealer route', () => {
  it('allows guests on the main domain', () => {
    expect(proxy(request('trade-play.com', '/poker-dealer')).headers.get('x-middleware-next')).toBe('1');
  });
  it('redirects from the journal to the public main domain', () => {
    expect(proxy(request('journal.trade-play.com', '/poker-dealer')).headers.get('location')).toBe('https://trade-play.com/poker-dealer');
  });
  it('does not bypass the admin auth guard', () => {
    expect(proxy(request('admin.trade-play.com', '/english/poker-dealer')).headers.get('location')).toContain('/login?next=');
  });
});
