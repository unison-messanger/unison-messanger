import { ApiProperty } from '@nestjs/swagger';

export class ThemedObject {
	@ApiProperty()
	public dark: string;

	@ApiProperty()
	public light: string;
}

export class Label {
	@ApiProperty({ example: 'Новый чат' })
	public value: string;

	@ApiProperty({
		type: ThemedObject,
		example: {
			dark: '#FFFFFF',
			light: '#111111'
		}
	})
	public color: ThemedObject;
}

export class BottomSheetItem {
	@ApiProperty({
		type: ThemedObject,
		description: 'Public media-service URLs for dark and light icons',
		example: {
			dark: 'http://localhost:8081/files/bdui/bottom-sheet/contacts-dark.svg',
			light: 'http://localhost:8081/files/bdui/bottom-sheet/contacts-light.svg'
		}
	})
	public image: ThemedObject;

	@ApiProperty({ type: Label })
	public label: Label;

	@ApiProperty({ example: '/chats/new' })
	public link: string;
}
