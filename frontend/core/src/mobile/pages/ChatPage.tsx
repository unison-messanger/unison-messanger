import { useRef, type FC } from 'react';
import { useParams } from 'react-router';
import { ChatPane } from '../components/chat-pane';

export const ChatPage: FC = () => {
    const { chatId } = useParams();
    const heldChatIdRef = useRef(chatId);

    if (chatId) {
        heldChatIdRef.current = chatId;
    }

    const resolvedChatId = chatId ?? heldChatIdRef.current;

    if (!resolvedChatId) {
        return null;
    }

    return <ChatPane key={resolvedChatId} chatId={resolvedChatId} />;
}
