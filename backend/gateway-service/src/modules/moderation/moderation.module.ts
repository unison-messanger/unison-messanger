import { Module } from '@nestjs/common';
import { AccountAccessModule } from 'src/shared/account-access/account-access.module';

import { UsersModule } from '../users/users.module';

import { AdminGuard } from './moderation.access';
import {
	ModerationController,
	ReportsController
} from './moderation.controller';
import { ModerationHealthService } from './moderation.health';

@Module({
	imports: [AccountAccessModule, UsersModule],
	controllers: [ModerationController, ReportsController],
	providers: [AdminGuard, ModerationHealthService]
})
export class ModerationModule {}
