import {
	BadGatewayException,
	BadRequestException,
	Controller,
	GatewayTimeoutException,
	Get,
	Header,
	HttpException,
	NotFoundException,
	Param,
	Query,
	ServiceUnavailableException
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
	ApiOkResponse,
	ApiOperation,
	ApiQuery,
	ApiTags
} from '@nestjs/swagger';

const pathSegment = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/i;

@ApiTags('tanker')
@Controller('tanker')
export class TankerController {
	public constructor(private readonly config: ConfigService) {}

	@ApiOperation({ summary: 'List available translation locales' })
	@ApiOkResponse({
		schema: {
			type: 'object',
			properties: {
				defaultLocale: { type: 'string' },
				locales: {
					type: 'array',
					items: {
						type: 'object',
						properties: {
							locale: { type: 'string' },
							label: { type: 'string' }
						}
					}
				}
			}
		}
	})
	@Get('locales')
	@Header('Cache-Control', 'no-store')
	public getLocales() {
		return this.get('/tanker/locales');
	}

	@ApiOperation({ summary: 'Get a translation catalog or a single key' })
	@ApiQuery({ name: 'key', type: String, required: false })
	@ApiOkResponse({
		description: 'A map of translations or a single { key, value } pair',
		schema: { type: 'object', additionalProperties: { type: 'string' } }
	})
	@Get('translations/:namespace/:locale')
	@Header('Cache-Control', 'no-store')
	public getTranslations(
		@Param('namespace') namespace: string,
		@Param('locale') locale: string,
		@Query('key') key: unknown
	) {
		if (!pathSegment.test(namespace) || !pathSegment.test(locale)) {
			throw new NotFoundException('Unknown namespace or locale');
		}
		if (key !== undefined && (typeof key !== 'string' || key === '')) {
			throw new BadRequestException(
				'Expected one nonempty translation key'
			);
		}
		const query =
			key === undefined ? '' : `?${new URLSearchParams({ key })}`;
		return this.get(`/tanker/translations/${namespace}/${locale}${query}`);
	}

	private async get(path: string): Promise<unknown> {
		const baseUrl = this.config.get<string>(
			'TANKER_HTTP_URL',
			'http://127.0.0.1:8084'
		);
		const signal = AbortSignal.timeout(3000);
		let response: Response;
		try {
			response = await fetch(`${baseUrl.replace(/\/+$/, '')}${path}`, {
				signal,
				redirect: 'error'
			});
		} catch {
			if (signal.aborted) {
				throw new GatewayTimeoutException(
					'Tanker service request timed out'
				);
			}
			throw new ServiceUnavailableException(
				'Tanker service is unavailable'
			);
		}

		const body: unknown = await response.json().catch(() => undefined);
		if (signal.aborted) {
			throw new GatewayTimeoutException(
				'Tanker service request timed out'
			);
		}
		if (
			response.ok &&
			body &&
			typeof body === 'object' &&
			!Array.isArray(body)
		) {
			return body;
		}
		if ([400, 404, 503, 504].includes(response.status)) {
			const message =
				body &&
				typeof body === 'object' &&
				'message' in body &&
				typeof body.message === 'string'
					? body.message
					: response.statusText;
			throw new HttpException(message, response.status);
		}
		throw new BadGatewayException('Invalid tanker service response');
	}
}
