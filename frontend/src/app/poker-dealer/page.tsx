import type { Metadata } from 'next';
import { PublicPokerDealer } from '@/views/english/poker-dealer/PublicPokerDealer';

export const metadata: Metadata = {
  title: 'Poker Dealer Practice · Texas Hold’em',
  description: 'Free Texas Hold’em showdown practice in English, Russian and Georgian.',
};

export default function Page() {
  return <PublicPokerDealer/>;
}
