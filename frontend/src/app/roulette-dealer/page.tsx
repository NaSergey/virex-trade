import type { Metadata } from 'next';
import { RouletteTrainer } from '@/views/english/roulette/RouletteTrainer';

export const metadata:Metadata={
  title:'Roulette Dealer Practice · European Roulette',
  description:'Practice European roulette table positions and dealer payout calculations using training chips only.',
};

export default async function Page({searchParams}:{searchParams:Promise<{mode?:string|string[]}>}) {
  const {mode}=await searchParams;
  return <RouletteTrainer publicPage mode={mode==='rates'?'rates':mode==='positions'?'positions':'table'}/>;
}
