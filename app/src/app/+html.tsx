import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

/**
 * Web-only document shell (used for the web build / static export).
 * Adds SEO metadata and a strict Content-Security-Policy. Native apps are not
 * affected by this file.
 */
const SUPABASE_ORIGIN = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self' ${SUPABASE_ORIGIN} ${SUPABASE_ORIGIN.replace('https://', 'wss://')}`.trim(),
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <meta httpEquiv="Content-Security-Policy" content={CSP} />
        <meta name="referrer" content="strict-origin-when-cross-origin" />
        <title>UMMABot – AI-Powered Mental Health Support | UMMA University</title>
        <meta
          name="description"
          content="UMMABot provides UMMA University students with confidential AI-assisted wellbeing support, mood tracking, guided exercises, mental-health resources and counselling referrals."
        />
        <meta name="keywords" content="UMMA University, student wellbeing, mental health support, counselling, UMMABot" />
        <meta name="theme-color" content="#012A56" />
        <meta property="og:title" content="UMMABot – AI-Powered Mental Health Support" />
        <meta property="og:description" content="Confidential wellbeing support for UMMA University students." />
        <meta property="og:type" content="website" />
        {/* Private, authenticated content must never be indexed. */}
        <meta name="robots" content="noindex, nofollow" />
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: 'body{background-color:#F6F8F9;}' }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
