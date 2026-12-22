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
const roulette = '/english/roulette';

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
      { label: 'Рулетка · стол', href: roulette, keywords: 'roulette зеро ставки дилер' },
      { label: 'Коэффициенты · рулетка', href: roulette + '?mode=rates', keywords: 'roulette зеро ставки' },
      { label: 'Рулетка · найди число', href: roulette + '?mode=positions', keywords: 'roulette запоминание позиции числа закрытый стол' },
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

export const overview: Record<string, string> = {
  Фишки: 'Выплата и подсчёт стопок',
  Дилер: 'Покер, рулетка, устный счёт и коэффициенты',
  План: 'Сегодня, шаблон и отчёт',
  Английский: 'Уроки, речь, карточки и тесты',
  Аналитика: 'Пользователи и посещения дилера',
  Трейдинг: 'Кошельки, стратегия и терминал',
};

const captions: Record<string, string> = {
  '/english/insights': 'Разбор',
  '/plan': 'План',
  '/plan/template': 'Шаблон',
  '/plan/settings': 'Настройки',
  '/english': 'English',
  '/english/mental-math': 'Счёт',
  '/english/game': 'Дилер',
  '/english/poker-dealer': 'Покер',
  '/english/russian-poker': 'Русский',
  '/english/ultimate-poker': 'Ультимейт',
  '/english/roulette': 'Рулетка',
  '/english/roulette?mode=rates': 'Кф. рул.',
  '/english/roulette?mode=positions': 'Найди число',
  '/english/poker-dealer?mode=pay': 'Выплата',
  '/english/poker-dealer?mode=count': 'Стопки',
  '/users': 'Люди',
  '/users?mode=dealer': 'Визиты',
  '/english/poker-dealer?mode=rates': 'Кф. покер',
  '/english/russian-poker?mode=rates': 'Кф. рус.',
  '/english/ultimate-poker?mode=rates': 'Кф. ульт.',
  '/saved': 'Избранное',
  '/english/test': 'Тест',
  '/english/words': 'Словарь',
};
export function quickLinks(pinned: Destination[]) {
  const defaults = [
    '/plan',
    '/english',
    '/english/russian-poker',
    '/english/poker-dealer?mode=pay',
  ];
  const order = Array.from(
    new Set([...pinned.map((d) => d.href), ...defaults]),
  );
  return order
    .flatMap((href) =>
      sections.flatMap((group) =>
        group.items
          .filter((d) => d.href === href)
          .map((item) => ({
            item,
            icon: group.icon,
            caption: captions[href] ?? item.label,
          })),
      ),
    )
    .slice(0, 4);
}
