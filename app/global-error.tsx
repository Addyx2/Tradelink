"use client";

import "./globals.css";
import ErrorPage from "./error";

// Shown when the root layout itself fails, for example while loading the session.
export default function GlobalError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <main className="p-6 lg:p-10">
          <ErrorPage {...props} />
        </main>
      </body>
    </html>
  );
}
