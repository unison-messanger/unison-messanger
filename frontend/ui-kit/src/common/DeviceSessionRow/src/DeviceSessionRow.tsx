import { DeviceIcon } from '../../DeviceIcon/src';
import { Text } from '../../Text/src';
import type { DeviceSessionItem } from '../../lib/deviceSessions';
import styles from './DeviceSessionRow.module.css';

export interface DeviceSessionRowProps {
    device: DeviceSessionItem;
    editing?: boolean;
    disabled?: boolean;
    terminateLabel?: string;
    onSelect?: () => void;
}

export function DeviceSessionRow({ device, editing, disabled, terminateLabel, onSelect }: DeviceSessionRowProps) {
    const body = <>
        <span className={styles.icon} data-kind={device.icon}><DeviceIcon kind={device.icon} /></span>
        <span className={styles.text}>
            <Text as="strong" className={styles.name}>{device.name}</Text>
            <Text className={styles.description}>{device.description}</Text>
            <Text rows={2} className={styles.activity}>{device.activity}</Text>
        </span>
    </>;
    return <div className={styles.row}>
        {editing && onSelect ? <button type="button" className={styles.remove} onClick={onSelect} disabled={disabled} aria-label={`${terminateLabel} · ${device.name} · ${device.activity}`}>
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="currentColor" /><path d="M6 12h12" stroke="white" strokeWidth="2.5" strokeLinecap="round" /></svg>
        </button> : null}
        {onSelect ? <button type="button" className={styles.body} onClick={onSelect} disabled={disabled} aria-label={`${device.name} · ${device.description} · ${device.activity}`}>{body}</button>
            : <div className={styles.body}>{body}</div>}
    </div>;
}
