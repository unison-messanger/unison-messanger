declare module 'auth/client' {
    export const AUTH_CONTRACT_VERSION: import('../../contracts/auth').AuthClientModule['AUTH_CONTRACT_VERSION'];
    export const createAuthClient: import('../../contracts/auth').AuthClientModule['createAuthClient'];
    export const clearAccessToken: import('../../contracts/auth').AuthClientModule['clearAccessToken'];
    export const getAccessToken: import('../../contracts/auth').AuthClientModule['getAccessToken'];
    export const getAccessTokenServerSnapshot: import('../../contracts/auth').AuthClientModule['getAccessTokenServerSnapshot'];
    export const getAccessTokenSnapshot: import('../../contracts/auth').AuthClientModule['getAccessTokenSnapshot'];
    export const setAccessToken: import('../../contracts/auth').AuthClientModule['setAccessToken'];
    export const subscribeAccessToken: import('../../contracts/auth').AuthClientModule['subscribeAccessToken'];
}

declare module 'auth/runtime' {
    export const AuthProvider: import('../../contracts/auth').AuthRuntimeModule['AuthProvider'];
    export type AuthRuntime = import('../../contracts/auth').AuthRuntime;
}

declare module 'auth/desktop' {
    export const DesktopLoginPage: import('react').FC;
    export const DesktopLoginForm: import('react').FC;
}

declare module 'auth/mobile' {
    export const MobileLoginPage: import('react').FC;
    export const MobileLoginForm: import('react').FC;
}

declare module 'settings/desktop' {
    export const SETTINGS_CONTRACT_VERSION: import('../../contracts/settings').SettingsDesktopModule['SETTINGS_CONTRACT_VERSION'];
    export const DesktopSettingsPage: import('../../contracts/settings').SettingsDesktopModule['DesktopSettingsPage'];
}

declare module 'settings/mobile' {
    export const SETTINGS_CONTRACT_VERSION: import('../../contracts/settings').SettingsMobileModule['SETTINGS_CONTRACT_VERSION'];
    export const MobileSettingsPage: import('../../contracts/settings').SettingsMobileModule['MobileSettingsPage'];
}
