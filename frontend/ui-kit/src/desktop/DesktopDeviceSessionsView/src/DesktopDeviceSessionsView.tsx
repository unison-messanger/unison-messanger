import { Button } from '../../../common/Button/src';
import { ChatDialog } from '../../../common/ChatDialog/src';
import { ChevronLeft } from '../../../common/ChevronLeft/src';
import { DeviceIcon } from '../../../common/DeviceIcon/src';
import { DeviceSessionRow } from '../../../common/DeviceSessionRow/src';
import { Text } from '../../../common/Text/src';
import type { DeviceSessionsViewProps } from '../../../common/lib/deviceSessions';
import styles from './DesktopDeviceSessionsView.module.css';

export type DesktopDeviceSessionsViewProps = DeviceSessionsViewProps;

export function DesktopDeviceSessionsView({ title, backLabel, hint, currentDevice, otherDevices, editing, loading, pending, error, canTerminateOthers, labels, confirmation, onBack, onEdit, onRetry, onSelectSession, onTerminateOthers, onConfirm, onCancel }: DesktopDeviceSessionsViewProps) {
    return <div className={styles.root} data-settings-detail="" aria-busy={loading || pending}>
        <div className={styles.frame}>
            <header className={styles.header}>
                <button type="button" className={styles.back} onClick={onBack} disabled={pending} aria-label={backLabel}><ChevronLeft width={24} height={24} /></button>
                <Text as="h1" rows={1} className={styles.title}>{title}</Text>
                <button type="button" className={styles.edit} data-editing={editing || undefined} disabled={loading || pending || (!editing && !otherDevices.length)} onClick={onEdit} aria-pressed={editing}>
                    <Text>{editing ? labels.done : labels.edit}</Text>
                </button>
            </header>
            <div className={styles.content}>
                <div className={styles.intro}>
                    <div className={styles.illustration}><DeviceIcon kind="desktop" size={72} /></div>
                    <Text as="p" className={styles.hint}>{hint}</Text>
                </div>
                {error ? <div className={styles.feedback}><Text as="p" role="alert">{error}</Text><Button variant="ghost" disabled={pending} onClick={onRetry}><Text>{labels.retry}</Text></Button></div> : null}
                <div className={styles.columns}>
                    <section className={styles.section} aria-label={labels.current}>
                        <Text as="h2" className={styles.sectionTitle}>{labels.current}</Text>
                        <div className={styles.card}>
                            {currentDevice ? <DeviceSessionRow device={currentDevice} /> : <Text as="p" className={styles.empty} role={loading ? 'status' : undefined}>{loading ? labels.loading : labels.unknownCurrent}</Text>}
                            <button type="button" className={styles.terminate} disabled={!canTerminateOthers} onClick={onTerminateOthers}><Text>{labels.terminateOthers}</Text></button>
                        </div>
                        <Text as="p" className={styles.sectionHint}>{labels.terminateHint}</Text>
                    </section>
                    <section className={styles.section} aria-label={labels.active}>
                        <Text as="h2" className={styles.sectionTitle}>{labels.active}</Text>
                        <div className={styles.card}>
                            {otherDevices.map(device => <DeviceSessionRow key={device.id} device={device} editing={editing} disabled={pending || loading}
                                terminateLabel={labels.terminate} onSelect={() => onSelectSession(device.id)} />)}
                            {!otherDevices.length && !loading && !error ? <Text as="p" className={styles.empty}>{labels.empty}</Text> : null}
                            {loading && !otherDevices.length ? <Text as="p" className={styles.empty} role="status">{labels.loading}</Text> : null}
                        </div>
                    </section>
                </div>
            </div>
        </div>
        {confirmation ? <ChatDialog title={confirmation.title} closeLabel={labels.cancel} onClose={onCancel}>
            <Text as="p" className={styles.confirmText}>{confirmation.description}</Text>
            {confirmation.detail ? <Text as="p" className={styles.confirmDetail}>{confirmation.detail}</Text> : null}
            <Button disabled={pending} onClick={onConfirm}><Text>{labels.confirm}</Text></Button>
        </ChatDialog> : null}
    </div>;
}
