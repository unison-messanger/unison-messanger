import { useState, useCallback, useRef } from 'react';
import type { Message } from '@/entities/message';
import {
    sendMessage,
    sendMediaMessage,
    uploadChatMedia,
    addReply,
    type SendAttachmentInput,
} from '@/entities/message';
import { preparePhotoOrVideo } from '@/entities/chat-pane/lib/prepareChatMedia';
import type { ComposerAttachment, MessageComposerHandle } from '../MessageComposer';
import { notifyChatsChanged } from '@/entities/chat';
import { isApiError } from '@/shared/api';

export function useComposer() {
    const [replyTo, setReplyTo] = useState<Message | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);
    const composerRef = useRef<MessageComposerHandle>(null);

    const handleReply = useCallback((message: Message) => {
        setReplyTo(message);
        composerRef.current?.focus();
    }, []);

    const clearReply = useCallback((messageId?: string) => {
        setReplyTo((current) => !messageId || current?.id === messageId ? null : current);
    }, []);

    const handleSend = useCallback(
        async (chatId: string, text: string, attachments: ComposerAttachment[], refreshMessages: () => Promise<void>) => {
            setActionError(null);
            const parentMessageId = replyTo?.id ?? null;
            try {
                let createdMessageId: string | null = null;

                if (attachments.length === 0) {
                    const created = await sendMessage(chatId, text);
                    createdMessageId = created.id;
                } else {
                    const groups: Record<
                        'image' | 'video' | 'file',
                        SendAttachmentInput[]
                    > = {
                        image: [],
                        video: [],
                        file: [],
                    };

                    for (const item of attachments) {
                        if (item.mode === 'photo_or_video') {
                            const prepared = await preparePhotoOrVideo(item.file);
                            const uploaded = await uploadChatMedia(
                                chatId,
                                prepared.file,
                                prepared.kind,
                                {
                                    width: prepared.width,
                                    height: prepared.height,
                                    durationMs: prepared.durationMs,
                                },
                            );
                            groups[prepared.kind].push({
                                kind: prepared.kind,
                                mediaKey: uploaded.mediaKey,
                                mimeType: uploaded.mimeType,
                                sizeBytes: uploaded.sizeBytes,
                                fileName: uploaded.fileName,
                                width: uploaded.width,
                                height: uploaded.height,
                                durationMs: uploaded.durationMs,
                            });
                        } else {
                            const uploaded = await uploadChatMedia(chatId, item.file, 'file');
                            groups.file.push({
                                kind: 'file',
                                mediaKey: uploaded.mediaKey,
                                mimeType: uploaded.mimeType,
                                sizeBytes: uploaded.sizeBytes,
                                fileName: uploaded.fileName,
                            });
                        }
                    }

                    let caption = text;
                    for (const kind of ['image', 'video', 'file'] as const) {
                        const items = groups[kind];
                        if (items.length === 0) {
                            continue;
                        }
                        const created = await sendMediaMessage(chatId, kind, items, caption);
                        if (!createdMessageId) {
                            createdMessageId = created.id;
                        }
                        caption = '';
                    }
                }

                if (parentMessageId && createdMessageId) {
                    await addReply(chatId, parentMessageId, createdMessageId).catch((replyError: unknown) => {
                        // The message was sent even if a concurrent deletion removed its reply target.
                        if (!isApiError(replyError) || replyError.statusCode !== 404) throw replyError;
                    });
                }

                setReplyTo(null);
                await refreshMessages();
                notifyChatsChanged();
            } catch (sendErr) {
                setActionError(sendErr instanceof Error ? sendErr.message : 'Send failed');
                throw sendErr;
            }
        },
        [replyTo],
    );

    return {
        replyTo,
        actionError,
        setActionError,
        composerRef,
        handleReply,
        clearReply,
        handleSend,
    };
}
