import type { ConfigService } from '@nestjs/config';

import type { ThemedObject } from 'src/shared/types/bdui.types';

import { mediaUrl } from './media-url.util';

const BDUI_BOTTOM_SHEET_PREFIX = 'bdui/bottom-sheet';

export function themedIcon(
	configService: ConfigService,
	name: string
): ThemedObject {
	return {
		dark: mediaUrl(
			configService,
			`${BDUI_BOTTOM_SHEET_PREFIX}/${name}-dark.svg`
		),
		light: mediaUrl(
			configService,
			`${BDUI_BOTTOM_SHEET_PREFIX}/${name}-light.svg`
		)
	};
}
