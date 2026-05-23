import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'LLM Telemetry',
  description: 'LLM Inference Logging and Ingestion System',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-[#0f0f0f] text-[#f0f0f0] antialiased">{children}</body>
    </html>
  );
}
