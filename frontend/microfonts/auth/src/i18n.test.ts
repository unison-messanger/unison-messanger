import { describe, expect, it } from 'vitest';
import { createAuthTranslator } from './i18n';

describe('auth translations', () => {
    it.each(['ru', 'ru-RU', 'RU-ru'])('uses Russian for %s', (locale) => {
        const t = createAuthTranslator(locale);

        expect(t('auth.login')).toBe('Вход');
        expect(t('auth.phoneStepHint')).toBe('Подтвердите код страны и введите номер телефона');
        expect(t('common.nothingFound')).toBe('Ничего не найдено');
    });

    it.each(['en', 'en-US', 'en-GB', 'EN-us'])('uses English for %s', (locale) => {
        const t = createAuthTranslator(locale);

        expect(t('auth.login')).toBe('Login');
        expect(t('auth.phoneStepHint')).toBe('Please confirm your country code and enter your phone number');
        expect(t('common.nothingFound')).toBe('Nothing found');
    });

    it.each(['', 'de', 'fr-FR', 'unknown'])('defaults to Russian for %j', (locale) => {
        const t = createAuthTranslator(locale);

        expect(t('auth.login')).toBe('Вход');
        expect(t('auth.nextStep')).toBe('Далее');
    });

    it('preserves placeholders for the OTP resend countdown', () => {
        expect(createAuthTranslator('ru')('auth.resendCodeIn')).toBe('Отправить повторно через {seconds} с');
        expect(createAuthTranslator('en')('auth.resendCodeIn')).toBe('Resend code in {seconds}s');
    });
});
