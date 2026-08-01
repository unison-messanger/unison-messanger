'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
    REACTION_EMOJI_IDS,
    ReactionEmoji,
    type ReactionEmojiId,
} from '@/shared/ui';
import { useTranslation } from '@/shared/i18n';
import type { TranslationKey } from '@/shared/i18n/types';
import styles from './ChatPane.module.css';

const VIEWPORT_PADDING = 8;

const REACTION_LABEL_KEYS: Record<ReactionEmojiId, TranslationKey> = {
    heart: 'messenger.reactionHeart',
    clown: 'messenger.reactionClown',
    monkey: 'messenger.reactionMonkey',
    laugh: 'messenger.reactionLaugh',
    cry: 'messenger.reactionCry',
};

export interface ReactionMenuPosition {
    x: number;
    y: number;
}

interface ReactionMenuProps {
    position: ReactionMenuPosition;
    onSelect: (reaction: ReactionEmojiId) => void;
    onClose: () => void;
}

export function ReactionMenu({ position, onSelect, onClose }: ReactionMenuProps) {
    const { t } = useTranslation();
    const menuRef = useRef<HTMLDivElement>(null);

    useLayoutEffect(() => {
        const menu = menuRef.current;
        if (!menu) {
            return;
        }

        const rect = menu.getBoundingClientRect();
        const width = rect.width;
        const height = rect.height;

        let left = position.x - width / 2;
        let top = position.y - height - 12;

        left = Math.min(
            Math.max(VIEWPORT_PADDING, left),
            window.innerWidth - width - VIEWPORT_PADDING,
        );
        top = Math.min(
            Math.max(VIEWPORT_PADDING, top),
            window.innerHeight - height - VIEWPORT_PADDING,
        );

        menu.style.left = `${left}px`;
        menu.style.top = `${top}px`;
    }, [position.x, position.y]);

    useEffect(() => {
        const handlePointerDown = (event: PointerEvent) => {
            if (!menuRef.current?.contains(event.target as Node)) {
                onClose();
            }
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                onClose();
            }
        };

        const handleScroll = () => {
            onClose();
        };

        document.addEventListener('pointerdown', handlePointerDown);
        document.addEventListener('keydown', handleKeyDown);
        window.addEventListener('scroll', handleScroll, true);

        return () => {
            document.removeEventListener('pointerdown', handlePointerDown);
            document.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('scroll', handleScroll, true);
        };
    }, [onClose]);

    return createPortal(
        <div
            ref={menuRef}
            className={styles.reactionMenu}
            role="menu"
            aria-label={t('messenger.reactionMenu')}
            style={{ left: position.x, top: position.y }}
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
        </div>,
        document.body,
    );
}
