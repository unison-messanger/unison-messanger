import { useRef } from 'react';
import type { ContactGroup } from '../../lib/contactFlows';
import { Avatar } from '../../Avatar/src';
import { RemoteIcon } from '../../RemoteIcon/src';
import { Text } from '../../Text/src';
import styles from './ContactDirectory.module.css';
export interface ContactDirectoryProps {
    groups: ContactGroup[]; selectedIds?: string[]; selection?: boolean;
    disabled?: boolean; selectionFull?: boolean; removeLabel?: string;
    onSelect: (id: string) => void; onRemove?: (id: string) => void;
}
export function ContactDirectory({ groups, selectedIds = [], selection, disabled, selectionFull, removeLabel, onSelect, onRemove }: ContactDirectoryProps) {
    const sections = useRef(new Map<string, HTMLElement>());
    return <div className={styles.root}>
        <div className={styles.scroll}>
            {groups.map(group => <section key={group.letter} ref={node => { if (node) sections.current.set(group.letter, node); else sections.current.delete(group.letter); }}>
                <Text as="h2" className={styles.letter}>{group.letter}</Text>
                {group.contacts.map(contact => {
                    const selected = selectedIds.includes(contact.id);
                    return <div className={styles.row} key={contact.id}>
                        <button type="button" className={styles.contact} onClick={() => onSelect(contact.id)}
                            role={selection ? 'checkbox' : undefined} aria-checked={selection ? selected : undefined}
                            disabled={disabled || (selection && selectionFull && !selected)}>
                            {selection ? <span className={[styles.checkbox, selected ? styles.checked : ''].join(' ')}>{selected ? <RemoteIcon name="check" width={16} height={16} /> : null}</span> : null}
                            <Avatar src={contact.avatarSrc} name={contact.name} size={48} />
                            <span className={styles.body}><Text rows={1} className={styles.name}>{contact.name}</Text>
                                {contact.detail ? <Text rows={1} className={styles.detail}>{contact.detail}</Text> : null}
                            </span>
                        </button>
                        {onRemove && removeLabel ? <details className={styles.menu}>
                            <summary aria-label={`${removeLabel}: ${contact.name}`}><span aria-hidden="true" className={styles.dots} /></summary>
                            <button type="button" disabled={disabled} onClick={() => onRemove(contact.id)}><Text>{removeLabel}</Text></button>
                        </details> : null}
                    </div>;
                })}
            </section>)}
        </div>
        {groups.length > 1 ? <nav className={styles.index} aria-label={groups.map(group => group.letter).join(' ')}>
            {groups.map(group => <button key={group.letter} type="button" onClick={() => sections.current.get(group.letter)?.scrollIntoView({ block: 'start' })}><Text>{group.letter}</Text></button>)}
        </nav> : null}
    </div>;
}
