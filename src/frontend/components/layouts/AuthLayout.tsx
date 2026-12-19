import type { ReactNode } from "react";
import { Header } from "./Header";
import { Footer } from "./Footer";

// Simple chrome for sign-in and recovery pages.
export function AuthLayout({
  children,
  signedIn,
}: {
  children: ReactNode;
  signedIn: boolean;
}) {
  return (
    <>
      <Header signedIn={signedIn} />
      <main className="mx-auto max-w-6xl px-5 py-10">{children}</main>
      <Footer />
    </>
  );
}
