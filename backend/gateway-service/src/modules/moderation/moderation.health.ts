import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

type Health = {
	service: string;
	status: 'ok' | 'unavailable';
	durationMs?: number;
};

@Injectable()
export class ModerationHealthService {
	public constructor(private readonly config: ConfigService) {}

	public async check() {
		const services = await Promise.all([
			this.probe(
				'chat',
				this.config.get('CHAT_HTTP_URL', 'http://127.0.0.1:8080'),
				'/health/ready'
			),
			this.probe(
				'media',
				this.config.get('MEDIA_HTTP_URL', 'http://127.0.0.1:8081'),
				'/health'
			),
			this.probe(
				'tanker',
				this.config.get('TANKER_HTTP_URL', 'http://127.0.0.1:8084'),
				'/health'
			),
			this.probe(
				'layout',
				this.config.get('LAYOUT_HTTP_URL', 'http://127.0.0.1:8083'),
				'/health/ready'
			)
		]);

		return {
			checkedAt: new Date().toISOString(),
			uptimeSeconds: Math.floor(process.uptime()),
			services: [
				{ service: 'gateway', status: 'ok' },
				{ service: 'auth', status: 'ok' },
				...services
			]
		};
	}

	private async probe(
		service: string,
		origin: string,
		route: string
	): Promise<Health> {
		const startedAt = performance.now();
		try {
			const response = await fetch(new URL(route, origin), {
				redirect: 'error',
				signal: AbortSignal.timeout(2000)
			});
			await response.body?.cancel();
			return {
				service,
				status: response.ok ? 'ok' : 'unavailable',
				durationMs: Math.round(performance.now() - startedAt)
			};
		} catch {
			return { service, status: 'unavailable' };
		}
	}
}
