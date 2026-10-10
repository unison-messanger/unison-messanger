import { useParams } from 'react-router';
import { ChatPane } from '../components/chat-pane';

export function ChatPage() {
    const { chatId } = useParams();

    if (!chatId) {
        return null;
    }

    return <ChatPane chatId={chatId} />;
}
