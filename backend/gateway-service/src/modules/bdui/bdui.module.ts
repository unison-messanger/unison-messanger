import { Module } from '@nestjs/common';

import { BduiController } from './bdui.controller';
import { BduiRepository } from './bdui.repository';
import { BduiService } from './bdui.service';

@Module({
	controllers: [BduiController],
	providers: [BduiService, BduiRepository]
})
export class BduiModule {}
