import {
	CanActivate,
	createParamDecorator,
	ExecutionContext,
	ForbiddenException,
	Injectable,
	UnauthorizedException
} from '@nestjs/common';
import type { Request } from 'express';
import { ExtractJwt } from 'passport-jwt';
import type { JwtPayload } from 'src/shared/auth';

const readBearer = ExtractJwt.fromAuthHeaderAsBearerToken();

export const BearerAccessToken = createParamDecorator(
	(_data: unknown, context: ExecutionContext): string => {
		const request = context.switchToHttp().getRequest<Request>();
		const token = readBearer(request);
		if (!token) throw new UnauthorizedException();
		return token;
	}
);

@Injectable()
export class AdminGuard implements CanActivate {
	public canActivate(context: ExecutionContext): boolean {
		const request = context.switchToHttp().getRequest<
			Request & {
				user?: JwtPayload;
			}
		>();
		if (request.user?.admin !== true) {
			throw new ForbiddenException('Administrator access required');
		}
		return true;
	}
}
