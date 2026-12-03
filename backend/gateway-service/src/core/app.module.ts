import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from 'src/modules/auth/auth.module';
import { LayoutModule } from 'src/modules/layout/layout.module';
import { ModerationModule } from 'src/modules/moderation/moderation.module';
import { TankerModule } from 'src/modules/tanker/tanker.module';
import { UsersModule } from 'src/modules/users/users.module';
import { AuthJwtModule } from 'src/shared/auth';

import { AppController } from './app.controller';
import { AppService } from './app.service';

@Module({
	imports: [
		ConfigModule.forRoot({
			isGlobal: true
		}),
		AuthJwtModule,
		AuthModule,
		UsersModule,
		LayoutModule,
		TankerModule,
		ModerationModule
	],
	controllers: [AppController],
	providers: [AppService]
})
export class AppModule {}
