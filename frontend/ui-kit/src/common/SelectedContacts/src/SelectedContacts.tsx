import type { ContactItem } from '../../lib/contactFlows';
import { Avatar } from '../../Avatar/src';
import { RemoteIcon } from '../../RemoteIcon/src';
import { Text } from '../../Text/src';
import styles from './SelectedContacts.module.css';
export interface SelectedContactsProps { contacts: ContactItem[]; removeLabel: string; onRemove: (id: string) => void; disabled?: boolean }
export function SelectedContacts({ contacts, removeLabel, onRemove, disabled }: SelectedContactsProps) {
    if (!contacts.length) return null;
    return <div className={styles.root}>{contacts.map(contact => <button type="button" key={contact.id} className={styles.chip}
        onClick={() => onRemove(contact.id)} disabled={disabled} aria-label={`${removeLabel}: ${contact.name}`}>
        <Avatar src={contact.avatarSrc} name={contact.name} size={28} /><Text rows={1}>{contact.name}</Text><RemoteIcon name="cross" width={14} height={14} />
    </button>)}</div>;
}
