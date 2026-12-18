import type { ReactNode } from "react";
import { Header } from "./Header";
import { Footer } from "./Footer";
export function DashboardLayout({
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
