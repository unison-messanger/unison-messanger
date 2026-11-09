import { ApiProperty } from '@nestjs/swagger';
import type * as Layout from '@unison-messanger/contracts/gen/layout/v1/layout';

export class ThemedObject implements Layout.ThemedImage, Layout.ThemedColor {
	@ApiProperty()
	public dark: string;

	@ApiProperty()
	public light: string;
}

export class NavigationLabelResponse implements Layout.NavigationLabel {
	@ApiProperty({ example: 'Чаты' })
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

export class NavigationLinkResponse
	implements Omit<Layout.NavigationItem, 'id'>
{
	@ApiProperty({
		type: ThemedObject,
		description: 'Public media-service URLs for dark and light icons',
		example: {
			dark: 'http://localhost:8081/files/bdui/bottom-sheet/contacts-dark.svg',
			light: 'http://localhost:8081/files/bdui/bottom-sheet/contacts-light.svg'
		}
	})
	public image: ThemedObject;

	@ApiProperty({ type: NavigationLabelResponse })
	public label: NavigationLabelResponse;

	@ApiProperty({ example: '/' })
	public link: string;
}

export class NavigationItemResponse
	extends NavigationLinkResponse
	implements Layout.NavigationItem
{
	@ApiProperty({ enum: ['contacts', 'calls', 'chats', 'settings'] })
	public id: string;
}
