import type { Metadata } from "next";
import { Geist_Mono, Poppins } from "next/font/google";
import { ThemeProvider } from "next-themes";
import "./globals.css";
import { ModalRoot } from "@/shared/components/organisms/Modal";
import { ToastRegion } from "@/shared/components/organisms/ToastRegion/ToastRegion";
import { I18nProvider } from "@/context/i18n.context";
import QueryProvider from "@/shared/providers/QueryProvider";
import { ClientErrorMonitor } from "@/shared/components/providers/ClientErrorMonitor";
import { ClientPortal } from "@/shared/components/providers/ClientPortal";

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800", "900"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Socius — Gestión Comercial, Inventario y Sucursales",
    template: "%s | Socius",
  },
  description:
    "Socius administra inventario en tiempo real, Kardex, punto de venta (POS), caja multimoneda, clientes, ventas y control de sucursales en una plataforma ágil y centralizada.",
  // File conventions (favicon.ico / icon.png / apple-icon.png) already emit
  // the tags; the explicit map pins them for crawlers that ignore files.
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon.png", sizes: "192x192", type: "image/png" },
      { url: "/favicon.ico", sizes: "32x32" },
    ],
    apple: "/apple-icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="notranslate" translate="no" suppressHydrationWarning>
      <head>
        <meta name="google" content="notranslate" />
      </head>
      <body
        className={`${poppins.variable} ${geistMono.variable} antialiased`}
        suppressHydrationWarning
      >
        <ThemeProvider
          attribute="data-theme"
          defaultTheme="light"
          enableSystem={false}
          disableTransitionOnChange
        >
          <ClientErrorMonitor>
            <I18nProvider>
              <QueryProvider>
                {children}
                {/* ModalRoot/ToastRegion used to be plain siblings of
                    {children} in this parent: every route navigation commit
                    reconciled the route swap AND the modal/toast slots in one
                    host-ops list (sibling anchors shared with {children}).
                    Portaling them into document.body puts them in their own
                    React container, so a navigation commit can never
                    insertBefore against a modal/toast anchor — and vice versa. */}
                <ClientPortal>
                  <ModalRoot />
                  <ToastRegion />
                </ClientPortal>
              </QueryProvider>
            </I18nProvider>
          </ClientErrorMonitor>
        </ThemeProvider>
      </body>
    </html>
  );
}



