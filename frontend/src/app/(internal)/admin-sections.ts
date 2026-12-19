import {
  BookOpen,
  CalendarCheck,
  ChartNoAxesCombined,
  Coins,
  Spade,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

export type Destination = { label: string; href: string; keywords?: string };
export type Section = { title: string; icon: LucideIcon; items: Destination[] };
const poker = '/english/poker-dealer';
const russian = '/english/russian-poker';
const ultimate = '/english/ultimate-poker';

export const sections: Section[] = [
  {
    title: 'Фишки',
    icon: Coins,
    items: [
      {
        label: 'Выплата фишками',
        href: poker + '?mode=pay',
        keywords: 'дилер bet выигрыш умножение',
      },
      {
        label: 'Подсчёт стопок',
        href: poker + '?mode=count',
        keywords: 'дилер сумма фишек',
      },
    ],
  },
  {
    title: 'Аналитика',
    icon: ChartNoAxesCombined,
    items: [
      {
        label: 'Пользователи',
        href: '/users',
        keywords: 'посещения удержание воронка',
      },
      {
        label: 'Посещения Poker Dealer',
        href: '/users?mode=dealer',
        keywords: 'статистика фишки доступ дилер покер',
      },
    ],
  },
  {
    title: 'План',
    icon: CalendarCheck,
    items: [
      { label: 'Сегодня', href: '/plan' },
      { label: 'Шаблон', href: '/plan/template' },
      { label: 'Отчёт', href: '/plan/stats', keywords: 'статистика' },
      { label: 'Настройки', href: '/plan/settings' },
    ],
  },
  {
    title: 'Дилер',
    icon: Spade,
    items: [
      {
        label: 'Дилерская практика',
        href: '/english/game',
        keywords: 'английский игра блэкджек',
      },
      {
        label: 'Устный счёт',
        href: '/english/mental-math',
        keywords: 'арифметика умножение числа',
      },
      { label: 'Покер · делёж банка', href: poker, keywords: 'холдем' },
      { label: 'Русский покер', href: russian, keywords: 'otium bet bonus' },
      { label: 'Ультимейт · вскрытие', href: ultimate, keywords: 'ultimate' },
      {
        label: 'Нова',
        href: poker + '?mode=nova',
        keywords: 'nova коэффициенты',
      },
      { label: 'Коэффициенты · покер', href: poker + '?mode=rates' },
      { label: 'Коэффициенты · русский', href: russian + '?mode=rates' },
      { label: 'Коэффициенты · ультимейт', href: ultimate + '?mode=rates' },
    ],
  },
  {
    title: 'Английский',
    icon: BookOpen,
    items: [
      { label: 'Сегодня', href: '/english' },
      { label: 'Разбор', href: '/english/insights' },
      { label: 'Уроки', href: '/english/lessons' },
      { label: 'Практика', href: '/english/practice' },
      { label: 'Речь', href: '/english/speak' },
      { label: 'Карточки', href: '/english/cards' },
      { label: 'Темы слов', href: '/english/words', keywords: 'словарь' },
      { label: 'Тест по словам', href: '/english/test' },
      { label: 'Ashen Hold', href: '/english/hold', keywords: 'игра' },
    ],
  },
  {
    title: 'Трейдинг',
    icon: Wallet,
    items: [
      { label: 'Кошельки', href: '/', keywords: 'hyperliquid' },
      { label: 'Сохранённые кошельки', href: '/saved', keywords: 'избранное' },
      {
        label: 'Стратегия',
        href: '/strategy',
        keywords: 'бектест обучение теория',
      },
      { label: 'Терминал', href: 'terminal', keywords: 'торговля' },
    ],
  },
];

export function currentSection(path: string, mode: string | null) {
  const href = mode ? path + '?mode=' + mode : path;
  const section =
    sections.find((s) => s.items.some((i) => i.href === href)) ??
    sections.find((s) => s.items.some((i) => i.href === path)) ??
    sections[5];
  const item =
    section.items.find((i) => i.href === href) ??
    section.items.find((i) => i.href === path) ??
    section.items[0];
  return { section, item };
}

const normalize = (text: string) => text.toLowerCase().replaceAll('ё', 'е');
export function findItems(section: Section, search: string) {
  const words = normalize(search.trim()).split(/\s+/);
  return section.items.filter((i) => {
    const text = normalize(
      [section.title, i.label, i.keywords ?? ''].join(' '),
    );
    return words.every((word) => text.includes(word));
  });
}
