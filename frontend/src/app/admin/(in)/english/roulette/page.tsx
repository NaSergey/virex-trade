import { RouletteTrainer } from '@/views/english/roulette/RouletteTrainer';

export default async function Page({searchParams}:{searchParams:Promise<{mode?:string|string[]}>}) {
  const {mode}=await searchParams;
  return <RouletteTrainer mode={mode==='rates'?'rates':mode==='positions'?'positions':'table'}/>;
}
