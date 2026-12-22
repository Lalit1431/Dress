import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "WebBharari Super Admin",
  description: "WebBharari Multi-Tenant SaaS Control Plane",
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
      <body className="min-h-screen bg-[#F8FAFC] text-[#0F172A] antialiased dark:bg-[#0B1220] dark:text-[#F8FAFC]">
        {children}
      </body>
    </html>
  );
}
