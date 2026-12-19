import { expect, it } from 'vitest';
import { defaults, games, parseCards, payout, question, validate, type Game } from './model';
import { solution } from '../ultimate-poker/model';

it.each(Object.keys(games) as Game[])('validates and isolates %s',game=>{
  const rows = defaults(game);
  expect(validate(rows,game)).toBe('');
  rows[0].rates[0] = 5000;
  expect(defaults(game)[0].rates[0]).not.toBe(5000);
  expect(validate([...rows, rows[0]],game)).toBeTruthy();
  expect(validate([],game)).toBeTruthy();
});

it('uses only enabled combinations including custom hands',()=>{
  const row = {id:'test',name:'Test',cards:'10S js Qs Ks As',rates:[1.25,0]};
  expect(validate([row],'nova')).toBe('');
  expect(parseCards(row.cards)[0]).toBe('Ts');
  expect(question([row]).row).toBe(row);
  expect(payout(15,1.25)).toBe(18.75);
  expect(validate([{...row,cards:'Ts Ts Qs Ks As'}],'nova')).toBeTruthy();
});

it('applies custom blind and trips even for low hands and handles removed hands',()=>{
  const round = {board:['2s','4d','7c','8h','Qh'],player:['Ac','Ad'],dealer:['Ts','Js'],ante:10,play:30,side:5};
  expect(solution(round,[{id:'pair',rates:[1.25,2.5]}]).lines.map(l=>l.total)).toEqual([10,22.5,60,17.5]);
  expect(solution(round,[]).lines.map(l=>l.total)).toEqual([10,10,60,0]);
});
