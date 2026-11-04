import { ReportsView } from "@/components/operations-view";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ investigation_id?: string | string[] }>;
}) {
  const { investigation_id: value } = await searchParams;
  const investigationId = typeof value === "string" ? value : "";
  return <ReportsView investigationId={investigationId} />;
}
