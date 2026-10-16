import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { AuthModule } from 'src/modules/auth/auth.module';
import { BduiModule } from 'src/modules/bdui/bdui.module';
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
		BduiModule
	],
	controllers: [AppController],
	providers: [AppService]
})
export class AppModule {}
