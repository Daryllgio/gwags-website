import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Source_Serif_4 } from "next/font/google";
import "../globals.css";
import { LOCALES, isLocale, type Locale } from "@/lib/i18n";
import { LangProvider } from "@/lib/useLang";

const sourceSerif4 = Source_Serif_4({
  subsets: ["latin"],
  weight: ["600", "700"],
  display: "swap",
  variable: "--font-heading-serif",
});

const META: Record<Locale, { title: string; description: string }> = {
  en: {
    title: "Gwags Global Impact Institution",
    description: "Empowering communities worldwide through education, health, and youth development.",
  },
  fr: {
    title: "Gwags Global Impact Institution",
    description: "Renforcer les communautés à travers le monde par l'éducation, la santé et le développement de la jeunesse.",
  },
};

// Both languages are prerendered: /about (English) and /fr/about (French).
export function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }));
}

export function generateMetadata({ params }: { params: { lang: string } }): Metadata {
  const lang: Locale = isLocale(params.lang) ? params.lang : "en";
  return {
    ...META[lang],
    icons: {
      icon: [
        { url: "/favicon.svg", type: "image/svg+xml" },
        { url: "/favicon-96x96.png", sizes: "96x96", type: "image/png" },
      ],
      apple: [
        { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
      ],
    },
    manifest: "/site.webmanifest",
  };
}

export default function RootLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: { lang: string };
}>) {
  if (!isLocale(params.lang)) notFound();
  return (
    <html lang={params.lang} className={sourceSerif4.variable} style={{ margin: 0, padding: 0, width: '100%', overflowX: 'hidden' }}>
      <body style={{ margin: 0, padding: 0, width: '100%', overflowX: 'hidden' }}>
        <LangProvider lang={params.lang}>{children}</LangProvider>
      </body>
    </html>
  );
}
