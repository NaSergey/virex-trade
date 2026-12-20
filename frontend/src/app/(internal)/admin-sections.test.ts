import { expect, it } from 'vitest';
import {
  sections,
  currentSection,
  findItems,
  quickLinks,
} from './admin-sections';

it('has a unique destination and a matching heading for every menu item', () => {
  const entries = sections.flatMap((section) => section.items);
  expect(new Set(entries.map((item) => item.href)).size).toBe(entries.length);
  for (const item of entries) {
    const [path, query] = item.href.split('?');
    expect(
      currentSection(path, new URLSearchParams(query).get('mode')).item,
    ).toBe(item);
  }
});
it('finds exercises and reports across groups without requiring ё', () => {
  const search = (s: string) =>
    sections.flatMap((group) => findItems(group, s)).map((item) => item.href);
  expect(search('подсчет')).toEqual(['/english/poker-dealer?mode=count']);
  expect(search('фишки выплата')).toEqual(['/english/poker-dealer?mode=pay']);
  expect(search('доступ')).toEqual(['/users?mode=dealer']);
  expect(currentSection('/english/test', null).section.title).toBe(
    'Английский',
  );
});

it('shows up to four distinct shortcuts, placing saved choices first', () => {
  const items = sections.flatMap((section) => section.items);
  const choice = items.find((d) => d.href === '/users')!;
  const links = quickLinks([choice, choice]);
  expect(links[0].item).toBe(choice);
  expect(new Set(links.map((link) => link.item.href)).size).toBe(4);
  expect(quickLinks(items).map((link) => link.item)).toEqual(items.slice(0, 4));
});
