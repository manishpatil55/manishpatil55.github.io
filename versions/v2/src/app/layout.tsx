import type { Metadata, Viewport } from 'next';
import { Fira_Code, Inter } from 'next/font/google';
import React from 'react';
import ClientLayout from './ClientLayout';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', preload: false }); // Apple devices use their own font
const firaCode = Fira_Code({ subsets: ['latin'], variable: '--font-fira-code' });

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export const metadata: Metadata = {
    title: 'Manish Patil | Software Engineer',
    description:
        'Manish Patil is a Software Engineer who specializes in building (and occasionally designing) exceptional digital experiences.',
    icons: {
        icon: '/favicon.ico',
    }
};

export default function RootLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <html lang="en" className={`scroll-smooth ${inter.variable} ${firaCode.variable}`} suppressHydrationWarning>
            <body className="bg-navy text-slate antialiased leading-relaxed tracking-wide selection:bg-lightest-navy selection:text-lightest-slate" suppressHydrationWarning>
                <ClientLayout>{children}</ClientLayout>
            </body>
        </html>
    );
}
