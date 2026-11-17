import type { Translations } from '../../../../../contracts/tanker';
import type { TranslationKey } from '../types';

export function createTranslator(messages: Translations) {
    return (key: TranslationKey) => Object.prototype.hasOwnProperty.call(messages, key) ? messages[key] : key;
}
