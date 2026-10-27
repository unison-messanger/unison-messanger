import { useState, useCallback, useRef } from 'react';
import type { PeerPresence } from '@/entities/chat-pane/model/types';
import { mergePresenceKeepTyping, withTypingState } from '@/entities/chat-pane/model/toPeerPresence';

export function usePresence() {
    const [presenceByUserId, setPresenceByUserId] = useState<Record<string, PeerPresence>>({});
    const peerUserIdRef = useRef<string | null>(null);

    const updatePresence = useCallback((userId: string, presence: PeerPresence) => {
        setPresenceByUserId((prev) => ({
            ...prev,
            [userId]: mergePresenceKeepTyping(prev[userId], presence),
        }));
    }, []);

    const updateTypingState = useCallback((userId: string, isTyping: boolean) => {
        setPresenceByUserId((prev) => ({
            ...prev,
            [userId]: withTypingState(prev[userId], isTyping),
        }));
    }, []);

    const setTypingFalse = useCallback((userId: string) => {
        setPresenceByUserId((prev) => {
            const current = prev[userId];
            if (!current?.isTyping) {
                return prev;
            }
            return {
                ...prev,
                [userId]: { ...current, isTyping: false },
            };
        });
    }, []);

    const resetPresence = useCallback(() => {
        setPresenceByUserId({});
    }, []);

    const updatePeerUserId = useCallback((peerUserId: string | null) => {
        peerUserIdRef.current = peerUserId;
    }, []);

    return {
        presenceByUserId,
        peerUserIdRef,
        updatePresence,
        updateTypingState,
        setTypingFalse,
        resetPresence,
        updatePeerUserId,
    };
}