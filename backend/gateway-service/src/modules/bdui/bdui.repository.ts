import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { BottomSheetResponse } from './dto';
import { themedIcon } from './utils/themed-icon.util';

@Injectable()
export class BduiRepository {
	public constructor(private readonly configService: ConfigService) {}

	public async getBottomSheet(): Promise<BottomSheetResponse> {
		return {
			items: [
				{
					image: themedIcon(this.configService, 'contacts'),
					label: {
						value: 'Контакты',
						color: {
							dark: '#FFFFFF',
							light: '#111111'
						}
					},
					link: '/contacts'
				},
				{
					image: themedIcon(this.configService, 'calls'),
					label: {
						value: 'Звонки',
						color: {
							dark: '#FFFFFF',
							light: '#111111'
						}
					},
					link: '/calls'
				},
				{
					image: themedIcon(this.configService, 'chats'),
					label: {
						value: 'Чаты',
						color: {
							dark: '#FFFFFF',
							light: '#111111'
						}
					},
					link: '/'
				},
				{
					image: themedIcon(this.configService, 'settings'),
					label: {
						value: 'Настройки',
						color: {
							dark: '#FFFFFF',
							light: '#111111'
						}
					},
					link: '/settings'
				}
			]
		};
	}
}
