import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { IsInt, IsUUID, Max, Min } from 'class-validator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { AdminGuard } from './guards/admin.guard';

class Snapshot {
  @IsUUID('4') id!: string;
  @IsUUID('4') visitor!: string;
  @IsInt() @Min(0) @Max(86400) seconds!: number;
  @IsInt() @Min(0) @Max(10000) holdem!: number;
  @IsInt() @Min(0) @Max(10000) holdemOk!: number;
  @IsInt() @Min(0) @Max(10000) russian!: number;
  @IsInt() @Min(0) @Max(10000) russianOk!: number;
}

@Controller('api')
export class DealerVisitsController {
  constructor(private readonly db: PrismaService) {}

  @Post('dealer-visits')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 120, ttl: 60000 } })
  @HttpCode(204)
  async save(@Body() v: Snapshot) {
    if (v.holdemOk > v.holdem || v.russianOk > v.russian)
      throw new BadRequestException();
    // Cumulative snapshots may arrive twice or out of order.
    await this.db.$executeRaw`
 INSERT INTO "DealerVisit" AS d (id,visitor,seconds,holdem,"holdemOk",russian,"russianOk")
 VALUES (${v.id}::uuid,${v.visitor}::uuid,${v.seconds},${v.holdem},${v.holdemOk},${v.russian},${v.russianOk})
 ON CONFLICT (id) DO UPDATE SET
 seen=now(), seconds=greatest(d.seconds,excluded.seconds),
 holdem=greatest(d.holdem,excluded.holdem),
 "holdemOk"=greatest(d."holdemOk",excluded."holdemOk"),
 russian=greatest(d.russian,excluded.russian),
 "russianOk"=greatest(d."russianOk",excluded."russianOk")
 WHERE d.visitor=excluded.visitor`;
  }

  @Get('admin/analytics/dealer-visits')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Header('Cache-Control', 'private, no-store')
  async report(@Query('days') days: string) {
    if (!['1', '7', '30', '90'].includes(days)) throw new BadRequestException();
    const rows = await this.db.dealerVisit.findMany({
      where: {
        started: { gte: new Date(Date.now() - Number(days) * 86400000) },
      },
      orderBy: { started: 'desc' },
      take: 10001,
      select: {
        visitor: true,
        started: true,
        seen: true,
        seconds: true,
        holdem: true,
        holdemOk: true,
        russian: true,
        russianOk: true,
      },
    });
    return { rows: rows.slice(0, 10000), limited: rows.length > 10000 };
  }
}
