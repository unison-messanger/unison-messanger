import { Button, Input, Text } from '@unison-messanger/ui-kit';
import { useId, useState, type FC } from 'react';

const ru = {
    label: 'Код из приложения или код восстановления',
    confirm: 'Подтвердить',
    back: 'Вернуться к коду из СМС',
};
const en = {
    label: 'Authenticator or recovery code',
    confirm: 'Verify',
    back: 'Return to SMS verification',
};

interface SecondFactorFormProps {
    locale: string;
    pending: boolean;
    error?: string | null;
    onSubmit: (code: string) => Promise<void>;
    onBack: () => void;
}

export const SecondFactorForm: FC<SecondFactorFormProps> = ({ locale, pending, error, onSubmit, onBack }) => {
    const [code, setCode] = useState('');
    const codeId = useId();
    const labels = locale.startsWith('ru') ? ru : en;
    const value = code.trim();
    const valid = /^(?:\d{6}|[a-fA-F0-9]{16})$/.test(value);
    return (
        <form onSubmit={event => { event.preventDefault(); if (valid && !pending) void onSubmit(value); }}>
            <Text as="label" htmlFor={codeId}>{labels.label}</Text>
            <Input id={codeId} value={code} onChange={setCode} autoComplete="one-time-code" maxLength={16} disabled={pending} autoFocus />
            {error && <Text as="p" role="alert">{error}</Text>}
            <Button type="submit" disabled={!valid || pending}>{labels.confirm}</Button>
            <Button variant="ghost" disabled={pending} onClick={onBack}>{labels.back}</Button>
        </form>
    );
};
