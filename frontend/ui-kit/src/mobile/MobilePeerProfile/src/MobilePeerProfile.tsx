import { useState } from 'react';
import { AvatarCarousel } from '../../../common/AvatarCarousel/src';
import { ChevronLeft } from '../../../common/ChevronLeft/src';
import { ChevronDown } from '../../../common/ChevronDown/src';
import { ProfileActions } from '../../../common/ProfileActions/src';
import { ProfileAttachments } from '../../../common/ProfileAttachments/src';
import { ProfileDetails } from '../../../common/ProfileDetails/src';
import { Text } from '../../../common/Text/src';
import { useProfileTransition } from '../../../common/lib/profileTransition';
import type { PeerProfileProps } from '../../../common/lib/peerProfile';
import styles from './MobilePeerProfile.module.css';

export type MobilePeerProfileProps = PeerProfileProps;

export function MobilePeerProfile({ displayName, presenceLabel, avatars, actions, details, attachments, labels, loading, error, notice, onRetry, origin, onClose, initiallyExpanded, onEdit, editLabel }: MobilePeerProfileProps) {
    const [expanded, setExpanded] = useState(initiallyExpanded ?? avatars.length > 0);
    const { ref, close } = useProfileTransition(onClose, origin);
    return <dialog ref={ref} className={styles.dialog} aria-label={labels.title} data-expanded={expanded || undefined} data-actions={actions.length > 0 || undefined}
        onCancel={event => { if (event.target === event.currentTarget) { event.preventDefault(); close(); } }}>
        <div className={styles.scroll}>
            <header className={styles.toolbar}>
                <button type="button" className={styles.roundButton} aria-label={labels.close} onClick={() => close()}><ChevronLeft width={26} height={26} /></button>
                <div className={styles.toolbarActions}>{expanded ? <button type="button" className={styles.roundButton} aria-label={labels.collapsePhoto} onClick={() => setExpanded(false)}><ChevronDown width={24} height={24} /></button> : null}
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
                {actions.length ? <div className={styles.actions}><ProfileActions label={labels.actions} actions={actions.map(action => action.id === 'message' ? { ...action, onClick: () => close() } : action)} /></div> : null}
            </div>
            <div className={styles.information}>
                {loading ? <Text as="p" className={styles.feedback} role="status">{labels.loading}</Text> : null}
                {error ? <div className={styles.feedback}><Text role="alert">{error}</Text><button type="button" onClick={onRetry}><Text>{labels.retry}</Text></button></div> : null}
                {notice ? <Text as="p" className={styles.feedback} role="status">{notice}</Text> : null}
                {details.length ? <ProfileDetails items={details} /> : null}
            </div>
            {attachments ? <ProfileAttachments {...attachments} /> : null}
        </div>
    </dialog>;
}
