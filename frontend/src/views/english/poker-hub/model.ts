import { drawStake, mainAmounts } from './stakes';
import { HANDS } from '../poker-dealer/model';
import { HANDS as russianHands } from '../russian-poker/model';
import { cardsForMultiplier, MULTIPLIER_ITEMS } from '../russian-poker/multiplier-model';
import { BONUS_ROWS } from '../russian-poker/otium';
import rules from '../dealer/practice/rules.js';
import { rateKey } from '../ultimate-poker/model';

export const games = {
  'poker-dealer':'Покер', 'russian-poker':'Русский', 'ultimate-poker':'Ультимейт', nova:'Нова',
};
export type Game = keyof typeof games;
export const columns = {
  'poker-dealer':['BET'], 'russian-poker':['BET','Bonus 5','Bonus 6'],
  'ultimate-poker':['Blind','Trips'], nova:['BET','Bonus'],
};
export type Row = { id:string; name:string; cards:string; rates:number[] };
export type Tables = Partial<Record<Game, Row[]>>;

export function defaults(game:Game):Row[] {
  if (game === 'russian-poker') return MULTIPLIER_ITEMS.map(item => {
    const bonus = BONUS_ROWS.find(b => b.hand === item.first);
    return {
      id:item.id, name:item.second ? item.label+' · '+item.detail : russianHands.find(h => h.id === item.id)!.ru,
      cards:item.example, rates:[item.coefficient, bonus?.full ?? 0, bonus?.reduced ?? 0],
    };
  });
  const blind:Record<string,number> = rules.blind;
  const trips:Record<string,number> = rules.trips;
  return HANDS.map(h => {
    const key = rateKey(h.id);
    const bet = russianHands.find(r => r.id === h.id)?.multiplier ?? 0;
    const bonus = BONUS_ROWS.find(b => b.hand === h.id)?.full ?? 0;
    const rates = game === 'ultimate-poker' ? [blind[key] ?? 0, trips[key] ?? 0]
      : game === 'nova' ? [bet, bonus] : [bet];
    return { id:h.id, name:h.ru, cards:h.example, rates };
  });
}

export function parseCards(raw:string) {
  return raw.trim().split(/\s+/).map(c => c.replace(/^10/,'T').slice(0,1).toUpperCase()+c.slice(-1).toLowerCase());
}

export function validate(rows:Row[], game:Game) {
  if (!rows.length) return 'Добавьте хотя бы одну комбинацию.';
  const names = new Set<string>(), examples = new Set<string>();
  for (const row of rows) {
    const name = row.name.trim().toLowerCase();
    if (!name || names.has(name)) return 'Введите разные названия комбинаций.';
    names.add(name);
    if (!/^(?:(?:[2-9TJQKA]|10)[shdc]\s+){4,6}(?:[2-9TJQKA]|10)[shdc]$/i.test(row.cards.trim()))
      return name+' — нужны 5–7 карт, например As Kd Qh Jc Ts.';
    const cards = parseCards(row.cards);
    const key = cards.sort().join(' ');
    if (new Set(cards).size !== cards.length || examples.has(key)) return name+' — повтор карты или набора.';
    examples.add(key);
    if (row.rates.length !== columns[game].length || row.rates.some(n => !Number.isFinite(n) || n<0 || n>10000 || Math.round(n*100)/100!==n))
      return name+' — коэффициент от 0 до 10 000, до двух знаков после запятой.';
  }
  return '';
}

// A saved, unmodified copy of the old default Ultimate table should follow
// the Otium table update. Preserve deliberately edited tables as-is.
export function upgradeUltimateRows(rows:Row[]):Row[] {
  const current = defaults('ultimate-poker');
  const legacyTrips:Record<string,number> = {quads:30, fullHouse:9, flush:7, straight:4};
  const legacy = current.map(row => ({
    ...row, rates:[row.rates[0], legacyTrips[row.id] ?? row.rates[1]],
  }));
  const matchesLegacy = rows.length === legacy.length && legacy.every(expected => {
    const row = rows.find(item => item.id === expected.id);
    return row?.name === expected.name && row.cards === expected.cards &&
      row.rates[0] === expected.rates[0] && row.rates[1] === expected.rates[1];
  });
  return matchesLegacy ? current : rows;
}

export function readTables(key:string):Tables {
  const tables:Tables = {};
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? '{}');
    for (const game of Object.keys(games) as Game[]) {
      const rows = data[game];
      if (Array.isArray(rows) && !validate(rows,game)) tables[game] = game === 'ultimate-poker' ? upgradeUltimateRows(rows) : rows;
    }
  } catch { /* Storage can be disabled. */ }
  return tables;
}

export function question(rows:Row[], previous?:Row) {
  const pool = rows.length > 1 ? rows.filter(r => r.id !== previous?.id) : rows;
  const row = pool[Math.floor(Math.random()*pool.length)];
  const template = MULTIPLIER_ITEMS.find(item => item.id === row.id && item.example === row.cards);
  const cards = template && !rows.some(r => r.id.startsWith('custom-'))
    ? cardsForMultiplier(template) : parseCards(row.cards);
  for (let i=cards.length-1;i>0;i--) {
    const j = Math.floor(Math.random()*(i+1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return { row, cards, stake:drawStake(mainAmounts,'rates') };
}
export const payout = (stake:number, rate:number) => Math.round(stake*rate*100)/100;
