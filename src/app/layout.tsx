import type { Metadata, Viewport } from "next"
import { Atkinson_Hyperlegible_Next, Bricolage_Grotesque, Red_Hat_Mono } from "next/font/google"
import { PrimeProvider } from "@/components/prime-provider"
import { SiteFooter, SiteHeader } from "@/components/site-chrome"
import { SITE_URL } from "@/lib/site"
import "./globals.css"

const display = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"], weight: ["600", "700", "800"] })
const body = Atkinson_Hyperlegible_Next({ variable: "--font-atkinson", subsets: ["latin"], weight: ["400", "600", "700"] })
const mono = Red_Hat_Mono({ variable: "--font-redhat-mono", subsets: ["latin"], weight: ["400", "500"] })

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Bellpull: text back every missed call and book the job", template: "%s · Bellpull" },
  description: "Missed-call text-back and instant lead reply for trade businesses. Quotes from your price book, checks the address, books a real window, and hands gas, flooding and sewage to a person.",
  openGraph: { type: "website", siteName: "Bellpull", images: [{ url: "/og.png", width: 1200, height: 630 }] },
  twitter: { card: "summary_large_image" },
}

export const viewport: Viewport = { themeColor: "#f6efe4" }

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-US" className={`${display.variable} ${body.variable} ${mono.variable} antialiased`}>
      <body className="flex min-h-dvh flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-sand">Skip to content</a>
        <SiteHeader />
        <PrimeProvider>
          <main id="main" className="flex-1">{children}</main>
        </PrimeProvider>
        <SiteFooter />
      </body>
    </html>
  )
}
