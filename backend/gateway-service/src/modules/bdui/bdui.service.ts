import { Injectable } from '@nestjs/common';

import { BduiRepository } from './bdui.repository';
import type { BottomSheetResponse } from './dto';

@Injectable()
export class BduiService {
	public constructor(private readonly bduiRepository: BduiRepository) {}

	public getBottomSheet(): Promise<BottomSheetResponse> {
		return this.bduiRepository.getBottomSheet();
	}
}
