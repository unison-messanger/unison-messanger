import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState, type ChangeEvent } from 'react';
import { Button } from '../../../common/Button/src';
import { Dropdown } from '../../../common/Dropdown/src';
import { DropdownItem } from '../../../common/DropdownItem/src';
import { FileAccept, PhotoOrVideoAccept } from '../../../common/FileUploader/src';
import { Form } from '../../../common/Form/src';
import { Input } from '../../../common/Input/src';
import { Cross } from '../../../common/Cross/src';
import { File } from '../../../common/File/src';
import { Image } from '../../../common/Image/src';
import { Paperclip } from '../../../common/Paperclip/src';
import { PaperPlane } from '../../../common/PaperPlane/src';
import { Text } from '../../../common/Text/src';
import styles from './DesktopMessageComposer.module.css';

export interface DesktopMessageComposerLabels {
    attachFile: string;
    attachPhotoOrVideo: string;
    removeAttachment: string;
    replyTo: string;
    messagePlaceholder: string;
    send: string;
}

const TYPING_IDLE_MS = 5000;
const MAX_ATTACHMENTS = 10;

export type DesktopComposerAttachMode = 'photo_or_video' | 'file';

export type DesktopComposerAttachment = {
    file: File;
    mode: DesktopComposerAttachMode;
};

export type DesktopMessageComposerHandle = {
    focus: () => void;
};

type PendingAttachment = DesktopComposerAttachment & {
    id: string;
    previewUrl: string | null;
};

export interface DesktopMessageComposerProps {
    disabled?: boolean;
    onSend: (text: string, attachments: DesktopComposerAttachment[]) => Promise<void>;
    onTypingChange?: (isTyping: boolean) => void;
    replyTo?: { authorLabel: string; content: string };
    onReplyClear?: () => void;
    labels: DesktopMessageComposerLabels;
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

export const DesktopMessageComposer = forwardRef<
    DesktopMessageComposerHandle,
    DesktopMessageComposerProps
>(function DesktopMessageComposer(
    { disabled, onSend, onTypingChange, replyTo, onReplyClear, labels },
    ref,
) {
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

    useImperativeHandle(ref, () => ({
        focus: () => {
            inputRef.current?.focus();
        },
    }));

    const clearIdleTimer = useCallback(() => {
        if (idleTimerRef.current) {
            clearTimeout(idleTimerRef.current);
            idleTimerRef.current = null;
        }
    }, []);

    const setTyping = useCallback((isTyping: boolean) => {
        if (wasTypingRef.current === isTyping) {
            return;
        }
        wasTypingRef.current = isTyping;
        onTypingChangeRef.current?.(isTyping);
    }, []);

    const stopTyping = useCallback(() => {
        clearIdleTimer();
        setTyping(false);
    }, [clearIdleTimer, setTyping]);

    useEffect(
        () => () => {
            stopTyping();
            pendingRef.current.forEach((item) =>
                revokePreviewUrl(item.previewUrl),
            );
        },
        [stopTyping],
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

    const addFiles = (files: File[], mode: DesktopComposerAttachMode) => {
        if (disabled || sending) {
            return;
        }

        setPending((prev) => {
            const room = MAX_ATTACHMENTS - prev.length;
            if (room <= 0) {
                return prev;
            }

            const next = files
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
        (mode: DesktopComposerAttachMode) =>
        (event: ChangeEvent<HTMLInputElement>) => {
            const files = Array.from(event.target.files ?? []);
            if (files.length > 0) {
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
            data-message-composer=""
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
                    .catch(() => undefined)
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
                            aria-label={labels.attachFile}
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
                        <Text>{labels.attachPhotoOrVideo}</Text>
                    </DropdownItem>

                    <DropdownItem
                        className={styles.menuDropdownItem}
                        disabled={
                            attachDisabled || pending.length >= MAX_ATTACHMENTS
                        }
                        onClick={() => fileInputRef.current?.click()}
                    >
                        <File />
                        <Text>{labels.attachFile}</Text>
                    </DropdownItem>
                </Dropdown>
                <div className={styles.composerMain}>
                    {pending.length > 0 ? (
                        <ul
                            className={styles.composerPreviews}
                            aria-label={labels.attachFile}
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
                                        aria-label={`${labels.removeAttachment} · ${item.file.name}`}
                                        disabled={attachDisabled}
                                        onClick={() => removePending(item.id)}
                                    >
                                        <Text aria-hidden="true">×</Text>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    ) : null}
                    <div className={styles.composerInputContainer}>
                        {replyTo && (
                            <div className={styles.composerReplyToContainer}>
                                <div className={styles.composerReplyTo}>
                                    <Text rows={1} className={styles.composerReplyToName}>
                                        {replyTo.authorLabel}
                                    </Text>
                                    <Text rows={1} className={styles.composerReplyToMessage}>
                                        {replyTo.content ||
                                            labels.attachFile}
                                    </Text>
                                </div>
                                <Button
                                    className={styles.composerReplyToButton}
                                    type="button"
                                    variant="icon"
                                    aria-label={labels.replyTo}
                                    onClick={onReplyClear}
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
                            placeholder={labels.messagePlaceholder}
                            aria-label={labels.messagePlaceholder}
                            disabled={disabled}
                        />
                    </div>
                </div>

                <Button
                    className={styles.composerButton}
                    type="submit"
                    variant="icon"
                    aria-label={labels.send}
                    disabled={!canSubmit}
                    onMouseDown={(event) => event.preventDefault()}
                >
                    <PaperPlane />
                </Button>
            </div>
        </Form>
    );
});
