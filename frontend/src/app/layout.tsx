import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { Providers } from './providers';
import './globals.css';

const geistSans = Geist({
    variable: '--font-geist-sans',
    subsets: ['latin'],
});

const geistMono = Geist_Mono({
    variable: '--font-geist-mono',
    subsets: ['latin'],
});

export const metadata: Metadata = {
    title: 'Unison',
    description: 'Unison messenger',
    icons: {
        icon: [
            {
                url: '/favicon-light.svg',
                type: 'image/svg+xml',
            },
            {
                url: '/favicon-light.svg',
                media: '(prefers-color-scheme: light)',
                type: 'image/svg+xml',
            },
            {
                url: '/favicon-dark.svg',
                media: '(prefers-color-scheme: dark)',
                type: 'image/svg+xml',
            },
        ],
    },
};

export default function RootLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    return (
        <html lang="ru" className={`${geistSans.variable} ${geistMono.variable}`}>
            <body>
                <Providers>{children}</Providers>
            </body>
        </html> 
    );
}
