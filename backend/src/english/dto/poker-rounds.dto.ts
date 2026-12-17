import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray } from 'class-validator';

export const POKER_BATCH_LIMIT = 25;

export class PokerRoundsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(POKER_BATCH_LIMIT)
  // The global ValidationPipe uses implicit conversion. Without an explicit
  // element type, class-transformer interprets each plain record as Array.
  // Preserve JSON objects; the domain validators check every nested field.
  @Type(() => Object)
  rounds!: unknown[];
}
