export const values = [1000,500,100,25,5,1,0.5] as const;
type Value = typeof values[number];
export type Stack = Partial<Record<Value,number>>;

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
  if (!Number.isFinite(amount) || Math.round(amount*2)!==amount*2) return {};
  const stack:Stack={};
  let remainder=Math.round(amount*2);
  for (const value of values) {
    const units=Math.round(value*2);
    stack[value]=Math.floor(remainder/units);
    remainder%=units;
  }
  return remainder ? {} : stack;
}

export function adjust(stack:Stack,value:Value,delta:1|-1):Stack {
  if (delta===1 && summary(stack).dollars+value>9999999) return stack;
  return {...stack,[value]:Math.max(0,(stack[value]??0)+delta)};
}
