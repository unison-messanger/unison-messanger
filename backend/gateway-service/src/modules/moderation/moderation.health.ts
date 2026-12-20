import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { performance } from 'node:perf_hooks';

type Health = {
	service: string;
	status: 'ok' | 'unavailable';
	durationMs?: number;
};

@Injectable()
export class ModerationHealthService implements OnModuleDestroy {
	private readonly samples = [performance.eventLoopUtilization()];
	private readonly sampler = setInterval(() => {
		this.samples.push(performance.eventLoopUtilization());
		if (this.samples.length > 5) this.samples.shift();
	}, 1000).unref();

	public constructor(private readonly config: ConfigService) {}

	public onModuleDestroy() {
		clearInterval(this.sampler);
	}

	public async check() {
		const services = await Promise.all([
			this.probe(
				'users',
				this.config.get('USERS_HTTP_URL', 'http://127.0.0.1:8082'),
				'/health/ready',
				'ready'
			),
			this.probe(
				'chat',
				this.config.get('CHAT_HTTP_URL', 'http://127.0.0.1:8080'),
				'/health/ready',
				'ok'
			),
			this.probe(
				'media',
				this.config.get('MEDIA_HTTP_URL', 'http://127.0.0.1:8081'),
				'/health',
				'ok'
			),
			this.probe(
				'tanker',
				this.config.get('TANKER_HTTP_URL', 'http://127.0.0.1:8084'),
				'/health',
				'ok'
			),
			this.probe(
				'layout',
				this.config.get('LAYOUT_HTTP_URL', 'http://127.0.0.1:8083'),
				'/health/ready',
				'ready'
			),
			this.probe(
				'notification',
				this.config.get(
					'NOTIFICATION_HTTP_URL',
					'http://127.0.0.1:8085'
				),
				'/health/ready',
				'ready'
			)
		]);

		const recent = performance.eventLoopUtilization(this.samples[0]);
		return {
			checkedAt: new Date().toISOString(),
			uptimeSeconds: Math.floor(process.uptime()),
			gateway: {
				rssBytes: process.memoryUsage.rss(),
				eventLoopUtilization: recent.utilization,
				eventLoopWindowMs: Math.round(recent.active + recent.idle)
			},
			// This request already reached the gateway and passed Auth's
			// live CheckAccess RPC in JwtStrategy. No second RPC is needed.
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
		route: string,
		expected: 'ok' | 'ready'
	): Promise<Health> {
		const startedAt = performance.now();
		try {
			const response = await fetch(new URL(route, origin), {
				redirect: 'error',
				signal: AbortSignal.timeout(2000)
			});
			// A proxy fallback page can return HTTP 200 for a missing route.
			const body = (await response.json()) as { status?: string } | null;
			return {
				service,
				status:
					response.ok && body?.status === expected
						? 'ok'
						: 'unavailable',
				durationMs: Math.round(performance.now() - startedAt)
			};
		} catch {
			return { service, status: 'unavailable' };
		}
	}
}
