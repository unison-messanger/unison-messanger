import { lazy } from 'react';
import { createBrowserRouter, Navigate } from 'react-router';
import { AuthenticatedLayout } from '@/app/layouts/AuthenticatedLayout';
import { SettingsPage } from '@/app/pages/SettingsPage';
import { AuthPageLayout } from './layouts/AuthPageLayout';
import { HomePage } from './pages/HomePage';
import { MobileLoginPage } from 'auth/mobile';
import { OnboardingPage } from './pages/OnboardingPage';

const MessengerLayout = lazy(() => import('./widgets/messenger-layout/MessengerLayout')
    .then(({ MessengerLayout }) => ({ default: MessengerLayout })));
const ChatPage = lazy(() => import('./pages/ChatPage').then(({ ChatPage }) => ({ default: ChatPage })));
const FriendsSearchPage = lazy(() => import('./pages/FriendsSearchPage')
    .then(({ FriendsSearchPage }) => ({ default: FriendsSearchPage })));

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
