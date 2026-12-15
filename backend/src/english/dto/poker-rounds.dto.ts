import { ArrayMaxSize, ArrayMinSize, IsArray } from 'class-validator';

export const POKER_BATCH_LIMIT = 25;

export class PokerRoundsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(POKER_BATCH_LIMIT)
  rounds!: unknown[];
}
