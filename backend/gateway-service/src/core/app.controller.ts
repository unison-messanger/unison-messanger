import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation } from '@nestjs/swagger';

import { AppService } from './app.service';
import { HealtResponse } from './dto';

@Controller()
export class AppController {
	constructor(private readonly appService: AppService) {}

	@ApiOperation({
		summary: 'Welcome endpoint',
		description: 'Returns welcome message'
	})
	@Get()
	public getHello() {
		return this.appService.getHello();
	}

	@ApiOperation({
		summary: 'Health check',
		description: 'Checks if the gateway is running straight'
	})
	@ApiOkResponse({
		type: HealtResponse
	})
	@Get('health')
	public getHealth() {
		return this.appService.health();
	}
}
