import { useId } from 'react';
import type { GroupCreateViewProps } from '../../../common/lib/contactFlows';
import { useContactDialog } from '../../../common/lib/useContactDialog';
import { ContactFlowHeader } from '../../../common/ContactFlowHeader/src';
import { ContactSearch } from '../../../common/ContactSearch/src';
import { ContactDirectory } from '../../../common/ContactDirectory/src';
import { SelectedContacts } from '../../../common/SelectedContacts/src';
import { ContactActionIcon } from '../../../common/ContactActionIcon/src';
import { Text } from '../../../common/Text/src';
import styles from './DesktopGroupCreateView.module.css';
export type DesktopGroupCreateViewProps = GroupCreateViewProps;
export function DesktopGroupCreateView(props: DesktopGroupCreateViewProps) {
    const { labels, pending, loading } = props;
    const ref = useContactDialog();
    const titleId = useId();
    const nameId = useId();
    const details = props.step === 'details';
    return <dialog ref={ref} className={styles.dialog} aria-labelledby={titleId}
        onCancel={event => { event.preventDefault(); if (!pending) props.onClose(); }}>
        <div className={styles.layout} aria-busy={pending || loading}>
            <ContactFlowHeader title={labels.group} subtitle={props.count} titleId={titleId} backLabel={labels.back} onBack={props.onBack} disabled={pending}
                action={{ label: pending ? labels.loading : details ? labels.create : labels.next, onClick: props.onContinue, disabled: !props.canContinue || pending || loading }} />
            {details ? <form className={styles.nameForm} onSubmit={event => { event.preventDefault(); props.onContinue(); }}>
                <span className={styles.groupIcon}><ContactActionIcon kind="group" size={42} /></span>
                <div className={styles.field}><Text as="label" htmlFor={nameId}>{labels.groupName}</Text>
                    <input id={nameId} value={props.name} onChange={event => props.onNameChange(event.target.value)} maxLength={100} disabled={pending} autoFocus autoComplete="off" />
                </div>
            </form> : <>
                <ContactSearch value={props.query} onChange={props.onQueryChange} placeholder={labels.inviteSearch} disabled={pending} />
                <SelectedContacts contacts={props.selected} removeLabel={labels.remove} onRemove={props.onToggle} disabled={pending} />
            </>}
            <Text as="p" className={styles.hint}>{labels.contactsOnly}</Text>
            {props.error ? <div className={styles.feedback}><Text role="alert">{props.error}</Text><button type="button" onClick={props.onRetry} disabled={pending}><Text>{labels.retry}</Text></button></div> : null}
            {props.status && !details ? <Text role="status" className={styles.status}>{props.status}</Text> : null}
            <ContactDirectory groups={details ? [{ letter: labels.members, contacts: props.selected }] : props.groups}
                selection selectedIds={props.selected.map(contact => contact.id)} selectionFull={props.selected.length >= props.memberLimit}
                onSelect={props.onToggle} disabled={pending || loading} />
            {!details && !loading && !props.groups.length && !props.query.trim() ? <button type="button" className={styles.findContacts} onClick={props.onFindContacts}><Text>{labels.findContacts}</Text></button> : null}
        </div>
    </dialog>;
}
