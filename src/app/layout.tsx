import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { ClerkProvider } from "@clerk/nextjs";
import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import { cookies } from "next/headers";
import LenisProvider from "@/components/providers/LenisProvider";
import MarketingApplier from "@/components/providers/MarketingApplier";
import NavBar from "@/components/NavBar";
import StripeProvider from "@/components/StripeProvider";
import { getSiteSettings } from "@/lib/siteSettings";
import SiteContentProvider from "@/components/providers/SiteContentProvider";
import SalesChat from "@/components/SalesChat";
import { chatbotEnabled } from "@/lib/chatbot";
import "./globals.css";
import "@/styles/cart.css";
import "@/styles/order-confirmation.css";
import "@/styles/tutorial.css";
import "@/styles/worker-activity.css";
import "@/styles/supervisor-dashboard.css";
import "@/styles/product-generation.css";
import "@/styles/admin-dashboard.css";
import "@/styles/admin-reports.css";
import "@/styles/admin-rotation.css";
import "@/styles/marketing-editor.css";
import "@/styles/featured-collection.css";
import "@/styles/why-makay.css";
import "@/styles/testimonials.css";
import "@/styles/how-it-works.css";
import "@/styles/categories.css";
import "@/styles/newsletter.css";
import "@/styles/footer.css";
import "@/styles/profile.css";
import "@/styles/member.css";
import "@/styles/seller.css";
import "@/styles/location-switcher.css";
import "@/styles/theme-editor.css";
import "@/styles/chatbot.css";

// Self-hosted (latin subset, variable weight) so the build doesn't depend on
// fetching from Google Fonts, which broke next/font/google builds on CI.
const playfairDisplay = localFont({
  src: "./fonts/playfair-display-latin.woff2",
  variable: "--font-playfair-display",
  weight: "400 900",
});

const montserrat = localFont({
  src: "./fonts/montserrat-latin.woff2",
  variable: "--font-montserrat",
  weight: "100 900",
});

export const metadata: Metadata = {
  title: "Makay Store",
  description: "Makay - Tu refugio de conexión",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const locale: 'en' | 'es' = cookieStore.get('NEXT_LOCALE')?.value === 'es' ? 'es' : 'en';
  const messages = await getMessages({ locale });
  const siteSettings = await getSiteSettings();

  return (
    <html
      lang={locale}
      className={`${playfairDisplay.variable} ${montserrat.variable} antialiased`}
    >
      <body className="min-h-screen">
        <ClerkProvider>
          <NextIntlClientProvider locale={locale} messages={messages}>
            <SiteContentProvider initial={siteSettings} locale={locale}>
              <MarketingApplier />
              <NavBar />
              <LenisProvider>{children}</LenisProvider>
              {chatbotEnabled() && <SalesChat />}
            </SiteContentProvider>
          </NextIntlClientProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
