import { RemoteIcon } from '../../RemoteIcon/src';
import { Text } from '../../Text/src';
import styles from './ContactFlowHeader.module.css';
export interface ContactFlowHeaderProps {
    title: string; subtitle?: string; titleId?: string; backLabel: string;
    onBack: () => void; close?: boolean; disabled?: boolean;
    action?: { label: string; onClick: () => void; disabled?: boolean; check?: boolean };
}
export function ContactFlowHeader({ title, subtitle, titleId, backLabel, onBack, close, disabled, action }: ContactFlowHeaderProps) {
    return <header className={styles.root}>
        <button type="button" className={styles.back} disabled={disabled} aria-label={backLabel} onClick={onBack}>
            <RemoteIcon name={close ? 'cross' : 'chevron-left'} />
        </button>
        <div className={styles.heading}><Text as="h1" rows={1} id={titleId} className={styles.title}>{title}</Text>
            {subtitle ? <Text className={styles.subtitle} aria-live="polite">{subtitle}</Text> : null}
        </div>
        {action ? <button type="button" className={styles.action} disabled={action.disabled} onClick={action.onClick} aria-label={action.label}>
            {action.check ? <RemoteIcon name="check" /> : <Text>{action.label}</Text>}
        </button> : <span className={styles.spacer} />}
    </header>;
}
