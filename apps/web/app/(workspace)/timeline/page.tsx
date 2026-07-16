import { TimelineView } from "@/components/operations-view";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ entity_id?: string | string[] }>;
}) {
  const { entity_id: value } = await searchParams;
  const entityId = typeof value === "string" ? value : "";
  return <TimelineView entityId={entityId} />;
}
