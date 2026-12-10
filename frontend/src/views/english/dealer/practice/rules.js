const DealerRules = (() => {
  const names = {
    royal: 'Роял-флеш', straightFlush: 'Стрит-флеш', quads: 'Каре',
    full: 'Фулл-хаус', flush: 'Флеш', straight: 'Стрит', trips: 'Тройка',
    twoPair: 'Две пары', pair: 'Пара', aceKing: 'Туз-король', high: 'Старшая карта'
  };
  const russian = { royal: 100, straightFlush: 50, quads: 20, full: 7, flush: 5,
    straight: 4, trips: 3, twoPair: 2, pair: 1, aceKing: 1 };
  const blind = { royal: 500, straightFlush: 50, quads: 10, full: 3, flush: 1.5, straight: 1 };
  const trips = { royal: 50, straightFlush: 40, quads: 30, full: 9, flush: 7, straight: 4, trips: 3 };
  const blackjack = { '3:2': 1.5, '6:5': 1.2 };
  const even = 1;
  const push = 0;
  const loss = -1;

  function settle(mode, { ante, bet, play, side, hand, result, qualifies = true, odds }) {
    const line = (name, stake, rate) => {
      const profit = rate > 0 ? Math.round(stake * rate) : 0;
      const returned = rate >= 0 ? stake : 0;
      return { name, stake, rate, profit, returned, total: profit + returned };
    };
    const main = { win: even, tie: push, lose: loss }[result];
    if (mode === 'russian') return [
      line('Ante', ante, qualifies ? main : even),
      line('Bet', bet, qualifies ? (result === 'win' ? russian[hand] : main) : push)
    ];
    if (mode === 'texas') {
      const lines = [
        line('Ante', ante, qualifies ? main : push),
        line('Blind', ante, result === 'win' ? (blind[hand] ?? push) : main),
        line('Play', play, main)
      ];
      if (side) lines.push(line('Trips', side, trips[hand] ?? loss));
      return lines;
    }
    return [line('Main bet', bet, result === 'blackjack' ? blackjack[odds] : main)];
  }

  const units = ['zero','one','two','three','four','five','six','seven','eight','nine',
    'ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
  const tens = ['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
  function words(n) {
    if (n >= 1000) return words(Math.floor(n / 1000)) + ' thousand' + (n % 1000 ? ' ' + words(n % 1000) : '');
    if (n >= 100) return words(Math.floor(n / 100)) + ' hundred' + (n % 100 ? ' ' + words(n % 100) : '');
    if (n >= 20) return tens[Math.floor(n / 10)] + (n % 10 ? '-' + units[n % 10] : '');
    return units[n];
  }
  function money(cents) {
    const dollars = Math.floor(cents / 100);
    const change = cents % 100;
    const dollarsText = words(dollars) + (dollars === 1 ? ' dollar' : ' dollars');
    const centsText = words(change) + (change === 1 ? ' cent' : ' cents');
    return change ? (dollars ? dollarsText + ' and ' + centsText : centsText) : dollarsText;
  }
  function integerWords(value) {
    if (/^\d+$/.test(value)) return Number(value);
    value = value.trim().replace(/\b\d{1,3}(?:,\d{3})+\b/g, match => match.replaceAll(',', ''));
    if (/^\d+$/.test(value)) return Number(value);
    if (value === 'a' || value === 'oh') return value === 'a' ? 1 : 0;
    // Speech engines often mix written digits and words in the same number.
    value = value.replace(/\b\d{1,6}\b/g, digit => words(Number(digit)))
      .replace(/\ba(?=\s+(?:hundred|thousand)\b)/g, 'one');
    const tokens = value.replace(/\band\b/g, ' ').trim().split(/[\s-]+/);
    let total = 0;
    let group = 0;
    for (const token of tokens) {
      if (units.includes(token)) group += units.indexOf(token);
      else if (token && tens.includes(token)) group += tens.indexOf(token) * 10;
      else if (token === 'hundred' && group) group *= 100;
      else if (token === 'thousand' && group && !total) { total = group * 1000; group = 0; }
      else return NaN;
    }
    const n = total + group;
    const normalized = tokens.join(' ');
    if (n < 1000000 && words(n).replace(/-/g, ' ') === normalized) return n;
    return NaN;
  }
  function parse(raw) {
    let value = raw.toLowerCase().trim().replace(/[.!?]$/, '')
      .replace(/^(?:push[.!]?\s+)?(?:the result is|the total is|total bet|total return|winnings|payout|bet|pay|return|amount)\s*:?\s+/,'')
      .replace(/^(?:no payout|nothing)$/,'zero');
    if (/^\$?\s*\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?\s*(?:dollars?)?$/.test(value)) {
      value = value.replace(/,/g, '');
    }
    if (/^\$?\s*\d+(?:[.,]\d{1,2})?\s*(?:dollars?)?$/.test(value)) {
      return Math.round(Number(value.replace(/[^\d.,]/g,'').replace(',','.')) * 100);
    }
    value = value.replace(/^\$/, '').trim();
    const currency = value.match(/^(?:(.+?) dollars?(?:\s+and)?(?:\s+|$))?(?:(.+?) cents?)?$/);
    if (currency && (currency[1] || currency[2])) {
      const dollars = currency[1] ? integerWords(currency[1]) : 0;
      const cents = currency[2] ? integerWords(currency[2]) : 0;
      return currency[1] && cents >= 100 ? NaN : dollars * 100 + cents;
    }
    const decimal = value.split(/\s+point\s+/);
    if (decimal.length === 2) {
      const fraction = decimal[1].split(/\s+/).map(integerWords);
      if (fraction.length <= 2 && fraction.every(n => n >= 0 && n <= 9)) {
        return integerWords(decimal[0]) * 100 + fraction[0] * 10 + (fraction[1] ?? 0);
      }
      return NaN;
    }
    return integerWords(value) * 100;
  }
  return { settle, parse, money, words, integerWords, names, russian, blind, trips, blackjack };
})();
export default DealerRules;
