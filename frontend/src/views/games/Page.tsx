'use client';

import Link from 'next/link';
import { Wrap } from '@/shared/ui/Wrap';
import { GAMES, GameCard } from '@/widgets/game-cards';
import { CoinsInfo } from './components/CoinsInfo';
import { GamesPromo } from './components/GamesPromo';

/**
 * Игры — витрина раздела, а не игра. Сама по себе ничего не считает: это вход
 * в игры, а у каждой игры своя страница со своими правилами и своим списком
 * турниров. Общее у них одно — внутренняя валюта, на которую играют; её баланс
 * стоит в шапке продукта, а не здесь: тратят монеты внутри игр, а видеть
 * остаток надо с любой страницы.
 *
 * Страница идёт сверху вниз: рекламный баннер → во что можно играть
 * (карточки) → на что играют (монеты: откуда берутся и чего с ними нельзя).
 * Порядок держит человека, пришедшего из журнала сделок: он не искал игру,
 * ему её показывают — и говорят, что деньги счёта здесь ни при чём.
 *
 * Цветная заливка (`.games-bg`) — отдельный слой под всей страницей, а не фон
 * блоков: в разделе меняется обстановка, а не оформление одного блока. Сам
 * слой — общий у трёх тёмных маршрутов раздела игр, рендерится в `(app)`
 * layout (`GamesVeil`), а не здесь: наливается при заходе и гаснет при
 * выходе одним и тем же переходом, который не прервёт размонтирование этой
 * страницы.
 */
export function GamesPage() {
  return (
    <Wrap page className="games-page">
      {/* Баннер и карточки — ровно окно под шапкой (.gfirst). */}
      <div className="gfirst">
        <GamesPromo />
        <div className="gcards">
          {GAMES.map((game) => (
            <GameCard key={game.id} game={game} />
          ))}
        </div>
      </div>
      <p className="border-y border-line py-4">
        <Link className="underline underline-offset-4" href="/games/dealer-trainer">
          Дилерская практика
        </Link>
      </p>
      <CoinsInfo />
    </Wrap>
  );
}
