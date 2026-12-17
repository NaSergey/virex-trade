import type { Metadata } from 'next';
import { PublicPokerDealer } from '@/views/english/poker-dealer/PublicPokerDealer';

export const metadata: Metadata = {
  title: 'Poker Dealer Practice · Texas Hold’em & Russian Poker',
  description: 'Free dealer training for Texas Hold’em and three-player Russian poker. Training chips only.',
};

export default function Page() {
  return <PublicPokerDealer/>;
}
