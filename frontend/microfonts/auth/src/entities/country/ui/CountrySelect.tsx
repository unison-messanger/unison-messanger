import { Select, type SelectOption } from '@unison-messanger/ui-kit';
import type { AuthPhoneStepLayout } from '../../../../../../contracts/auth';
import { getCountryFlag } from '../lib/getCountryFlag';
import { countries } from '../model/countries';
import { useMemo, type FC } from 'react';

interface CountrySelectProps {
    layout: AuthPhoneStepLayout['countrySelect'];
    locale: string;
    value: string;
    onChange: (value: string) => void;
}

export const CountrySelect: FC<CountrySelectProps> = ({ layout, locale, value, onChange }) => {
    const countryOptions = useMemo<SelectOption[]>(() => {
        let names: Intl.DisplayNames | undefined;
        try {
            names = new Intl.DisplayNames(locale, { type: 'region' });
        } catch {
            // Country codes keep selection usable when display names are unavailable.
        }

        return countries.map(({ code, dialCode }) => ({
            value: code,
            label: names?.of(code) ?? code,
            icon: getCountryFlag(code),
            meta: `+${dialCode}`,
        }));
    }, [locale]);

    return (
        <Select
            options={countryOptions}
            value={value}
            onChange={onChange}
            name={layout.key}
            label={layout.searchPlaceholder}
            emptyMessage={layout.emptyMessage}
            openListLabel={layout.openLabel}
            closeListLabel={layout.closeLabel}
        />
    );
};
