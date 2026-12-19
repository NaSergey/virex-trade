import type { Denom } from '../../../widgets/card-table/lib/chips';

export const values = [1000,500,100,50,25,10,5,1] as const satisfies readonly Denom[];
export type Stack = Partial<Record<Denom,number>>;

export function summary(stack:Stack) {
  let count=0, dollars=0;
  for (const value of values) {
    const n=stack[value] ?? 0;
    count+=n;
    dollars+=value*n;
  }
  return {count,dollars};
}

export function splitAmount(amount:number):Stack {
  const stack:Stack={};
  for (const value of values) {
    stack[value]=Math.floor(amount/value);
    amount%=value;
  }
  return stack;
}

export function adjust(stack:Stack,value:Denom,delta:1|-1):Stack {
  if (delta===1 && summary(stack).dollars+value>9999999) return stack;
  return {...stack,[value]:Math.max(0,(stack[value]??0)+delta)};
}
