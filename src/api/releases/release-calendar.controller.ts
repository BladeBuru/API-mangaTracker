import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '@/api/user/auth/guard/auth.guard';
import { UserDecorator } from '@/shared/Decorator/user.decorator';
import User from '@/api/user/user.entity';
import {
  ReleaseCalendarDto,
  ReleaseCalendarQueryDto,
} from './dto/release-calendar.dto';
import { ReleaseCalendarService } from './release-calendar.service';

@ApiTags('Library')
@ApiBearerAuth()
@Controller('library/release-calendar')
@UseGuards(JwtAuthGuard)
export class ReleaseCalendarController {
  constructor(private readonly service: ReleaseCalendarService) {}

  @ApiOperation({
    summary:
      'Prochaines sorties ESTIMÉES des séries de ma bibliothèque (rythme détecté, niveau de confiance)',
  })
  @ApiResponse({ status: 200, type: ReleaseCalendarDto })
  @ApiResponse({ status: 400, description: '`days` invalide (1-60)' })
  @ApiResponse({ status: 401, description: 'Non authentifié' })
  @Get()
  getCalendar(
    @Query() query: ReleaseCalendarQueryDto,
    @UserDecorator() user: User,
  ): Promise<ReleaseCalendarDto> {
    return this.service.getCalendar(user.id, query.days);
  }
}
