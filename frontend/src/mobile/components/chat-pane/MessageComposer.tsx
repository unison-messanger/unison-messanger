import { Message } from '@/entities/message/model/types';
import { useUserPreviews, type UserPreview } from '@/entities/user';
import { useTranslation } from '@/shared/i18n';
import {
    Button,
    Dropdown,
    DropdownItem,
    FileAccept,
    Form,
    Input,
    PhotoOrVideoAccept,
} from '@/shared/ui';
import { Cross, File, Image, Paperclip, PaperPlane } from '@/shared/ui/icons';
import {
    forwardRef,
    useEffect,
    useImperativeHandle,
    useMemo,
    useRef,
    useState,
    type ChangeEvent,
} from 'react';
import styles from './ChatPane.module.css';

const TYPING_IDLE_MS = 5000;
const MAX_ATTACHMENTS = 10;

export type ComposerAttachMode = 'photo_or_video' | 'file';

export type ComposerAttachment = {
    file: File;
    mode: ComposerAttachMode;
};

export type MessageComposerHandle = {
    focus: () => void;
};

type PendingAttachment = ComposerAttachment & {
    id: string;
    previewUrl: string | null;
};

interface MessageComposerProps {
    disabled?: boolean;
    onSend: (text: string, attachments: ComposerAttachment[]) => Promise<void>;
    onTypingChange?: (isTyping: boolean) => void;
    replyTo?: Message;
    userPreviewSeed?: UserPreview[];
}

function createPreviewUrl(file: File): string | null {
    if (file.type.startsWith('image/') || file.type.startsWith('video/')) {
        return URL.createObjectURL(file);
    }
    return null;
}

function revokePreviewUrl(url: string | null) {
    if (url) {
        URL.revokeObjectURL(url);
    }
}

export const MessageComposer = forwardRef<
    MessageComposerHandle,
    MessageComposerProps
