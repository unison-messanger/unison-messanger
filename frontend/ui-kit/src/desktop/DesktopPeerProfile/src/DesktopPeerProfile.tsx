import { useLayoutEffect, useRef, useState } from 'react';
import { AvatarCarousel } from '../../../common/AvatarCarousel/src';
import { ChevronDown } from '../../../common/ChevronDown/src';
import { ChevronLeft } from '../../../common/ChevronLeft/src';
import { Cross } from '../../../common/Cross/src';
import { ProfileActions } from '../../../common/ProfileActions/src';
import { ProfileAttachments } from '../../../common/ProfileAttachments/src';
import { ProfileDetails } from '../../../common/ProfileDetails/src';
import { Text } from '../../../common/Text/src';
import { useProfileTransition } from '../../../common/lib/profileTransition';
import type { PeerProfileProps } from '../../../common/lib/peerProfile';
import styles from './DesktopPeerProfile.module.css';

export interface DesktopPeerProfileProps extends PeerProfileProps {
    presentation?: 'dialog' | 'panel';
    backButton?: boolean;
    onLogout?: () => void;
    logoutLabel?: string;
    logoutPending?: boolean;
    logoutError?: string;
}

function ProfileContent({ displayName, presenceLabel, avatars, actions, details, attachments, labels, loading, error, notice, onRetry, onClose, initiallyExpanded, onEdit, editLabel, backButton, onLogout, logoutLabel, logoutPending, logoutError }: DesktopPeerProfileProps) {
    const [expanded, setExpanded] = useState(initiallyExpanded ?? false);
    const CloseIcon = backButton ? ChevronLeft : Cross;
    return <div className={styles.scroll} data-expanded={expanded || undefined} data-actions={actions.length > 0 || undefined}>
        <header className={styles.toolbar}>
            <button type="button" className={styles.roundButton} aria-label={labels.close} onClick={onClose}><CloseIcon width={22} height={22} /></button>
            <Text as="h2" rows={1} className={styles.toolbarTitle}>{labels.title}</Text>
            <div className={styles.toolbarActions}>
                {expanded ? <button type="button" className={styles.roundButton} aria-label={labels.collapsePhoto} onClick={() => setExpanded(false)}><ChevronDown width={22} height={22} /></button> : null}
                {onEdit ? <button type="button" className={styles.editButton} onClick={onEdit}><Text>{editLabel}</Text></button> : null}
            </div>
        </header>
        <div className={styles.hero} data-expanded={expanded || undefined}>
            <div className={styles.photo}>
                <AvatarCarousel avatars={avatars} name={displayName} label={labels.photos}
                    previousLabel={labels.previousPhoto} nextLabel={labels.nextPhoto} photoLabel={labels.photoPosition}
                    compact={!expanded} expandLabel={labels.expandPhoto} onExpand={() => setExpanded(true)} onCollapse={() => setExpanded(false)}>
                    <Text as="h2" className={styles.name}>{displayName}</Text>
                    {presenceLabel ? <Text as="p" className={styles.presence}>{presenceLabel}</Text> : null}
                </AvatarCarousel>
            </div>
            <div className={styles.identity} aria-hidden={expanded}>
                <Text as="h2" className={styles.name}>{displayName}</Text>
                {presenceLabel ? <Text as="p" className={styles.presence}>{presenceLabel}</Text> : null}
            </div>
            {actions.length ? <div className={styles.actions}><ProfileActions label={labels.actions} actions={actions.map(action => action.id === 'message' ? { ...action, onClick: onClose } : action)} /></div> : null}
        </div>
        <div className={styles.information}>
            {loading ? <Text as="p" className={styles.feedback} role="status">{labels.loading}</Text> : null}
            {error ? <div className={styles.feedback}><Text role="alert">{error}</Text><button type="button" onClick={onRetry}><Text>{labels.retry}</Text></button></div> : null}
            {notice ? <Text as="p" className={styles.feedback} role="status">{notice}</Text> : null}
            {details.length ? <ProfileDetails items={details} /> : null}
        </div>
        {attachments ? <ProfileAttachments {...attachments} /> : null}
        {onLogout ? <div className={styles.logout}>
            <button type="button" className={styles.logoutButton} disabled={logoutPending} aria-busy={logoutPending} onClick={onLogout}>
                <Text>{logoutLabel}</Text>
            </button>
            {logoutError ? <Text as="p" className={styles.logoutError} role="alert">{logoutError}</Text> : null}
        </div> : null}
    </div>;
}

function ProfileDialog(props: DesktopPeerProfileProps) {
    const { ref, close } = useProfileTransition(props.onClose, props.origin);
    return <dialog ref={ref} className={styles.dialog} aria-label={props.labels.title}
        onCancel={event => { if (event.target === event.currentTarget) { event.preventDefault(); close(); } }}
        onClick={event => { if (event.target === event.currentTarget) close(); }}>
        <ProfileContent {...props} initiallyExpanded={props.initiallyExpanded ?? props.avatars.length > 0} onClose={close} />
    </dialog>;
}

function ProfilePanel(props: DesktopPeerProfileProps) {
    const ref = useRef<HTMLElement>(null);
    useLayoutEffect(() => {
        const panel = ref.current;
        const opener = document.activeElement;
        panel?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
        return () => {
            if (panel?.contains(document.activeElement) && opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
        };
    }, []);
    return <section ref={ref} className={styles.panel} aria-label={props.labels.title} data-profile-panel=""
        onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); props.onClose(); } }}>
        <ProfileContent {...props} />
    </section>;
}

export function DesktopPeerProfile(props: DesktopPeerProfileProps) {
    return props.presentation === 'panel' ? <ProfilePanel {...props} /> : <ProfileDialog {...props} />;
}
