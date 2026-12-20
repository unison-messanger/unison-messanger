import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type FC } from 'react';
import { createPortal } from 'react-dom';
import { handleReactionMenuKey } from '../../../common/lib/reaction-menu/handleReactionMenuKey';
import { Copy } from '../../../common/Copy/src';
import { Reply } from '../../../common/Reply/src';
import { REACTION_EMOJI_IDS, ReactionEmoji, type ReactionEmojiId } from '../../../common/ReactionEmoji/src';
import { Text } from '../../../common/Text/src';
import { Trash } from '../../../common/Trash/src';
import styles from './DesktopReactionMenu.module.css';

const VIEWPORT_PADDING = 16;
const LIFT_MS = 520;

export interface DesktopReactionMenuPosition { left: number; top: number; width: number; height: number; }
export interface DesktopReactionMenuLabels {
    reactions: Record<ReactionEmojiId, string>;
    reactionMenu: string;
    messageMenu: string;
    reply: string;
    copy: string;
    edit?: string;
    delete: string;
}
export interface DesktopReactionMenuProps {
    position: DesktopReactionMenuPosition;
    isMine: boolean;
    labels: DesktopReactionMenuLabels;
    onSelect: (reaction: ReactionEmojiId) => void;
    onReply?: () => void;
    onCopy?: () => void;
    onEdit?: () => void;
    deleteForMe?: { label: string; onSelect: () => void };
    deleteForEveryone?: { label: string; onSelect: () => void };
    onClose: () => void;
    children: ReactNode;
}

