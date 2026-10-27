import { useParams } from 'react-router';
import { ChatPane } from '../components/chat-pane';
import { type FC } from 'react';

export const ChatPage: FC = () => {
    const { chatId } = useParams();

    if (!chatId) {
        return null;
    }

    return <ChatPane chatId={chatId} />;
}
