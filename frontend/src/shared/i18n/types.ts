import type { en } from './dictionaries/en';

export type Dictionary = {
    [K in keyof typeof en]: {
        [P in keyof (typeof en)[K]]: string;
    };
};

export type TranslationKey =
    | 'common.nothingFound'
    | 'common.openList'
    | 'common.closeList'
    | 'auth.login'
    | 'auth.nextStep'
    | 'auth.searchCountry'
    | 'settings.language'
    | 'auth.phone'
    | 'auth.phonePlaceholder'
    | 'auth.phoneStepHint'
    | 'auth.codeStepHint'
    | 'auth.verificationCode'
    | 'auth.editPhone'
    | 'auth.sendCodeError'
    | 'auth.invalidCode'
    | 'auth.invalidPhone'
    | 'auth.networkError'
    | 'auth.verifyError'
    | 'auth.logout'
    | 'onboarding.hint'
    | 'onboarding.firstName'
    | 'onboarding.lastName'
    | 'onboarding.username'
    | 'onboarding.bio'
    | 'onboarding.chooseAvatar'
    | 'onboarding.removeAvatar'
    | 'onboarding.continue'
    | 'onboarding.saveError'
    | 'onboarding.usernameTaken'
    | 'onboarding.invalidProfile';
