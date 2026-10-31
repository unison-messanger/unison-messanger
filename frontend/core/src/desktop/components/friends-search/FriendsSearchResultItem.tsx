import { type FC } from 'react';
import { useTranslation } from '@/shared/i18n';
import {
    FriendsSearchResultItem as FriendsSearchResultItemView,
    type FriendsSearchResultItemProps as ViewProps,
} from '@unison-messanger/ui-kit';

type FriendsSearchResultItemProps = Omit<ViewProps, 'openingLabel'>;

export const FriendsSearchResultItem: FC<FriendsSearchResultItemProps> = (props) => {
    const { t } = useTranslation();

    return (
        <FriendsSearchResultItemView
            {...props}
            openingLabel={t('messenger.friendsStartingChat')}
        />
    );
};
