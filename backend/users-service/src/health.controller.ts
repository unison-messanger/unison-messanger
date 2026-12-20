import {
	Controller,
	Get,
	Header,
	ServiceUnavailableException
} from '@nestjs/common';

import { PrismaService } from './infrastructure/prisma/prisma.service';

@Controller('health')
export class HealthController {
	public constructor(private readonly prisma: PrismaService) {}

	@Get('ready')
	@Header('Cache-Control', 'no-store')
	public async ready() {
		try {
			await this.prisma.$queryRaw`SELECT 1`;
			return { status: 'ready' };
		} catch {
			throw new ServiceUnavailableException({ status: 'not_ready' });
		}
	}
}
