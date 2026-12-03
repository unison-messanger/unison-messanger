import { useId, useState, type FC } from 'react';
import type { Message } from '@/entities/message';
import { useTranslation } from '@/shared/i18n';
import { Button, ChatDialog, Text, TextArea } from '@unison-messanger/ui-kit';

interface EditMessageDialogProps {
    message: Message;
    onSave: (message: Message, text: string) => Promise<void>;
    onClose: () => void;
}

export const EditMessageDialog: FC<EditMessageDialogProps> = ({ message, onSave, onClose }) => {
    const { t } = useTranslation();
    const id = useId();
    const [text, setText] = useState(message.content);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(false);
    const value = text.trim();

    const save = async () => {
        if (!value || saving) return;
        setSaving(true);
        setError(false);
        try {
            await onSave(message, value);
            onClose();
        } catch {
            setSaving(false);
            setError(true);
        }
    };

    return (
        <ChatDialog title={t('messenger.editMessage')} closeLabel={t('common.close')} onClose={onClose}>
            <TextArea id={id} name="message" label={t('messenger.messagePlaceholder')} value={text} onChange={setText} />
            {error ? <Text role="alert">{t('messenger.editMessageFailed')}</Text> : null}
            <Button disabled={saving || !value || value === message.content} onClick={() => { void save(); }}>
                <Text>{t(saving ? 'common.loading' : 'common.save')}</Text>
            </Button>
        </ChatDialog>
    );
};
