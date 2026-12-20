import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "WebBharari Store Admin",
  description: "WebBharari Merchant Store Admin Portal",
  robots: { index: false, follow: false },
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
