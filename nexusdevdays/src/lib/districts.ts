import { readFile } from "fs/promises";
import path from "path";

import type { District, DistrictsPayload } from "@/types/district";

let cache: DistrictsPayload | null = null;

export async function getDistrictsPayload(): Promise<DistrictsPayload> {
  if (cache) return cache;
  const filePath = path.join(process.cwd(), "public/data/districts.json");
  const raw = await readFile(filePath, "utf8");
  cache = JSON.parse(raw) as DistrictsPayload;
  return cache;
}

export async function getDistricts(): Promise<District[]> {
  const { districts } = await getDistrictsPayload();
  return districts;
}

export async function getTopCritical(): Promise<unknown[]> {
  const filePath = path.join(process.cwd(), "public/data/top-critical.json");
  const raw = await readFile(filePath, "utf8");
  const parsed = JSON.parse(raw) as { schools: unknown[] };
  return parsed.schools;
}

export async function getStatewideSchools(): Promise<unknown[]> {
  const filePath = path.join(process.cwd(), "public/data/statewide.json");
  const raw = await readFile(filePath, "utf8");
  const parsed = JSON.parse(raw) as { schools: unknown[] };
  return parsed.schools;
}

export async function getInvestments(): Promise<unknown[]> {
  const filePath = path.join(process.cwd(), "public/data/investments.json");
  const raw = await readFile(filePath, "utf8");
  const parsed = JSON.parse(raw) as { investments: unknown[] };
  return parsed.investments;
}

export async function getRecommendationsPayload(): Promise<
  import("@/types/recommendation").RecommendationsPayload
> {
  const filePath = path.join(process.cwd(), "public/data/recommendations.json");
  const raw = await readFile(filePath, "utf8");
  return JSON.parse(raw) as import("@/types/recommendation").RecommendationsPayload;
}
