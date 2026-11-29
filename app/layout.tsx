import type { Metadata, Viewport } from 'next';
import './globals.css';
import { LenisProvider } from '@/components/lorenzo/LenisProvider';
import { GrainOverlay } from '@/components/lorenzo/GrainOverlay';
import { ReticleCursor } from '@/components/lorenzo/ReticleCursor';
import { AudioSimulatorProvider } from '@/components/lorenzo/AudioSimulatorContext';
import { CommandPalette } from '@/components/lorenzo/CommandPalette';

export const metadata: Metadata = {
  title: 'BarrierLens · Order in the DOM',
  description: 'Autonomous Agentic Web Accessibility Verification & Automated Code Remediation. Prove what traps them. Fix it before production ships.',
  keywords: ['accessibility', 'WCAG 2.2', 'EAA 2025', 'ADA compliance', 'AI agents', 'code remediation', 'Tarjan SCC'],
};

export const viewport: Viewport = {
  themeColor: '#070707',
  colorScheme: 'dark',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark bg-[#070707]">
      <head />
      <body className="bg-nero text-avorio font-sans selection:bg-avorio selection:text-nero">
        <AudioSimulatorProvider>
          <LenisProvider>
            <GrainOverlay />
            <ReticleCursor />
            <CommandPalette />
            {children}
          </LenisProvider>
        </AudioSimulatorProvider>
      </body>
    </html>
  );
}
