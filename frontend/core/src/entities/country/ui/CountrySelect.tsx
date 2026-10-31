import { Select, type SelectOption } from '@unison-messanger/ui-kit';
import { useTranslation } from '@/shared/i18n';
import { getCountryFlag } from '@/entities/country/lib/getCountryFlag';
import { countries } from '@/entities/country/model/countries';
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
    const { t } = useTranslation();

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