function prefersReducedMotion() {
    return (
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
}

export const DesktopReactionMenu: FC<DesktopReactionMenuProps> = ({
    position,
    isMine,
    labels,
    onSelect,
    onReply,
    onCopy,
    onEdit,
    deleteForMe,
    deleteForEveryone,
    onClose,
    children,
}) => {
    const placeholderRef = useRef<HTMLDivElement>(null);
    const stageRef = useRef<HTMLDivElement>(null);
    const messageRef = useRef<HTMLDivElement>(null);
    const actionsRef = useRef<HTMLDivElement>(null);
    const [deleteMenuLayout, setDeleteMenuLayout] = useState<{
        stageWidth: number;
        messageHeight: number;
        maxMenuHeight: number;
    } | null>(null);
    const isDeleteMenuOpen = deleteMenuLayout !== null;

    const openDeleteMenu = () => {
        const stage = stageRef.current;
        const message = messageRef.current;
        const actions = actionsRef.current;
        if (!stage || !message || !actions) return;

        setDeleteMenuLayout({
            stageWidth: stage.getBoundingClientRect().width,
            messageHeight: message.getBoundingClientRect().height,
            maxMenuHeight: actions.getBoundingClientRect().height,
        });
    };

    useLayoutEffect(() => {
        actionsRef.current?.querySelector('button')?.focus({ preventScroll: true });
    }, [isDeleteMenuOpen]);

    useLayoutEffect(() => {
        const stage = stageRef.current;
        if (!stage) {
            return;
        }

        const stageWidth = Math.max(stage.offsetWidth, position.width, 180);
        let left = isMine
            ? position.left + position.width - stageWidth
            : position.left;
        left = Math.min(
            Math.max(VIEWPORT_PADDING, left),
            window.innerWidth - stageWidth - VIEWPORT_PADDING,
        );

        stage.style.left = `${left}px`;
        stage.style.top = `${VIEWPORT_PADDING}px`;

        const stageHeight = stage.offsetHeight;
        let top = (window.innerHeight - stageHeight) / 2;
        top = Math.min(
            Math.max(VIEWPORT_PADDING, top),
            window.innerHeight - stageHeight - VIEWPORT_PADDING,
        );
        stage.style.top = `${top}px`;

        const messageEl = messageRef.current?.firstElementChild;
        if (!(messageEl instanceof HTMLElement)) {
            stage.dataset.ready = 'true';
            return;
        }

        const messageRect = messageEl.getBoundingClientRect();
        const dx = position.left - messageRect.left;
        const dy = position.top - messageRect.top;

        if (prefersReducedMotion()) {
            stage.style.transform = '';
            stage.dataset.ready = 'true';
            return;
        }

        const animation = stage.animate(
            [
                { transform: `translate(${dx}px, ${dy}px)` },
                { transform: 'translate(0, 0)' },
            ],
            {
                duration: LIFT_MS,
                easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
                fill: 'forwards',
            },
        );

        const readyTimer = window.setTimeout(() => {
            stage.dataset.ready = 'true';
        }, 160);

        return () => {
            window.clearTimeout(readyTimer);
            animation.cancel();
            delete stage.dataset.ready;
            stage.style.transform = '';
        };
    }, [position.left, position.top, position.width, position.height, isMine]);

    useEffect(() => {
        const handlePointerDown = (event: PointerEvent) => {
            if (!stageRef.current?.contains(event.target as Node)) {
                onClose();
            }
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                onClose();
            }
        };

        document.addEventListener('pointerdown', handlePointerDown);
        document.addEventListener('keydown', handleKeyDown);

        return () => {
            document.removeEventListener('pointerdown', handlePointerDown);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [onClose]);

    useEffect(() => {
        const pane = placeholderRef.current?.closest<HTMLElement>('[data-chat-pane]');
        const messages = pane?.querySelector<HTMLElement>('[data-message-list]');
        const previousFocus = pane?.dataset.messageFocused;
        const previousOverflow = messages?.style.overflowY ?? '';
        if (pane) pane.dataset.messageFocused = 'true';
        if (messages) messages.style.overflowY = 'hidden';
        return () => {
            if (pane) {
                if (previousFocus === undefined) delete pane.dataset.messageFocused;
                else pane.dataset.messageFocused = previousFocus;
            }
            if (messages) messages.style.overflowY = previousOverflow;
        };
    }, []);

    return <>
        <div ref={placeholderRef} className={styles.focusSpacer} style={{ width: position.width, height: position.height }} aria-hidden />
        {createPortal(
        <div className={styles.messageFocusLayer} role="presentation">
            <div
                ref={stageRef}
                onKeyDown={handleReactionMenuKey}
                className={[
                    styles.messageFocusStage,
                    isMine
                        ? styles.messageFocusStageMine
                        : styles.messageFocusStageTheirs,
                ].join(' ')}
                style={{ minWidth: Math.max(position.width, 180), width: deleteMenuLayout?.stageWidth }}
                data-delete-menu={isDeleteMenuOpen}
            >
                <div
                    className={styles.reactionMenu}
                    inert={isDeleteMenuOpen}
                    role="menu"
                    aria-label={labels.reactionMenu}
                >
                    {REACTION_EMOJI_IDS.map((id) => (
                        <button
                            key={id}
                            type="button"
                            role="menuitem"
                            className={styles.reactionMenuItem}
                            aria-label={labels.reactions[id]}
                            onClick={() => onSelect(id)}
                        >
                            <ReactionEmoji id={id} size={32} animated />
                        </button>
                    ))}
                </div>
                <div
                    ref={messageRef}
                    className={styles.messageFocusMessage}
                    style={{ width: position.width, height: deleteMenuLayout?.messageHeight }}
                >
                    {children}
                </div>
                <div
                    ref={actionsRef}
                    className={styles.messageActionsMenu}
                    role="menu"
                    aria-label={isDeleteMenuOpen ? labels.delete : labels.messageMenu}
                    style={{ maxHeight: deleteMenuLayout?.maxMenuHeight }}
                >
                    {isDeleteMenuOpen ? (
                        <div className={styles.deleteOptions}>
                            {deleteForMe && (
                                <button
                                    type="button"
                                    role="menuitem"
                                    className={`${styles.messageActionItem} ${styles.deleteAction} ${styles.deleteOption}`}
                                    onClick={deleteForMe.onSelect}
                                >
                                    <Text>{deleteForMe.label}</Text>
                                </button>
                            )}
                            {deleteForEveryone && (
                                <button
                                    type="button"
                                    role="menuitem"
                                    className={`${styles.messageActionItem} ${styles.deleteAction} ${styles.deleteOption}`}
                                    onClick={deleteForEveryone.onSelect}
                                >
                                    <Text>{deleteForEveryone.label}</Text>
                                </button>
                            )}
                        </div>
                    ) : (
                        <>
                            {onReply ? (
                                <button
                                    type="button"
                                    role="menuitem"
                                    className={styles.messageActionItem}
                                    onClick={onReply}
                                >
                                    <Reply width={20} height={20} />
                                    <Text>{labels.reply}</Text>
                                </button>
                            ) : null}
                            {onCopy ? (
                                <button
                                    type="button"
                                    role="menuitem"
                                    className={styles.messageActionItem}
                                    onClick={onCopy}
                                >
                                    <Copy width={20} height={20} />
                                    <Text>{labels.copy}</Text>
                                </button>
                            ) : null}
                            {onEdit && labels.edit ? (
                                <button type="button" role="menuitem" className={styles.messageActionItem} onClick={onEdit}>
                                    <Text>{labels.edit}</Text>
                                </button>
                            ) : null}
                            {(deleteForMe || deleteForEveryone) && (
                                <button
                                    type="button"
                                    role="menuitem"
                                    aria-haspopup="menu"
                                    className={`${styles.messageActionItem} ${styles.deleteAction}`}
                                    onClick={openDeleteMenu}
                                >
                                    <Trash width={20} height={20} />
                                    <Text>{labels.delete}</Text>
                                </button>
                            )}
                        </>
                    )}
                </div>
            </div>
        </div>,
        document.body,
    )}</>;
}
