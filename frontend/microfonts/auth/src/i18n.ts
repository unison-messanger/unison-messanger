const ru = {
    'common.nothingFound': 'Ничего не найдено',
    'common.openList': 'Открыть список',
    'common.closeList': 'Закрыть список',
    'auth.login': 'Вход',
    'auth.loading': 'Загрузка формы входа…',
    'auth.nextStep': 'Далее',
    'auth.searchCountry': 'Поиск страны',
    'auth.phone': 'Ваш номер телефона',
    'auth.phonePlaceholder': 'Введите ваш номер телефона',
    'auth.phoneStepHint': 'Подтвердите код страны и введите номер телефона',
    'auth.codeStepHint': 'Введите код из сообщения, отправленного на ваш номер',
    'auth.verificationCode': 'Код подтверждения',
    'auth.editPhone': 'Изменить номер',
    'auth.resendCode': 'Отправить повторно',
    'auth.resendCodeIn': 'Отправить повторно через {seconds} с',
    'auth.sendCodeError': 'Не удалось отправить код. Попробуйте ещё раз',
    'auth.invalidCode': 'Неверный или просроченный код',
    'auth.invalidPhone': 'Проверьте номер телефона',
    'auth.networkError': 'Нет соединения с сервером',
    'auth.verifyError': 'Не удалось подтвердить код. Попробуйте ещё раз',
    'auth.otpRateLimited': 'Код можно запросить раз в минуту. Подождите и попробуйте снова',
    'auth.logout': 'Выйти',
} as const;

export type AuthTranslationKey = keyof typeof ru;

const en: Record<AuthTranslationKey, string> = {
    'common.nothingFound': 'Nothing found',
    'common.openList': 'Open list',
    'common.closeList': 'Close list',
    'auth.login': 'Login',
    'auth.loading': 'Loading sign-in form…',
    'auth.nextStep': 'Next',
    'auth.searchCountry': 'Search country',
    'auth.phone': 'Your phone number',
    'auth.phonePlaceholder': 'Enter your phone number',
    'auth.phoneStepHint': 'Please confirm your country code and enter your phone number',
    'auth.codeStepHint': 'Enter the code from the message sent to your phone',
    'auth.verificationCode': 'Verification code',
    'auth.editPhone': 'Edit phone number',
    'auth.resendCode': 'Resend code',
    'auth.resendCodeIn': 'Resend code in {seconds}s',
    'auth.sendCodeError': 'Could not send the code. Please try again',
    'auth.invalidCode': 'Invalid or expired code',
    'auth.invalidPhone': 'Check your phone number',
    'auth.networkError': 'No connection to the server',
    'auth.verifyError': 'Could not verify the code. Please try again',
    'auth.otpRateLimited': 'You can request a code once per minute. Please wait and try again',
    'auth.logout': 'Log out',
};

export function resolveAuthLanguage(locale: string): 'en' | 'ru' {
    const language = locale.trim().toLowerCase().split(/[-_]/)[0];
    return language === 'en' ? 'en' : 'ru';
}

export function createAuthTranslator(locale: string): (key: AuthTranslationKey) => string {
    const dictionary = resolveAuthLanguage(locale) === 'en' ? en : ru;

    return (key) => dictionary[key];
}
