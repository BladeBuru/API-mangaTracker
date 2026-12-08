import {
  Controller,
  Get,
  Inject,
  Query,
  Req,
  UseGuards,
  UseInterceptors,
  ClassSerializerInterceptor,
} from '@nestjs/common';
import { Request } from 'express';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '@/api/user/auth/guard/auth.guard';
import { StatsService } from './stats.service';
import {
  ReadingHistoryPageDto,
  ReadingHistoryQueryDto,
  UserStatsDto,
} from './stats.dto';
import { ReadingHistoryService } from './reading-history.service';
import User from '@/api/user/user.entity';

@ApiTags('User Stats')
@ApiBearerAuth()
@Controller('user/stats')
export class StatsController {
  @Inject(StatsService)
  private readonly service: StatsService;

  @Inject(ReadingHistoryService)
  private readonly historyService: ReadingHistoryService;

  @ApiOperation({ summary: "Statistiques agrégées de l'utilisateur courant" })
  @ApiResponse({
    status: 200,
    description: 'Statistiques calculées',
    type: UserStatsDto,
  })
  @ApiResponse({ status: 401, description: 'Non authentifié' })
  @ApiResponse({ status: 404, description: 'Utilisateur introuvable' })
  @Get()
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(ClassSerializerInterceptor)
  public getMyStats(@Req() req: Request): Promise<UserStatsDto> {
    const user: User = <User>req.user;
    return this.service.getUserStats(user.id);
  }

  @ApiOperation({
    summary:
      'Historique complet de lecture (chapitres terminés), paginé par curseur',
  })
  @ApiResponse({ status: 200, type: ReadingHistoryPageDto })
  @ApiResponse({ status: 400, description: '`limit` ou `cursor` invalide' })
  @ApiResponse({ status: 401, description: 'Non authentifié' })
  @Get('history')
  @UseGuards(JwtAuthGuard)
  public getMyHistory(
    @Req() req: Request,
    @Query() query: ReadingHistoryQueryDto,
  ): Promise<ReadingHistoryPageDto> {
    const user: User = <User>req.user;
    return this.historyService.getPage(user.id, query);
  }
}
