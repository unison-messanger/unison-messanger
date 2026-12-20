import type { FC } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import type { BottomSheetItem } from '@/entities/bdui';
import { useTranslation } from '@/shared/i18n';
import { MobileBottomNavigation } from '@unison-messanger/ui-kit';
import { isOptionActive } from './utils/isOptionActive';

interface BottomOptionsProps {
    options: BottomSheetItem[];
}

const navigationLabelKeys: Record<string, string | undefined> = {
    '/': 'messenger.chats',
    '/contacts': 'messenger.contacts',
    '/settings': 'messenger.settings',
};

export const BottomOptions: FC<BottomOptionsProps> = ({ options: published }) => {
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const { t } = useTranslation();
    const options = published.length ? published : Object.keys(navigationLabelKeys).map((link): BottomSheetItem => ({
        link,
        label: { value: link, color: { light: '', dark: '' } },
        image: { light: '', dark: '' },
    }));
    const activeIndex = options.findIndex((option) => isOptionActive(pathname, option.link));
    return <MobileBottomNavigation
        label={t('messenger.navigation')}
        items={options.map((option) => {
            const key = navigationLabelKeys[option.link];
            const label = key ? t(key) : undefined;
            return {
                id: option.link,
                href: option.link,
                label: label && label !== key ? label : option.label.value,
                lightIconSrc: option.image.light,
                darkIconSrc: option.image.dark,
                lightLabelColor: option.label.color?.light,
                darkLabelColor: option.label.color?.dark,
            };
        })}
        activeIndex={activeIndex}
        onActiveIndexChange={(index) => {
            const option = options[index];
            if (option && !isOptionActive(pathname, option.link)) navigate(option.link);
        }}
        renderLink={({ href, ...props }) => <Link to={href} {...props} />}
    />;
};
