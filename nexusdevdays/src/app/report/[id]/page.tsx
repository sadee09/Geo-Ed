import { notFound } from "next/navigation";

import { getRecommendationsPayload } from "@/lib/districts";
import ParishReport from "@/components/ParishReport";

export const dynamic = "force-static";

export async function generateStaticParams() {
  const payload = await getRecommendationsPayload();
  return payload.recommendations.map((r) => ({ id: r.id }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const payload = await getRecommendationsPayload();
  const rec = payload.recommendations.find((r) => r.id === id);
  return {
    title: rec
      ? `${rec.parish ?? rec.districtName} — New School Investment Report`
      : "Parish Report",
  };
}

export default async function ReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const payload = await getRecommendationsPayload();
  const all = payload.recommendations;
  const rec = all.find((r) => r.id === id);
  if (!rec) notFound();

  // Statewide context for the report (rank among all ranked parishes).
  const ranked = [...all].sort((a, b) => b.priorityScore - a.priorityScore);
  const rank = ranked.findIndex((r) => r.id === id) + 1;

  return (
    <ParishReport
      rec={rec}
      rank={rank}
      totalRanked={all.length}
      generatedAt={payload.meta?.generatedAt}
    />
  );
}
