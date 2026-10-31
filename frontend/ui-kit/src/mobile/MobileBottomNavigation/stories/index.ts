import { createElement, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { MobileBottomNavigation, type MobileBottomNavigationProps } from '../src';
import { Text } from '../../../common/Text/src';

const icon = (path: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="${path}"/></svg>`)}`;
const items = [
    { id: 'chats', label: 'Chats', href: '#chats', lightIconSrc: icon('M4 4h16v12H9l-5 4z'), darkIconSrc: icon('M4 4h16v12H9l-5 4z') },
    { id: 'contacts', label: 'Contacts', href: '#contacts', lightIconSrc: icon('M8 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0M4 22v-3a8 8 0 0 1 16 0v3'), darkIconSrc: icon('M8 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0M4 22v-3a8 8 0 0 1 16 0v3') },
    { id: 'settings', label: 'Settings', href: '#settings', lightIconSrc: icon('M4 6h16M4 12h16M4 18h16'), darkIconSrc: icon('M4 6h16M4 12h16M4 18h16') },
];
function NavigationExample(args: MobileBottomNavigationProps) {
    const [activeIndex, setActiveIndex] = useState(args.activeIndex);
    return createElement('div', { style: { transform: 'translateZ(0)', position: 'relative', width: 390, maxWidth: '100%', height: 260, background: 'var(--background)' } },
        createElement(Text<'p'>, { as: 'p', style: { marginBlock: '1em', padding: 20 }, children: 'Tap a tab or drag the indicator.' }),
        createElement(MobileBottomNavigation, { ...args, activeIndex, onActiveIndexChange: setActiveIndex, renderLink: (props) => createElement('a', { ...props, onClick: (event) => { event.preventDefault(); setActiveIndex(args.items.findIndex((item) => item.href === props.href)); } }) }),
    );
}
const meta = {
    title: 'Navigation/MobileBottomNavigation',
    component: MobileBottomNavigation,
    args: { items, activeIndex: 0, onActiveIndexChange: () => {}, label: 'Main navigation' },
    render: (args) => createElement(NavigationExample, args),
} satisfies Meta<typeof MobileBottomNavigation>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const LastTab: Story = { args: { activeIndex: 2 } };
export const NoActiveTab: Story = { args: { activeIndex: -1 } };
export const TwoTabs: Story = { args: { items: items.slice(0, 2) } };
export const Empty: Story = { args: { items: [], activeIndex: -1 } };
export const LongLabels: Story = { args: { items: items.map((item) => ({ ...item, label: `My ${item.label.toLowerCase()}` })) } };
