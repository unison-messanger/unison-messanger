import { Text } from '../../Text/src';
import { ContactActionIcon } from '../../ContactActionIcon/src';
import styles from './ContactActions.module.css';
export interface ContactActionsProps { groupLabel: string; contactLabel: string; onCreateGroup: () => void; onNewContact: () => void; disabled?: boolean }
export function ContactActions({ groupLabel, contactLabel, onCreateGroup, onNewContact, disabled }: ContactActionsProps) {
    return <div className={styles.root}>
        <button type="button" disabled={disabled} onClick={onCreateGroup}><ContactActionIcon kind="group" /><Text>{groupLabel}</Text></button>
        <button type="button" disabled={disabled} onClick={onNewContact}><ContactActionIcon kind="contact" /><Text>{contactLabel}</Text></button>
    </div>;
}
