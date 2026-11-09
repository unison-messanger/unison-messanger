import { ApiProperty } from '@nestjs/swagger';

import { NavigationLinkResponse } from './navigation.response';

export class BottomSheetResponse {
	@ApiProperty({ type: [NavigationLinkResponse] })
	public items: NavigationLinkResponse[];
}
