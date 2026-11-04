import { EvidenceView } from "@/components/operations-view";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ investigation_id?: string | string[] }>;
}) {
  const { investigation_id: value } = await searchParams;
  const investigationId = typeof value === "string" ? value : "";
  return <EvidenceView investigationId={investigationId} />;
}
