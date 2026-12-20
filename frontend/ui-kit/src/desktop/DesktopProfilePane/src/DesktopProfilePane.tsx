import { useEffect, useRef, useState, type FC } from 'react';
import { Avatar } from '../../../common/Avatar/src';
import { Button } from '../../../common/Button/src';
import { Cross } from '../../../common/Cross/src';
import { Text } from '../../../common/Text/src';
import styles from './DesktopProfilePane.module.css';

const EXIT_MS = 320;

export interface DesktopProfilePaneProps {
    displayName: string;
    avatarSrc?: string;
    usernameLabel?: string;
    bio?: string;
    status?: string;
    editLabel?: string;
    onEdit?: () => void;
    title: string;
    closeLabel: string;
    open: boolean;
    onClose: () => void;
}

export const DesktopProfilePane: FC<DesktopProfilePaneProps> = ({
    displayName,
    avatarSrc,
    usernameLabel,
    bio,
    status,
    editLabel,
    onEdit,
    title,
    closeLabel,
    open,
    onClose,
}) => {
    const [rendered, setRendered] = useState(open);
    const [entered, setEntered] = useState(open);
    const pane = useRef<HTMLElement>(null);

    useEffect(() => {
        if (!entered) return;
        const opener = document.activeElement;
        pane.current?.querySelector('button')?.focus();
        return () => {
            if (opener instanceof HTMLElement) opener.focus();
        };
    }, [entered]);

    if (open && !rendered) {
        setRendered(true);
    }

    useEffect(() => {
        if (!open) {
            setEntered(false);
            return;
        }

        const frame = requestAnimationFrame(() => {
            setEntered(true);
        });

        return () => cancelAnimationFrame(frame);
    }, [open]);

    useEffect(() => {
        if (open) {
            return;
        }

        const timeout = window.setTimeout(() => {
            setRendered(false);
        }, EXIT_MS);

        return () => window.clearTimeout(timeout);
    }, [open]);

    if (!rendered) {
        return null;
    }

    return (
        <section
            ref={pane}
            onKeyDown={event => {
                if (event.key === 'Escape') onClose();
            }}
            className={[
                styles.pane,
                styles.side,
                entered ? styles.sideEntered : '',
            ]
                .filter(Boolean)
                .join(' ')}
            aria-label={title}
            aria-hidden={!entered}
            inert={!entered}
        >
            <div
                className={[styles.inner, styles.sideInner].join(' ')}
            >
                <header className={styles.header}>
                    <Button
                        type="button"
                        variant="ghost"
                        className={styles.menuButton}
                        onClick={onClose}
                        aria-label={closeLabel}
                    >
                        <Cross />
                    </Button>
                    <Text as="h2" className={styles.title}>{title}</Text>
                </header>
                <div className={styles.body}>
                    <Avatar
                        src={avatarSrc}
                        alt={displayName}
                        name={displayName}
                        size={96}
                    />
                    <Text as="p" className={styles.name}>{displayName}</Text>
                    {usernameLabel ? (
                        <Text as="p" className={styles.username}>{usernameLabel}</Text>
                    ) : null}
                    {status ? <Text as="p" className={styles.status}>{status}</Text> : null}
                    {bio ? <Text as="p" className={styles.bio}>{bio}</Text> : null}
                    {onEdit && editLabel ? <Button onClick={onEdit} variant="secondary"><Text>{editLabel}</Text></Button> : null}
                </div>
            </div>
        </section>
    );
};
