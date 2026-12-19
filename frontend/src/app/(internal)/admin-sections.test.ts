import { expect, it } from 'vitest';
import { sections, currentSection, findItems } from './admin-sections';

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
