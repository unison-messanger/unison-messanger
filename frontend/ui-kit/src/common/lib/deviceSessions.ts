export interface DeviceSessionItem {
    id: string;
    name: string;
    description: string;
    activity: string;
    icon: 'desktop' | 'phone' | 'tablet' | 'browser';
}

export interface DeviceSessionsViewProps {
    title: string;
    backLabel: string;
    hint: string;
    currentDevice?: DeviceSessionItem;
    otherDevices: DeviceSessionItem[];
    editing: boolean;
    loading: boolean;
    pending: boolean;
    error?: string;
    canTerminateOthers: boolean;
    labels: {
        current: string;
        active: string;
        edit: string;
        done: string;
        terminate: string;
        terminateOthers: string;
        terminateHint: string;
        empty: string;
        loading: string;
        retry: string;
        unknownCurrent: string;
        cancel: string;
        confirm: string;
    };
    confirmation?: { title: string; description: string; detail?: string };
    onBack: () => void;
    onEdit: () => void;
    onRetry: () => void;
    onSelectSession: (id: string) => void;
    onTerminateOthers: () => void;
    onConfirm: () => void;
    onCancel: () => void;
}
