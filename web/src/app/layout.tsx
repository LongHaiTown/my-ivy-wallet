import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "My Ivy Wallet — Quản lý tài chính cá nhân",
  description: "Web Dashboard đồng bộ với Ivy Wallet Android qua Supabase",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className="dark">
      <body className="font-sans bg-slate-950 text-slate-100 antialiased">
        {children}
      </body>
    </html>
  );
}
