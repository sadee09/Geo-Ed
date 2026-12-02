import { getDistrictsPayload, getTopCritical } from "@/lib/districts";
import LandingGate from "@/components/LandingGate";
import type { PublicSchool } from "@/types/public-school";

export const dynamic = "force-static";

export default async function Home() {
  const payload = await getDistrictsPayload();
  const topCritical = (await getTopCritical()) as (PublicSchool & {
    districtGeoid: string | null;
    districtId: string | null;
  })[];

  return (
    <LandingGate
      districts={payload.districts}
      topCritical={topCritical}
      counts={payload.meta?.counts}
      generatedAt={payload.meta?.generatedAt}
    />
  );
}
