import type { Metadata } from 'next';
import { PublicPokerDealer } from '@/views/english/poker-dealer/PublicPokerDealer';

export const metadata: Metadata = {
  title: 'Poker Dealer Practice · Texas Hold’em & Russian Poker',
  description: 'Free Texas Hold’em showdown and Russian poker BET/BONUS multiplier practice. Training chips only.',
};

export default function Page() {
  return <PublicPokerDealer/>;
}
