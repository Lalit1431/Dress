import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "WebBharari Store Admin",
  description: "WebBharari Merchant Store Admin Portal",
  robots: { index: false, follow: false },
  icons: {
    icon: [
      { url: "/branding/favicon.ico" },
      { url: "/branding/favicon-16.png", sizes: "16x16", type: "image/png" },
      { url: "/branding/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/branding/favicon-48.png", sizes: "48x48", type: "image/png" },
      { url: "/branding/app-icon.svg", type: "image/svg+xml" },
    ],
    shortcut: [{ url: "/branding/favicon.ico" }],
    apple: [{ url: "/branding/favicon-180.png", sizes: "180x180", type: "image/png" }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-[100dvh] bg-[#F8FAFC] font-[family-name:var(--font-admin-sans)] text-[#0F172A] antialiased dark:bg-[#0B1120] dark:text-[#F8FAFC]">
        {children}
      </body>
    </html>
  );
}
