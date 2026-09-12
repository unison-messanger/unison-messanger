'use client';

import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
    REACTION_EMOJI_IDS,
    ReactionEmoji,
    Copy,
    Reply,
    type ReactionEmojiId,
} from '@/shared/ui';
import { useTranslation } from '@/shared/i18n';
import type { TranslationKey } from '@/shared/i18n/types';
import styles from './ChatPane.module.css';

const VIEWPORT_PADDING = 16;
const LIFT_MS = 520;

const REACTION_LABEL_KEYS: Record<ReactionEmojiId, TranslationKey> = {
    heart: 'messenger.reactionHeart',
    clown: 'messenger.reactionClown',
    monkey: 'messenger.reactionMonkey',
    laugh: 'messenger.reactionLaugh',
    cry: 'messenger.reactionCry',
};

export interface ReactionMenuPosition {
    left: number;
    top: number;
    width: number;
    height: number;
}

interface ReactionMenuProps {
    position: ReactionMenuPosition;
    isMine: boolean;
    onSelect: (reaction: ReactionEmojiId) => void;
    onReply: () => void;
    onCopy: () => void;
    onClose: () => void;
    children: ReactNode;
}

function prefersReducedMotion() {
    return (
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
}

export function ReactionMenu({
    position,
    isMine,
    onSelect,
    onReply,
    onCopy,
    onClose,
    children,
}: ReactionMenuProps) {
    const { t } = useTranslation();
    const stageRef = useRef<HTMLDivElement>(null);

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

        const messageEl = stage.querySelector(
            `.${styles.messageFocusMessage}`,
        );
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

    return createPortal(
        <div className={styles.messageFocusLayer} role="presentation">
            <div
                ref={stageRef}
                className={[
                    styles.messageFocusStage,
                    isMine
                        ? styles.messageFocusStageMine
                        : styles.messageFocusStageTheirs,
                ].join(' ')}
                style={{ minWidth: Math.max(position.width, 180) }}
            >
                <div
                    className={styles.reactionMenu}
                    role="menu"
                    aria-label={t('messenger.reactionMenu')}
                >
                    {REACTION_EMOJI_IDS.map((id) => (
                        <button
                            key={id}
                            type="button"
                            role="menuitem"
                            className={styles.reactionMenuItem}
                            aria-label={t(REACTION_LABEL_KEYS[id])}
                            onClick={() => onSelect(id)}
                        >
                            <ReactionEmoji id={id} size={32} animated />
                        </button>
                    ))}
                </div>
                <div
                    className={styles.messageFocusMessage}
                    style={{ width: position.width }}
                >
                    {children}
                </div>
                <div
                    className={styles.messageActionsMenu}
                    role="menu"
                    aria-label={t('messenger.messageMenu')}
                >
                    <button
                        type="button"
                        role="menuitem"
                        className={styles.messageActionItem}
                        onClick={onReply}
                    >
                        <Reply width={20} height={20} />
                        {t('messenger.reply')}
                    </button>
                    <button
                        type="button"
                        role="menuitem"
                        className={styles.messageActionItem}
                        onClick={onCopy}
                    >
                        <Copy width={20} height={20} />
                        {t('messenger.copy')}
                    </button>
                </div>
            </div>
        </div>,
        document.body,
    );
}
