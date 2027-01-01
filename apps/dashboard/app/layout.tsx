import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import TanstackProvider from '@/providers/TanstackProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';
import { COLOR_SCHEME, DEFAULT_THEME, THEME_STORAGE_KEY } from '@/lib/theme';
import { ConfirmProvider } from '@/providers/ConfirmProvider';
import { HideOldSession } from '@/components/auth/hide-old-session';
import { ImpersonationBanner } from '@/components/admin/impersonation-banner';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import '../styles/globals.css';
import '../styles/motion/buttons.css';
import '../styles/motion/cards.css';
import '../styles/motion/enter.css';
import { Geist, Geist_Mono } from 'next/font/google';
import { cn } from '@/lib/utils';

const geist = Geist({ subsets: ['latin'], variable: '--font-geist-sans' });
const geistMono = Geist_Mono({ subsets: ['latin'], variable: '--font-geist-mono' });

export const metadata: Metadata = {
  title: 'MockFlow - Collaborative API Mock Server',
  description: 'Design, document, and deploy mock REST APIs with realistic data generation',
};

// Runs before paint to set the theme class, preventing a light/dark flash.
const themeInitScript = `(function(){try{var t=localStorage.getItem('${THEME_STORAGE_KEY}')||'${DEFAULT_THEME}';var d=t==='dark'||(t==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);var r=document.documentElement;r.classList.toggle('dark',d);r.style.colorScheme=d?'${COLOR_SCHEME.dark}':'${COLOR_SCHEME.light}';}catch(e){}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={cn('font-sans', geist.variable, geistMono.variable)}
      suppressHydrationWarning
    >
      <head>
        {/* There is a dark theme here already: Dark Reader leaves pages with this tag alone. */}
        <meta name="darkreader-lock" />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        <HideOldSession />
        <ThemeProvider>
          <TanstackProvider>
            <TooltipProvider>
              <Toaster>
                <ConfirmProvider>
                  {/* Renders nothing unless an impersonation session is active.
                    Mounted at the root so the exit affordance is available on
                    every page the impersonated session can land on (incl. onboarding). */}
                  <ImpersonationBanner />
                  {children}
                </ConfirmProvider>
              </Toaster>
            </TooltipProvider>
          </TanstackProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
