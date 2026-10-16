import { Controller, Get, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';

import { BduiService } from './bdui.service';
import { BottomSheetResponse } from './dto';

@ApiTags('bdui')
@Controller('bdui')
export class BduiController {
	public constructor(private readonly bduiService: BduiService) {}

	@ApiOperation({
		summary: 'Get home bottom sheet',
		description:
			'Returns BDUI items for the main screen bottom sheet. Icon URLs point to public media-service files under bdui/.'
	})
	@ApiOkResponse({ type: BottomSheetResponse })
	@Get('bottom-sheet')
	@HttpCode(HttpStatus.OK)
	public getBottomSheet() {
		return this.bduiService.getBottomSheet();
	}
}
