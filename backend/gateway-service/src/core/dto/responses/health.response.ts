import { ApiProperty } from '@nestjs/swagger';

export class HealtResponse {
	@ApiProperty({
		example: 'ok'
	})
	public status: string;

	@ApiProperty({
		example: '2025-12-31T17:00:00.000Z'
	})
	public timestamp: Date;
}
