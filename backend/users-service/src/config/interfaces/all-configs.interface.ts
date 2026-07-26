import { DatabaseConfig } from './database.interface';
import type { GrpcConfig } from './grpc.interface';
import type { HttpConfig } from './http.interface';
import type { MediaConfig } from './media.interface';

export interface AllConfigs {
	database: DatabaseConfig;
	grpc: GrpcConfig;
	http: HttpConfig;
	media: MediaConfig;
}
