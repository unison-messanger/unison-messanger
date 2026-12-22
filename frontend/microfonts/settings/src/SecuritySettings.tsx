import { Button, Input, Text } from '@unison-messanger/ui-kit';
import { useEffect, useId, useState, type FC } from 'react';
import type { SecondFactorSettings, SecuritySettingsActions } from '../../../contracts/settings';
import styles from './SecuritySettings.module.css';
import { SessionSettings } from './SessionSettings';

const text = {
    ru: {
        title: 'Безопасность',
        enabled: 'Двухфакторная аутентификация включена',
        disabled: 'Двухфакторная аутентификация выключена',
        enable: 'Настроить двухфакторную аутентификацию',
        disable: 'Выключить двухфакторную аутентификацию',
        setup: 'Добавьте этот ключ в приложение-аутентификатор. Затем введите шестизначный код из приложения.',
        setupKey: 'Ключ аутентификатора',
        code: 'Код из приложения',
        disableCode: 'Код из приложения или код восстановления',
        confirm: 'Подтвердить',
        cancel: 'Отмена',
        recovery: 'Сохраните коды восстановления в безопасном месте. Каждый код можно использовать один раз.',
        done: 'Готово',
        fingerprint: 'Отпечаток ключа шифрования этого устройства',
        fingerprintError: 'Не удалось определить ключ этого устройства. Отзыв ключей пока недоступен.',
        loadingError: 'Не удалось загрузить параметры двухфакторной аутентификации.',
        loading: 'Загрузка настроек безопасности…',
        error: 'Не удалось выполнить действие. Проверьте код и попробуйте ещё раз.',
    },
    en: {
        title: 'Security',
        enabled: 'Two-factor authentication is on',
        disabled: 'Two-factor authentication is off',
        enable: 'Set up two-factor authentication',
        disable: 'Turn off two-factor authentication',
        setup: 'Add this key to an authenticator app, then enter its six-digit code.',
        setupKey: 'Authenticator key',
        code: 'Authenticator code',
        disableCode: 'Authenticator or recovery code',
        confirm: 'Confirm',
        cancel: 'Cancel',
        recovery: 'Save these recovery codes somewhere safe. Each code can be used once.',
        done: 'Done',
        fingerprint: 'Encryption key fingerprint for this device',
        fingerprintError: 'Could not identify this device’s key. Key revocation is unavailable.',
        loadingError: 'Could not load two-factor authentication settings.',
        loading: 'Loading security settings…',
        error: 'The action failed. Check your code and try again.',
    },
};

export const SecuritySettings: FC<{
    actions: SecuritySettingsActions;
    locale: string;
    onLogout?: () => Promise<void>;
    showSessions?: boolean;
}> = ({ actions, locale, onLogout, showSessions = true }) => {
    const labels = locale.startsWith('ru') ? text.ru : text.en;
    const titleId = useId();
    const inputId = useId();
    const [settings, setSettings] = useState<SecondFactorSettings | null>(null);
    const [fingerprint, setFingerprint] = useState('');
    const [fingerprintFailed, setFingerprintFailed] = useState(false);
    const [code, setCode] = useState('');
    const [disable, setDisable] = useState(false);
    const [pending, setPending] = useState(false);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let active = true;
        void actions.read().then(result => { if (active) setSettings(result); })
            .catch(() => { if (active) setFailed(true); });
        void actions.readFingerprint().then(result => { if (active) setFingerprint(result); })
            .catch(() => { if (active) setFingerprintFailed(true); });
        return () => { active = false; };
    }, [actions]);

    async function manage(action: Parameters<SecuritySettingsActions['manage']>[0], submittedCode?: string) {
        setPending(true);
        setFailed(false);
        try {
            const updated = await actions.manage(action, submittedCode);
            setSettings(updated);
            setDisable(false);
            setCode('');
        } catch {
            setFailed(true);
        } finally {
            setPending(false);
        }
    }

    const setup = Boolean(settings?.setupSecret);
    const valid = (disable ? /^(?:\d{6}|[a-fA-F0-9]{16})$/ : /^\d{6}$/).test(code.trim());

    return (
        <section className={styles.section} aria-labelledby={titleId} aria-busy={pending}>
            <Text as="h2" id={titleId}>{labels.title}</Text>
            <Text as="p" role="status">{settings ? settings.enabled ? labels.enabled : labels.disabled : failed ? '' : labels.loading}</Text>
            {failed && <Text as="p" role="alert">{settings ? labels.error : labels.loadingError}</Text>}
            {settings?.recoveryCodes?.length ? (
                <>
                    <Text as="p">{labels.recovery}</Text>
                    <ul className={styles.codes}>
                        {settings.recoveryCodes.map(value => <li key={value}><Text as="code">{value}</Text></li>)}
                    </ul>
                    <Button onClick={() => setSettings({ enabled: true })}>{labels.done}</Button>
                </>
            ) : settings && (setup || disable) ? (
                <form className={styles.actions} onSubmit={event => {
                    event.preventDefault();
                    if (valid && !pending) void manage(disable ? 'disable' : 'confirm', code.trim());
                }}>
                    {setup && <>
                        <Text as="p">{labels.setup}</Text>
                        <Text as="code" aria-label={labels.setupKey} className={styles.fingerprint}>{settings.setupSecret}</Text>
                    </>}
                    <Text as="label" htmlFor={inputId}>{disable ? labels.disableCode : labels.code}</Text>
                    <Input id={inputId} value={code} onChange={value => { setFailed(false); setCode(value); }}
                        autoFocus aria-invalid={failed} disabled={pending} maxLength={disable ? 16 : 6}
                        inputMode={disable ? 'text' : 'numeric'} autoComplete="one-time-code" />
                    <Button type="submit" disabled={!valid || pending}>{labels.confirm}</Button>
                    <Button variant="ghost" disabled={pending} onClick={() => {
                        setFailed(false);
                        setCode('');
                        setDisable(false);
                        setSettings({ enabled: settings.enabled });
                    }}>{labels.cancel}</Button>
                </form>
            ) : settings && (
                <Button disabled={pending} onClick={() => {
                    if (settings.enabled) setDisable(true);
                    else void manage('start');
                }}>{settings.enabled ? labels.disable : labels.enable}</Button>
            )}
            {fingerprint && <>
                <Text as="p">{labels.fingerprint}</Text>
                <Text as="code" className={styles.fingerprint}>{fingerprint}</Text>
            </>}
            {fingerprintFailed && <Text as="p" role="alert">{labels.fingerprintError}</Text>}
            <SessionSettings actions={actions} fingerprint={fingerprint} locale={locale} onLogout={onLogout} showSessions={showSessions} />
        </section>
    );
};
