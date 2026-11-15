import { createBrowserRouter, Navigate } from 'react-router';
import { AuthenticatedLayout } from '@/app/layouts/AuthenticatedLayout';
import { AuthPageLayout } from './layouts/AuthPageLayout';
import { MessengerLayout } from './widgets/messenger-layout';
import { ChatPage } from './pages/ChatPage';
import { FriendsSearchPage } from './pages/FriendsSearchPage';
import { HomePage } from './pages/HomePage';
import { MobileLoginPage } from 'auth/mobile';
import { OnboardingPage } from './pages/OnboardingPage';
import { SettingsPage } from './pages/SettingsPage';

export const router = createBrowserRouter([
    {
        element: <AuthPageLayout />,
        children: [
            { path: '/login', element: <MobileLoginPage /> },
            { path: '/onboarding', element: <OnboardingPage /> },
        ],
    },
    {
        element: <AuthenticatedLayout Layout={MessengerLayout} />,
        children: [
            { path: '/', element: <HomePage /> },
            { path: '/contacts', element: <HomePage /> },
            { path: '/calls', element: <HomePage /> },
            { path: '/chats/:chatId', element: <ChatPage /> },
            { path: '/friends/search', element: <FriendsSearchPage /> },
            { path: '/settings', element: <SettingsPage /> },
        ],
    },
    { path: '*', element: <Navigate to="/" replace /> },
]);
