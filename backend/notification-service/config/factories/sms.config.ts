import { ConfigService } from '@nestjs/config';

import { SmsOptions } from '../../src/infrastructure/sms/interfaces';

export function getSmsConfig(configService: ConfigService): SmsOptions {
	return {
		apiKey: configService.get('notisend.apiKey') ?? '',
		baseUrl: configService.get('notisend.baseUrl') ?? ''
	};
}
