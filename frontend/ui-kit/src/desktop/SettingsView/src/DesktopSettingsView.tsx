import { useId, type FC, type ReactNode } from 'react';
import { Button } from '../../../common/Button/src';
import { ChevronLeft } from '../../../common/ChevronLeft/src';
import { Text } from '../../../common/Text/src';
import styles from './DesktopSettingsView.module.css';

export interface DesktopSettingsViewProps {
    title: string;
    backLabel: string;
    languageLabel: string;
    languageHint: string;
    languageOptions: { value: string; label: string }[];
    languageChangePending?: boolean;
    languageChangeError?: string;
    extraSections?: ReactNode;
    locale: string;
    onLocaleChange: (locale: string) => void;
    onBack: () => void;
}

export const DesktopSettingsView: FC<DesktopSettingsViewProps> = ({
    title, backLabel, languageLabel, languageHint, languageOptions,
    languageChangePending, languageChangeError, locale, onLocaleChange, onBack, extraSections,
}) => {
    const id = useId();

    return (
        <div className={styles.root}>
            <div className={styles.content}>
                <header className={styles.header}>
                    <Button variant="ghost" onClick={onBack} className={styles.back}>
                        <ChevronLeft width={18} height={18} />
                        <Text>{backLabel}</Text>
                    </Button>
                    <Text as="h1" className={styles.title}>{title}</Text>
                </header>
                <fieldset
                    className={styles.section}
                    aria-describedby={`${id}-hint`}
                    aria-busy={languageChangePending}
                    disabled={languageChangePending}
                >
                    <Text as="legend" className={styles.sectionTitle}>{languageLabel}</Text>
                    <Text as="p" id={`${id}-hint`} className={styles.hint}>{languageHint}</Text>
                    <div className={styles.options}>
                        {languageOptions.map((option) => (
                            <Text as="label" key={option.value} className={styles.option}>
                                <Text>{option.label}</Text>
                                <input
                                    type="radio"
                                    name={`${id}-locale`}
                                    value={option.value}
                                    checked={locale === option.value}
                                    onChange={() => onLocaleChange(option.value)}
                                />
                            </Text>
                        ))}
                    </div>
                    {languageChangeError && (
                        <Text as="p" role="alert" className={styles.hint}>{languageChangeError}</Text>
                    )}
                </fieldset>
                {extraSections}
            </div>
        </div>
    );
};
