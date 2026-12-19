import { notFound } from "next/navigation";
import { SectionPlaceholder } from "@/frontend/components/common/SectionPlaceholder";
import { plannedSections } from "@/frontend/lib/navigation";

// Navigation entries whose modules arrive in later goals.
export default async function Page({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  if (!Object.hasOwn(plannedSections, section)) notFound();
  return <SectionPlaceholder section={plannedSections[section]} />;
}
