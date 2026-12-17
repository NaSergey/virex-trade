import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AdminGuard } from '../admin/guards/admin.guard';
import { EnglishService } from './english.service';
import { CardStateDto } from './dto/card-state.dto';
import { WordDto } from './dto/word.dto';
import { LessonDto } from './dto/lesson.dto';
import { AnswerDto } from './dto/answer.dto';
import { PhraseDto } from './dto/phrase.dto';
import { ThemeDto, ThemeWordDto } from './dto/theme.dto';
import { RunDto } from './dto/run.dto';
import { HoldDto } from './dto/hold.dto';
import { PokerRoundsDto } from './dto/poker-rounds.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

/** id из адреса: слово владельца или раздел курса. */
function idParam(value: string): string {
  if (!value || value.length > 120) throw new BadRequestException('Bad id');
  return value;
}

/**
 * Учебник английского — раздел владельца на поддомене админки. Под тем же
 * двойным guard'ом, что кошельки и аналитика; префикс `/api/admin` держит эти
 * запросы вне учёта посещений.
 */
@UseGuards(JwtAuthGuard, AdminGuard)
@Controller('api/admin/english')
export class EnglishController {
  constructor(private readonly english: EnglishService) {}

  /** GET /api/admin/english/state — карточки, свои слова, уроки и ответы разом. */
  @Get('state')
  state() {
    return this.english.state();
  }

  /** PUT /api/admin/english/cards — состояние карточки после ответа (id — в теле). */
  @Put('cards')
  saveCard(@Body() dto: CardStateDto) {
    return this.english.saveCard(dto);
  }

  /** POST /api/admin/english/words — добавить своё слово. */
  @Post('words')
  addWord(@Body() dto: WordDto) {
    return this.english.addWord(dto);
  }

  /** DELETE /api/admin/english/words/<id> — удалить своё слово с его карточкой. */
  @Delete('words/:id')
  deleteWord(@Param('id') id: string) {
    return this.english.deleteWord(idParam(id));
  }

  /** PUT /api/admin/english/lessons/<id> — отметить раздел пройденным или снять. */
  @Put('lessons/:lessonId')
  setLesson(@Param('lessonId') lessonId: string, @Body() dto: LessonDto) {
    return this.english.setLesson(idParam(lessonId), dto.done);
  }

  /** POST /api/admin/english/answers — ответ на упражнение. */
  @Post('answers')
  answer(@Body() dto: AnswerDto) {
    return this.english.answer(dto);
  }

  /** POST /api/admin/english/phrases — фраза диктанта или произношения сделана. */
  @Post('phrases')
  phrase(@Body() dto: PhraseDto) {
    return this.english.phrase(dto.day);
  }

  /** POST /api/admin/english/quiz — ответ в тесте по теме слов (тело — `{ day }`). */
  @Post('quiz')
  quiz(@Body() dto: PhraseDto) {
    return this.english.quiz(dto.day);
  }

  /** POST /api/admin/english/game — ответ в игре без карточки и упражнения (тело — `{ day }`). */
  @Post('game')
  game(@Body() dto: PhraseDto) {
    return this.english.game(dto.day);
  }

  /** GET /api/admin/english/hold — сохранённая игра «Ashen Hold» или null. */
  @Get('hold')
  hold() {
    return this.english.hold();
  }

  /** PUT /api/admin/english/hold — сохранить игру; старее сохранённой не затирает. */
  @Put('hold')
  saveHold(@Body() dto: HoldDto) {
    return this.english.saveHold(dto);
  }

  /** DELETE /api/admin/english/hold — сбросить игру. */
  @Delete('hold')
  deleteHold() {
    return this.english.deleteHold();
  }

  /** GET /api/admin/english/runs — законченные забеги игры, свежие сверху. */
  @Get('runs')
  runs() {
    return this.english.runs();
  }

  /** POST /api/admin/english/runs — законченный забег (id с клиента, повтор не задваивает). */
  @Post('runs')
  saveRun(@Body() dto: RunDto) {
    return this.english.saveRun(dto);
  }

  /** GET /api/admin/english/poker-rounds — личная история тренировок. */
  @Get('poker-rounds')
  pokerRounds(@CurrentUser('userId') userId: string) {
    return this.english.pokerRounds(userId);
  }

  /** POST /api/admin/english/poker-rounds — пакет новых/офлайн раздач. */
  @Post('poker-rounds')
  savePokerRounds(@CurrentUser('userId') userId: string, @Body() dto: PokerRoundsDto) {
    return this.english.savePokerRounds(userId, dto.rounds);
  }

  @Get('russian-poker-rounds')
  @Header('Cache-Control', 'private, no-store')
  russianPokerRounds(@CurrentUser('userId') userId: string) {
    return this.english.russianPokerRounds(userId);
  }

  @Get('russian-poker-rounds/state')
  @Header('Cache-Control', 'private, no-store')
  russianPokerState(@CurrentUser('userId') userId: string) {
    return this.english.russianPokerState(userId);
  }

  @Delete('russian-poker-rounds')
  resetRussianPokerRounds(@CurrentUser('userId') userId: string) {
    return this.english.resetRussianPokerRounds(userId);
  }

  @Post('russian-poker-rounds')
  saveRussianPokerRounds(@CurrentUser('userId') userId: string, @Body() dto: PokerRoundsDto) {
    return this.english.saveRussianPokerRounds(userId, dto.rounds);
  }

  /** POST /api/admin/english/themes — своя тема, можно сразу со словами (`cards`). */
  @Post('themes')
  addTheme(@Body() dto: ThemeDto) {
    return this.english.addTheme(dto.title, dto.cards);
  }

  /** DELETE /api/admin/english/themes/<id> — удалить тему (слова остаются). */
  @Delete('themes/:id')
  deleteTheme(@Param('id') id: string) {
    return this.english.deleteTheme(idParam(id));
  }

  /** PUT /api/admin/english/themes/<id>/words — слово в тему или из неё (id карточки — в теле). */
  @Put('themes/:id/words')
  setThemeWord(@Param('id') id: string, @Body() dto: ThemeWordDto) {
    return this.english.setThemeWord(idParam(id), dto.cardId, dto.on);
  }
}
