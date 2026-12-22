import type { ContactsViewProps } from '../../../common/lib/contactFlows';
import { ContactFlowHeader } from '../../../common/ContactFlowHeader/src';
import { ContactSearch } from '../../../common/ContactSearch/src';
import { ContactActions } from '../../../common/ContactActions/src';
import { ContactDirectory } from '../../../common/ContactDirectory/src';
import { Text } from '../../../common/Text/src';
import styles from './DesktopContactsView.module.css';
export type DesktopContactsViewProps = ContactsViewProps;
export function DesktopContactsView(props: DesktopContactsViewProps) {
    const { labels, mode, pending, loading, error } = props;
    const adding = mode === 'newContact';
    return <section className={styles.root} aria-busy={pending || loading}>
        <ContactFlowHeader title={adding ? labels.contactTitle : labels.compose} backLabel={labels.back}
            close={!adding} onBack={props.onBack} disabled={pending}
            action={adding ? { label: labels.save, onClick: props.onSave, disabled: pending || loading || !props.selectedId, check: true } : undefined} />
        <ContactSearch value={props.query} onChange={props.onQueryChange} placeholder={adding ? labels.contactSearch : labels.search} disabled={pending} />
        {adding ? <Text as="p" className={styles.hint}>{labels.contactHint}</Text> : <ContactActions groupLabel={labels.createGroup} contactLabel={labels.newContact}
            onCreateGroup={props.onCreateGroup} onNewContact={props.onNewContact} disabled={pending} />}
        {error ? <div className={styles.feedback}><Text role="alert">{error}</Text><button type="button" onClick={props.onRetry} disabled={pending}><Text>{labels.retry}</Text></button></div> : null}
        {props.status ? <Text role="status" className={styles.status}>{props.status}</Text> : null}
        <ContactDirectory groups={props.groups} selectedIds={props.selectedId ? [props.selectedId] : []} selection={adding} disabled={pending || loading}
            onSelect={props.onSelect} removeLabel={labels.remove} onRemove={adding ? undefined : props.onRemove} />
    </section>;
}
