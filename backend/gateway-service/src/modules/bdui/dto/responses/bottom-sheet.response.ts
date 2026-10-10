import { ApiProperty } from '@nestjs/swagger';

import { BottomSheetItem } from '../../../../shared/types/bdui.types';

export class BottomSheetResponse {
	@ApiProperty({ type: [BottomSheetItem] })
	public items: BottomSheetItem[];
}
