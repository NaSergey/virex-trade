import DealerRules from './rules';

const paytables = [
  ['Bet · Русский покер', DealerRules.russian],
  ['Blind · Ultimate Texas Hold’em', DealerRules.blind],
  ['Trips · Otium', DealerRules.trips],
] as const;

export function PracticeRules() {
  return (
    <details>
      <summary>Правила выплат</summary>
      <p>Общая выплата состоит из выигрыша и возврата ставки. При Push возвращается ставка.</p>
      <p><strong>Русский покер.</strong> Bet равен двум Ante. При победе Ante платит 1:1, Bet — по таблице. Без квалификации дилера Ante платит 1:1, Bet возвращается. Используется исходная пятикарточная рука и одна оплачиваемая комбинация.</p>
      <p><strong>Ultimate Texas Hold’em.</strong> Для Ante дилеру нужна пара. При победе Play платит 1:1, а Blind платит от стрита и возвращается с более слабой рукой. Trips считается отдельно по таблице Otium.</p>
      <p><strong>Блэкджек.</strong> Обычная победа платит 1:1. Натуральный блэкджек платит 3:2 или 6:5 по условию. При равном результате ставка возвращается.</p>
      {paytables.map(([title, rates]) => (
        <p key={title}>
          <strong>{title}</strong><br />
          {Object.entries(rates).map(([hand, rate]) =>
            DealerRules.names[hand as keyof typeof DealerRules.names] + ' ' + (rate === 1.5 ? '3:2' : rate + ':1'),
          ).join(' · ')}
        </p>
      ))}
      <p>Распознавание речи выполняет браузер. Проверяется распознанный ответ. Акцент не оценивается.</p>
      <ul>
        <li><a href="https://www.pagat.com/banking/russian_poker.html">Pagat · Russian Poker</a></li>
        <li><a href="https://www.gaming.nv.gov/siteassets/content/divisions/enforcement/rules-of-play/Ultimate_Texas_Hold_em.pdf">Nevada Gaming · Ultimate Texas Hold’em</a></li>
        <li><a href="https://massgaming.com/wp-content/uploads/RULES-Blackjack-4-9-26.pdf">Massachusetts Gaming Commission · Blackjack</a></li>
      </ul>
    </details>
  );
}
