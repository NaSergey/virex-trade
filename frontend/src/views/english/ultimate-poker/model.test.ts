import { expect, it } from 'vitest';
import { solution } from './model';

it.each([
  ['Ts Js Qs Ks As','2c 3d','4d 5d',[10,10,30,255]],
  ['2s 2d 7c 8h 9h','2c Ac','Ts Js',[0,0,0,20]],
  ['2s 4d 7c 8h Qh','Ac Ad','Ts Js',[10,10,60,0]],
  ['2s 4s 7s 8h Qh','As Ks','Qc Qd',[20,25,60,40]],
  ['2s 2h 7s 8h Qh','Qs Qd','8s 8d',[20,40,60,50]],
])('settles %s with %s against %s', (board, player, dealer, expected) => {
  const { lines } = solution({
    board: board.split(' '), player: player.split(' '), dealer: dealer.split(' '),
    ante:10, play:30, side:5,
  });
  expect(lines.map(l => l.total)).toEqual(expected);
});

it('preserves the half unit on a 3:2 blind with an odd stake',()=>{
  const {lines}=solution({
    board:['2s','4s','7s','8h','Qh'],player:['As','Ks'],dealer:['Js','Td'],
    ante:135,play:405,side:35,
  });
  expect(lines.find(line=>line.name==='Blind')?.total).toBe(337.5);
});
