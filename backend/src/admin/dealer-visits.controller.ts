import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Delete,
  Param,
  ParseUUIDPipe,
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
  @Header('Cache-Control', 'private, no-store')
  async save(@Body() v: Snapshot) {
    if (v.holdemOk > v.holdem || v.russianOk > v.russian)
      throw new BadRequestException();
    // Cumulative snapshots may arrive twice or out of order.
    return this.db.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${v.visitor}::uuid::text))`;
      const saved = await tx.$executeRaw`
 INSERT INTO "DealerVisit" AS d (id,visitor,seconds,holdem,"holdemOk",russian,"russianOk")
 SELECT ${v.id}::uuid,${v.visitor}::uuid,${v.seconds},${v.holdem},${v.holdemOk},${v.russian},${v.russianOk}
 WHERE NOT EXISTS (SELECT 1 FROM "DealerDiscardedVisit" WHERE id=${v.id}::uuid)
 ON CONFLICT (id) DO UPDATE SET
 seen=now(), seconds=greatest(d.seconds,excluded.seconds),
 holdem=greatest(d.holdem,excluded.holdem),
 "holdemOk"=greatest(d."holdemOk",excluded."holdemOk"),
 russian=greatest(d.russian,excluded.russian),
 "russianOk"=greatest(d."russianOk",excluded."russianOk")
 WHERE d.visitor=excluded.visitor`;

      const access = await tx.dealerChipAccess.findUnique({ where: { visitor: v.visitor } });
      return { chips: !!access, reset: !saved };
    });
  }

  @Post('admin/analytics/dealer-visits/:visitor/chips')
  @UseGuards(JwtAuthGuard, AdminGuard)
  async chips(@Param('visitor', ParseUUIDPipe) visitor: string) {
    return this.db.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${visitor}::uuid::text))`;
      if (!(await tx.dealerVisit.findFirst({ where: { visitor }, select: { id: true } })))
        throw new BadRequestException();
      await tx.dealerChipAccess.upsert({ where: { visitor }, create: { visitor }, update: {} });
      return { chips: true };
    });
  }

  @Delete('admin/analytics/dealer-visits/:visitor')
  @UseGuards(JwtAuthGuard, AdminGuard)
  async clear(@Param('visitor', ParseUUIDPipe) visitor: string) {
    return this.db.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${visitor}::uuid::text))`;
      await tx.dealerDiscardedVisit.deleteMany({ where: { expires: { lt: new Date() } } });
      await tx.$executeRaw`
        INSERT INTO "DealerDiscardedVisit" (id, expires)
        SELECT id, now() + interval '2 days' FROM "DealerVisit"
        WHERE visitor=${visitor}::uuid AND seen > now() - interval '2 days'
        ON CONFLICT DO NOTHING`;

      return tx.dealerVisit.deleteMany({ where: { visitor } });
    });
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
    const grants = await this.db.dealerChipAccess.findMany({
      where: { visitor: { in: [...new Set(rows.map(r => r.visitor))] } },
    });
    return { rows: rows.slice(0, 10000), limited: rows.length > 10000, chips: grants.map(g => g.visitor) };
  }
}