>(function MessageComposer(
    { disabled, onSend, onTypingChange, replyTo, userPreviewSeed = [] },
    ref,
) {
    const { t } = useTranslation();
    const [value, setValue] = useState('');
    const [pending, setPending] = useState<PendingAttachment[]>([]);
    const [sending, setSending] = useState(false);
    const wasTypingRef = useRef(false);
    const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const photoVideoInputRef = useRef<HTMLInputElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const pendingRef = useRef(pending);
    pendingRef.current = pending;
    const onTypingChangeRef = useRef(onTypingChange);
    onTypingChangeRef.current = onTypingChange;

    const replyUserIds = useMemo(
        () => (replyTo ? [replyTo.senderId] : []),
        [replyTo],
    );
    const userPreviews = useUserPreviews(replyUserIds, userPreviewSeed);
    const replyAuthorName = replyTo
        ? userPreviews[replyTo.senderId]?.name || replyTo.senderId
        : null;

    useImperativeHandle(ref, () => ({
        focus: () => {
            inputRef.current?.focus();
        },
    }));

    const clearIdleTimer = () => {
        if (idleTimerRef.current) {
            clearTimeout(idleTimerRef.current);
            idleTimerRef.current = null;
        }
    };

    const setTyping = (isTyping: boolean) => {
        if (wasTypingRef.current === isTyping) {
            return;
        }
        wasTypingRef.current = isTyping;
        onTypingChangeRef.current?.(isTyping);
    };

    const stopTyping = () => {
        clearIdleTimer();
        setTyping(false);
    };

    useEffect(
        () => () => {
            stopTyping();
            pendingRef.current.forEach((item) =>
                revokePreviewUrl(item.previewUrl),
            );
        },
        [],
    );

    const handleChange = (nextValue: string) => {
        setValue(nextValue);

        if (!onTypingChangeRef.current) {
            return;
        }

        if (!nextValue.trim()) {
            stopTyping();
            return;
        }

        setTyping(true);
        clearIdleTimer();
        idleTimerRef.current = setTimeout(() => {
            setTyping(false);
        }, TYPING_IDLE_MS);
    };

    const addFiles = (files: FileList, mode: ComposerAttachMode) => {
        if (disabled || sending) {
            return;
        }

        setPending((prev) => {
            const room = MAX_ATTACHMENTS - prev.length;
            if (room <= 0) {
                return prev;
            }

            const next = Array.from(files)
                .slice(0, room)
                .map((file) => ({
                    id: crypto.randomUUID(),
                    file,
                    mode,
                    previewUrl: createPreviewUrl(file),
                }));

            return [...prev, ...next];
        });
    };

    const removePending = (id: string) => {
        setPending((prev) => {
            const target = prev.find((item) => item.id === id);
            revokePreviewUrl(target?.previewUrl ?? null);
            return prev.filter((item) => item.id !== id);
        });
    };

    const clearPending = () => {
        pendingRef.current.forEach((item) => revokePreviewUrl(item.previewUrl));
        setPending([]);
    };

    const handleFileInputChange =
        (mode: ComposerAttachMode) =>
        (event: ChangeEvent<HTMLInputElement>) => {
            const files = event.target.files;
            if (files && files.length > 0) {
                addFiles(files, mode);
            }
            event.target.value = '';
        };

    const canSubmit =
        !disabled && !sending && (Boolean(value.trim()) || pending.length > 0);
    const attachDisabled = disabled || sending;

    return (
        <Form
            className={styles.composer}
            onSubmit={() => {
                if (!canSubmit) {
                    return;
                }

                const text = value.trim();
                const attachments = pending.map(({ file, mode }) => ({
                    file,
                    mode,
                }));
                stopTyping();
                setSending(true);
                void onSend(text, attachments)
                    .then(() => {
                        setValue('');
                        clearPending();
                    })
                    .finally(() => {
                        setSending(false);
                        inputRef.current?.focus();
                    });
            }}
        >
            <div className={styles.composerRow}>
                {/* Keep inputs outside Dropdown: the menu unmounts on close and would drop the change event. */}
                <input
                    ref={photoVideoInputRef}
                    type="file"
                    className={styles.hiddenFileInput}
                    accept={PhotoOrVideoAccept}
                    multiple
                    tabIndex={-1}
                    aria-hidden="true"
                    onChange={handleFileInputChange('photo_or_video')}
                />
                <input
                    ref={fileInputRef}
                    type="file"
                    className={styles.hiddenFileInput}
                    accept={FileAccept}
                    multiple
                    tabIndex={-1}
                    aria-hidden="true"
                    onChange={handleFileInputChange('file')}
                />
                <Dropdown
                    trigger={
                        <Button
                            className={styles.composerButton}
                            type="button"
                            variant="icon"
                            aria-label={t('messenger.attachFile')}
                            disabled={
                                attachDisabled ||
                                pending.length >= MAX_ATTACHMENTS
                            }
                        >
                            <Paperclip />
                        </Button>
                    }
                >
                    <DropdownItem
                        className={styles.menuDropdownItem}
                        disabled={
                            attachDisabled || pending.length >= MAX_ATTACHMENTS
                        }
                        onClick={() => photoVideoInputRef.current?.click()}
                    >
                        <Image />
                        {t('messenger.attachPhotoOrVideo')}
                    </DropdownItem>

                    <DropdownItem
                        className={styles.menuDropdownItem}
                        disabled={
                            attachDisabled || pending.length >= MAX_ATTACHMENTS
                        }
                        onClick={() => fileInputRef.current?.click()}
                    >
                        <File />
                        {t('messenger.attachFile')}
                    </DropdownItem>
                </Dropdown>
                <div className={styles.composerMain}>
                    {pending.length > 0 ? (
                        <ul
                            className={styles.composerPreviews}
                            aria-label={t('messenger.attachFile')}
                        >
                            {pending.map((item) => (
                                <li
                                    key={item.id}
                                    className={styles.composerPreview}
                                >
                                    {item.previewUrl &&
                                    item.file.type.startsWith('image/') ? (
                                        <img
                                            className={
                                                styles.composerPreviewMedia
                                            }
                                            src={item.previewUrl}
                                            alt={item.file.name}
                                        />
                                    ) : null}
                                    {item.previewUrl &&
                                    item.file.type.startsWith('video/') ? (
                                        <video
                                            className={
                                                styles.composerPreviewMedia
                                            }
                                            src={item.previewUrl}
                                            muted
                                            preload="metadata"
                                            aria-label={item.file.name}
                                        />
                                    ) : null}
                                    {!item.previewUrl ? (
                                        <span
                                            className={
                                                styles.composerPreviewFile
                                            }
                                            title={item.file.name}
                                        >
                                            <File />
                                        </span>
                                    ) : null}
                                    <button
                                        type="button"
                                        className={styles.composerPreviewRemove}
                                        aria-label={t(
                                            'messenger.removeAttachment',
                                        )}
                                        disabled={attachDisabled}
                                        onClick={() => removePending(item.id)}
                                    >
                                        ×
                                    </button>
                                </li>
                            ))}
                        </ul>
                    ) : null}
                    <div className={styles.composerInputContainer}>
                        {replyTo && (
                            <div className={styles.composerReplyToContainer}>
                                <div className={styles.composerReplyTo}>
                                    <span className={styles.composerReplyToName}>
                                        {`${t('messenger.replyTo')} ${replyAuthorName}`}
                                    </span>
                                    <span className={styles.composerReplyToMessage}>
                                        {replyTo.content ||
                                            t('messenger.attachFile')}
                                    </span>
                                </div>
                                <Button
                                    className={styles.composerReplyToButton}
                                    type="button"
                                    variant="icon"
                                    aria-label={t('messenger.replyTo')}
                                >
                                    <Cross />
                                </Button>
                            </div>
                        )}
                        <Input
                            ref={inputRef}
                            className={styles.composerInput}
                            type="text"
                            value={value}
                            onChange={handleChange}
                            placeholder={t('messenger.messagePlaceholder')}
                            aria-label={t('messenger.messagePlaceholder')}
                            disabled={disabled}
                        />
                    </div>
                </div>

                <Button
                    className={styles.composerButton}
                    type="submit"
                    variant="icon"
                    aria-label={t('messenger.send')}
                    disabled={!canSubmit}
                    onMouseDown={(event) => event.preventDefault()}
                >
                    <PaperPlane />
                </Button>
            </div>
        </Form>
    );
});
