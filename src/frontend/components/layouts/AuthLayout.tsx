import type { ReactNode } from "react";
import { Header } from "./Header";
import { Footer } from "./Footer";
import { SkipLink } from "./SkipLink";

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
      <SkipLink />
      <Header signedIn={signedIn} />
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto max-w-6xl px-5 py-10 outline-none"
      >
        {children}
      </main>
      <Footer />
    </>
  );
}
