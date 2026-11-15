import { Select, type SelectOption } from '@unison-messanger/ui-kit';
import type { AuthPhoneStepLayout } from '../../../../../../contracts/auth';
import { getCountryFlag } from '../lib/getCountryFlag';
import { countries } from '../model/countries';
import { type FC } from 'react';

const countryOptions: SelectOption[] = countries.map((country) => ({
    value: country.code,
    label: country.name,
    icon: getCountryFlag(country.code),
    meta: `+${country.dialCode}`,
}));

interface CountrySelectProps {
    layout: AuthPhoneStepLayout['countrySelect'];
    value: string;
    onChange: (value: string) => void;
}

export const CountrySelect: FC<CountrySelectProps> = ({ layout, value, onChange }) => {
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
