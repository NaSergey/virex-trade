/** Standard single-zero European roulette. Coordinates are in units of the rotated felt. */
export const NUMBERS = Array.from({length: 37}, (_, n) => n);
export const RED = new Set([1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]);
export const WHEEL = [0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26];
export const colorOf = (n: number) => n === 0 ? 'green' : RED.has(n) ? 'red' : 'black';
export const TYPES = {
  straight: {name:'Straight Up · Прямо', rate:35},
  split: {name:'Split · Сплит', rate:17},
  street: {name:'Street · Стрит', rate:11},
  trio: {name:'Trio · Тройка с зеро', rate:11},
  corner: {name:'Corner · Каре', rate:8},
  firstFour: {name:'First Four · Первые четыре', rate:8},
  sixLine: {name:'Six Line · Линия', rate:5},
  dozen: {name:'Dozen · Дюжина', rate:2},
  column: {name:'Column · Колонка', rate:2},
  evenMoney: {name:'Even Money · Равные шансы', rate:1},
} as const;
export type BetType = keyof typeof TYPES;
export type Bet = {id:string; type:BetType; numbers:number[]; label:string; x:number; y:number};
export type Stack = {betId:string; denomination:number; count:number};
export type Round = {number:number; stacks:Stack[]; sector?:string};
export const DENOMINATIONS = [5,10,25,50,100];
export const coordinates = (n:number) => n===0 ? {x:3.5,y:.5} : {x:2.5+(n-1)%3,y:1.5+Math.floor((n-1)/3)};
const seq = (start:number, count:number, step=1) => Array.from({length:count}, (_,i)=>start+i*step);
const bets:Bet[]=[];
function add(type:BetType,numbers:number[],x:number,y:number,label=numbers.join(' / ')) {
  const sorted=[...numbers].sort((a,b)=>a-b);
  bets.push({id:type+':'+sorted.join('-'),type,numbers:sorted,label,x,y});
}
for (const n of NUMBERS) {const {x,y}=coordinates(n);add('straight',[n],x,y);}
for(let r=0;r<12;r++) {
  const a=1+r*3, y=1.5+r;
  add('street',seq(a,3),2,y);
  for(let c=0;c<2;c++) add('split',[a+c,a+c+1],3+c,y);
  if(r<11) {
    for(let c=0;c<3;c++) add('split',[a+c,a+c+3],2.5+c,y+.5);
    for(let c=0;c<2;c++) add('corner',[a+c,a+c+1,a+c+3,a+c+4],3+c,y+.5);
    add('sixLine',seq(a,6),2,y+.5);
  }
}
for(let i=1;i<=3;i++) add('split',[0,i],1.5+i,1);
add('trio',[0,1,2],3,1);
add('trio',[0,2,3],4,1);
add('firstFour',[0,1,2,3],2,1);
for(let d=0;d<3;d++) add('dozen',seq(1+d*12,12),1.5,3+d*4,`${d+1}-я дюжина`);
for(let c=0;c<3;c++) add('column',seq(c+1,12,3),2.5+c,13.5,`${c+1}-я колонка`);
const outside = [
  {label:'1–18',numbers:seq(1,18)},
  {label:'EVEN',numbers:seq(2,18,2)},
  {label:'RED',numbers:NUMBERS.filter(n=>RED.has(n))},
  {label:'BLACK',numbers:NUMBERS.filter(n=>n!==0&&!RED.has(n))},
  {label:'ODD',numbers:seq(1,18,2)},
  {label:'19–36',numbers:seq(19,18)},
];
outside.forEach((b,i)=>add('evenMoney',b.numbers,.5,2+i*2,b.label));
export const BETS:readonly Bet[]=bets;
const byId = new Map(BETS.map(b=>[b.id,b]));
export function getBet(id:string):Bet {
  const bet=byId.get(id);
  if(!bet) throw new Error('Unknown roulette bet: '+id);
  return bet;
}
export const stakeOf=(s:Stack)=>s.denomination*s.count;
export const wins=(b:Bet,n:number)=>b.numbers.includes(n);
export function settlement(round:Round, laPartage=false) {
  const items=round.stacks.map(stack=>{
    const bet=getBet(stack.betId), stake=stakeOf(stack), won=wins(bet,round.number);
    const half=laPartage&&round.number===0&&bet.type==='evenMoney';
    const profit=won?stake*TYPES[bet.type].rate:0;
    const returned=won?stake:half?stake/2:0;
    return {stack,bet,stake,won,half,profit,returned,total:profit+returned, lost:stake-returned};
  });
  return {items,profit:items.reduce((sum,x)=>sum+x.profit,0),returned:items.reduce((sum,x)=>sum+x.returned,0),
    total:items.reduce((sum,x)=>sum+x.total,0),lost:items.reduce((sum,x)=>sum+x.lost,0)};
}
function pick<T>(list:readonly T[],random:()=>number):T {return list[Math.floor(random()*list.length)];}
function shuffle<T>(list:readonly T[],random:()=>number):T[] {
  const result=[...list];
  for(let i=result.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[result[i],result[j]]=[result[j],result[i]];}
  return result;
}
/** One complete pass through the table, with no repeat between passes. */
export function createPositionDeck(previous?:number, random=Math.random):number[] {
  const deck=shuffle(NUMBERS,random);
  if(deck[0]===previous) [deck[0],deck[1]]=[deck[1],deck[0]];
  return deck;
}
type Placement = {numbers:number[];count:number};
export const SECTORS:Record<string,Placement[]> = {
  'Voisins du Zéro': [
    {numbers:[0,2,3],count:2},{numbers:[4,7],count:1},{numbers:[12,15],count:1},
    {numbers:[18,21],count:1},{numbers:[19,22],count:1},{numbers:[25,26,28,29],count:2},{numbers:[32,35],count:1},
  ],
  'Tiers du Cylindre': [[5,8],[10,11],[13,16],[23,24],[27,30],[33,36]].map(numbers=>({numbers,count:1})),
  'Orphelins': [[1],[6,9],[14,17],[17,20],[31,34]].map(numbers=>({numbers,count:1})),
  'Jeu Zéro': [[0,3],[12,15],[26],[32,35]].map(numbers=>({numbers,count:1})),
};
export function sectorStacks(name:string,denomination:number):Stack[] {
  return (SECTORS[name]??[]).map(({numbers,count})=>{
    const bet=BETS.find(b=>b.type!=='evenMoney'&&b.numbers.join(',')===numbers.join(','));
    if(!bet) throw new Error('Invalid sector placement: '+numbers.join(','));
    return {betId:bet.id,denomination,count};
  });
}
export function neighbors(n:number,eachSide:number,denomination:number):Stack[] {
  const index=WHEEL.indexOf(n);
  if(index===-1||!Number.isInteger(eachSide)||eachSide<0||eachSide>18) return [];
  return seq(-eachSide,eachSide*2+1).map(offset=>({betId:'straight:'+WHEEL[(index+offset+37)%37],denomination,count:1}));
}
export function createRound(difficulty:'normal'|'hard'|'sector',random=Math.random):Round {
  if(difficulty==='sector') {
    const sector=pick([...Object.keys(SECTORS),'Neighbors','Finale'],random);
    const number=pick(NUMBERS,random), denomination=pick(DENOMINATIONS,random);
    if(sector==='Neighbors') {
      const center=pick(NUMBERS,random);
      return {number,stacks:neighbors(center,2,denomination),sector:'Neighbors · '+center+' ± 2'};
    }
    if(sector==='Finale') {
      const digit=Math.floor(random()*10);
      return {number,stacks:NUMBERS.filter(n=>n%10===digit).map(n=>({betId:'straight:'+n,denomination,count:1})),sector:'Finale · '+digit};
    }
    return {number,stacks:sectorStacks(sector,denomination),sector};
  }
  // Practice zero more frequently to teach the special positions.
  const number=random()<.12 ? 0 : pick(NUMBERS,random);
  const winning=BETS.filter(b=>wins(b,number)), losing=BETS.filter(b=>!wins(b,number));
  const size=difficulty==='hard'?9:5;
  const chosen=[...shuffle(winning,random).slice(0,difficulty==='hard'?4:2),...shuffle(losing,random).slice(0,size-(difficulty==='hard'?4:2))];
  return {number,stacks:shuffle(chosen,random).map(b=>({betId:b.id,denomination:pick(DENOMINATIONS,random),count:1+Math.floor(random()*(difficulty==='hard'?12:5))}))};
}
export function createDrill(previous?:BetType, hard=false, random=Math.random):Stack {
  const types=(Object.keys(TYPES) as BetType[]).filter(type=>type!==previous);
  const type=pick(types,random), bet=pick(BETS.filter(b=>b.type===type),random);
  return {betId:bet.id,denomination:pick(DENOMINATIONS,random),count:1+Math.floor(random()*(hard?20:5))};
}
export const sameSelection=(a:readonly string[],b:readonly string[])=>a.length===b.length&&a.every(x=>b.includes(x));
