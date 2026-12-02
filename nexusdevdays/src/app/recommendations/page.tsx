import { getRecommendationsPayload } from "@/lib/districts";
import RecommendationsExperience from "@/components/RecommendationsExperience";

export const dynamic = "force-static";

export const metadata = {
  title: "Where to Build New Schools — Louisiana",
};

export default async function RecommendationsPage() {
  const payload = await getRecommendationsPayload();
  return (
    <RecommendationsExperience
      recommendations={payload.recommendations}
      methodology={payload.meta?.methodology}
      generatedAt={payload.meta?.generatedAt}
    />
  );
}
