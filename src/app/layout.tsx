import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const geistSans = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
  weight: "100 900",
});
const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff",
  variable: "--font-geist-mono",
  weight: "100 900",
});

import { QueryProvider } from "@/components/providers/query-provider";

export const metadata: Metadata = {
  title: "Business Platform F&B - Nền tảng Quản lý Đa ngành",
  description: "Hệ thống quản lý bán hàng, bếp KDS và vận hành F&B đa chi nhánh",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi">
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased font-sans bg-slate-50 text-slate-900 min-h-screen`}>
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}
