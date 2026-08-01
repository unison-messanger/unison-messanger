'use client';

import { use } from 'react';
import { ChatPane } from '@/features/chat-pane';

export default function ChatPage({
    params,
}: {
    params: Promise<{ chatId: string }>;
}) {
    const { chatId } = use(params);

    return <ChatPane chatId={chatId} />;
}
