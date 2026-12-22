import { createElement, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { DesktopDeviceSessionsView, type DesktopDeviceSessionsViewProps } from '../src';

function InteractiveDevices(args: DesktopDeviceSessionsViewProps) {
    const [editing, setEditing] = useState(args.editing);
    const [devices, setDevices] = useState(args.otherDevices);
    const [target, setTarget] = useState<string | null>(null);
    return createElement(DesktopDeviceSessionsView, { ...args, editing, otherDevices: devices,
        canTerminateOthers: Boolean(devices.length), onEdit: () => setEditing(value => !value),
        onSelectSession: setTarget, onTerminateOthers: () => setTarget('all'), onCancel: () => setTarget(null),
        confirmation: target ? { title: target === 'all' ? args.labels.terminateOthers : args.labels.terminate,
            description: 'Текущий сеанс продолжит работать. Для входа на отключённом устройстве потребуется авторизация.' } : undefined,
        onConfirm: () => { setDevices(current => target === 'all' ? [] : current.filter(device => device.id !== target)); setTarget(null); },
    });
}
const meta = {
    title: 'Desktop/Settings/DeviceSessions', component: DesktopDeviceSessionsView,
    args: { title: 'Устройства', backLabel: 'К настройкам', hint: 'Здесь показаны устройства, на которых выполнен вход в STREAM. Вы можете завершить сеанс на любом другом устройстве.',
        currentDevice: { id: 'current', name: 'iPhone', description: 'Safari 18.7 · iOS', activity: 'Текущий сеанс', icon: 'phone' },
        otherDevices: [
            { id: 'chrome', name: 'Chrome 159', description: 'STREAM · Windows', activity: '3 минуты назад', icon: 'browser' },
            { id: 'safari', name: 'Safari 18.7', description: 'STREAM · macOS', activity: '2 часа назад', icon: 'browser' },
            { id: 'ipad', name: 'iPad', description: 'STREAM · iPadOS', activity: '10.10.2026', icon: 'tablet' },
        ],
        editing: false, loading: false, pending: false, canTerminateOthers: true,
        labels: { current: 'Это устройство', active: 'Активные сеансы', edit: 'Изменить', done: 'Готово', terminate: 'Завершить сеанс',
            terminateOthers: 'Завершить другие сеансы', terminateHint: 'Выйти на всех устройствах, кроме текущего.', empty: 'Других активных сеансов нет', loading: 'Загрузка устройств…', retry: 'Повторить', unknownCurrent: 'Не удалось определить текущее устройство.', cancel: 'Отмена', confirm: 'Завершить' },
        onBack: fn(), onEdit: fn(), onRetry: fn(), onSelectSession: fn(), onTerminateOthers: fn(), onConfirm: fn(), onCancel: fn(),
    },
    parameters: { layout: 'fullscreen' },
    decorators: [(Story) => createElement('div', { style: { width: '100%', height: '100dvh' } }, createElement(Story))],
} satisfies Meta<typeof DesktopDeviceSessionsView>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = { render: args => createElement(InteractiveDevices, args) };
export const Editing: Story = { args: { editing: true }, render: args => createElement(InteractiveDevices, args) };
export const Loading: Story = { args: { currentDevice: undefined, otherDevices: [], loading: true, canTerminateOthers: false } };
export const Empty: Story = { args: { otherDevices: [], canTerminateOthers: false } };
export const Failed: Story = { args: { error: 'Не все сеансы удалось завершить. Повторите попытку.' } };
export const Confirming: Story = { args: { confirmation: { title: 'Завершить другие сеансы', description: 'На всех остальных устройствах потребуется снова войти в STREAM. Это устройство останется в системе.' } } };
