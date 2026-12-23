import { expect, it } from 'vitest';
import { deal, solution, STAKE_RANGES, type Difficulty } from './model';

it.each(Object.keys(STAKE_RANGES) as Difficulty[])('deals stakes inside the %s difficulty range',difficulty=>{
  const [minAnte,maxAnte]=STAKE_RANGES[difficulty].ante;
  const [minTrips,maxTrips]=STAKE_RANGES[difficulty].trips;
  const low=deal(difficulty,()=>0);
  const high=deal(difficulty,()=>0.999999);

  expect(low.ante).toBe(minAnte);
  expect(low.play).toBe(minAnte);
  expect(low.side).toBe(0);
  expect(high.ante).toBe(maxAnte);
  expect(high.play).toBe(maxAnte*4);
  expect(high.side).toBeGreaterThanOrEqual(minTrips);
  expect(high.side).toBeLessThanOrEqual(maxTrips);
});

it.each([
  ['Ts Js Qs Ks As','2c 3d','4d 5d',[10,10,30,255]],
  ['2s 2d 7c 8h 9h','2c Ac','Ts Js',[0,0,0,20]],
  ['2s 4d 7c 8h Qh','Ac Ad','Ts Js',[10,10,60,0]],
  ['2s 4s 7s 8h Qh','As Ks','Qc Qd',[20,25,60,35]],
  ['2s 2h 7s 8h Qh','Qs Qd','8s 8d',[20,40,60,40]],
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

it.each([
  ['2s 2d 7c 8h 9h','2c 2h','Ts Js',20,10],
  ['2s 2d 7c 8h 9h','2c 7d','Ts Js',7,3],
  ['2s 4s 7s 8h Qh','As Ks','Qc Qd',6,1.5],
  ['2s 3d 4c 8h Qh','5c 6d','Ts Js',5,1],
])('uses Otium Trips and Blind for %s', (board, player, dealer, trips, blind) => {
  const { lines } = solution({ board:board.split(' '), player:player.split(' '), dealer:dealer.split(' '), ante:15, play:30, side:10 });
  expect(lines.find(l=>l.name==='Trips')?.profit).toBe(10*trips);
  expect(lines.find(l=>l.name==='Blind')?.profit).toBe(15*blind);
});
