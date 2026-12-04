import type { Metadata } from 'next';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-sans/700.css';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/ibm-plex-mono/600.css';
import './globals.css';
import { LanguageProvider } from '@/i18n/LanguageProvider';

export const metadata: Metadata = {
  title: 'إطار | Ittar — UBMA PUI R2 Pédagogie',
  description:
    'منصة إطار للتنسيق البيداغوجي الذكي، منع تعارض الجداول، الحضور بالرمز الموقّت، وحماية الموارد في جامعة باجي مختار - عنابة.',
  manifest: '/manifest.json',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="rtl" data-lang="ar" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-[#FBFBFD] text-[#1D1D1F] selection:bg-[#EAF6EE] selection:text-[#00752E]">
        <LanguageProvider>{children}</LanguageProvider>
      </body>
    </html>
  );
}
