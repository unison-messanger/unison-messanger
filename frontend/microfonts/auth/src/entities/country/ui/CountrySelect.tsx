import { Select, type SelectOption } from '@unison-messanger/ui-kit';
import { useAuthRuntime } from '../../../runtime';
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
    value: string;
    onChange: (value: string) => void;
}

export const CountrySelect: FC<CountrySelectProps> = ({ value, onChange }) => {
    const { t } = useAuthRuntime();

    return (
        <Select
            options={countryOptions}
            value={value}
            onChange={onChange}
            label={t('auth.searchCountry')}
            emptyMessage={t('common.nothingFound')}
            openListLabel={t('common.openList')}
            closeListLabel={t('common.closeList')}
        />
    );
};
