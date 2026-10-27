export type AppTarget = 'desktop' | 'mobile';

export const APP_TARGET = (process.env.APP_TARGET === 'mobile' ? 'mobile' : 'desktop') as AppTarget;

export const isMobileApp = process.env.APP_TARGET === 'mobile';
export const isDesktopApp = process.env.APP_TARGET !== 'mobile';
