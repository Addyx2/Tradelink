import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { Sidebar } from "@/components/sidebar";
import { getSession } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Tradelink",
  description: "Telemetry, eBDL, and EUDR compliance platform for Giants.earth",
};

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const session = await getSession();

  return (
    <html lang="en">
      <body>
        {session ? (
          <div className="min-h-screen bg-slate-50 text-slate-900 lg:grid lg:grid-cols-[260px_1fr]">
            <Sidebar user={session.user} />
            <main className="min-w-0 p-6 lg:p-10">{children}</main>
          </div>
        ) : (
          <main className="min-h-screen p-6 lg:p-10">{children}</main>
        )}
      </body>
    </html>
  );
}
