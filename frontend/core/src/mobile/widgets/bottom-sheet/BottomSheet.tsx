import type { FC } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import type { BottomSheetItem } from '@/entities/bdui';
import { MobileBottomNavigation } from '@unison-messanger/ui-kit';
import { isOptionActive } from './utils/isOptionActive';

interface BottomOptionsProps {
    options: BottomSheetItem[];
}

export const BottomOptions: FC<BottomOptionsProps> = ({ options }) => {
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const activeIndex = options.findIndex((option) => isOptionActive(pathname, option.link));
    return <MobileBottomNavigation
        items={options.map((option) => ({
            id: option.link,
            href: option.link,
            label: option.label.value,
            lightIconSrc: option.image.light,
            darkIconSrc: option.image.dark,
            lightLabelColor: option.label.color?.light,
            darkLabelColor: option.label.color?.dark,
        }))}
        activeIndex={activeIndex}
        onActiveIndexChange={(index) => {
            const option = options[index];
            if (option && !isOptionActive(pathname, option.link)) navigate(option.link);
        }}
        renderLink={({ href, ...props }) => <Link to={href} {...props} />}
    />;
};
