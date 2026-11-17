import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { TankerController } from './tanker.controller';

@Module({
	imports: [ConfigModule],
	controllers: [TankerController]
})
export class TankerModule {}
