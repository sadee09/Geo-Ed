import { writeFile, mkdir } from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const outPath = path.join(root, "public/data/public-schools-by-geoid.json");

const QUERY_BASE =
  "https://nces.ed.gov/opengis/rest/services/K12_School_Locations/EDGE_GEOCODE_PUBLICSCH_2324/MapServer/0/query";

function padLeaid(v) {
  return String(v ?? "").padStart(7, "0");
}

async function fetchPage(offset) {
  const params = new URLSearchParams({
    where: "STATE='LA'",
    outFields: "NCESSCH,LEAID,NAME,LAT,LON",
    returnGeometry: "false",
    orderByFields: "LEAID,NCESSCH",
    f: "json",
    resultOffset: String(offset),
    resultRecordCount: "2000",
    returnExceededLimitFeatures: "true",
  });

  const res = await fetch(`${QUERY_BASE}?${params}`);
  if (!res.ok) throw new Error(`NCES query failed: ${res.status} ${res.statusText}`);
  return res.json();
}

console.log(
  "Downloading Louisiana public school locations from NCES EDGE (2023–24 CCD)…",
);

const byGeoid = new Map();

let offset = 0;
let total = 0;
for (;;) {
  const payload = await fetchPage(offset);
  const features = payload.features ?? [];
  for (const row of features) {
    const a = row.attributes;
    const lat = Number(a.LAT);
    const lon = Number(a.LON);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const geoKey = padLeaid(a.LEAID);
    const rec = {
      id: String(a.NCESSCH),
      name: String(a.NAME ?? "").trim(),
      lat,
      lng: lon,
    };
    if (!byGeoid.has(geoKey)) byGeoid.set(geoKey, []);
    byGeoid.get(geoKey).push(rec);
    total++;
  }

  if (features.length < 2000) break;
  offset += 2000;
}

const outObj = Object.fromEntries(
  [...byGeoid.entries()].sort(([a], [b]) => a.localeCompare(b)),
);

await mkdir(path.dirname(outPath), { recursive: true });
await writeFile(outPath, JSON.stringify(outObj));

console.log(`Wrote ${total} schools across ${byGeoid.size} LEA / GEOID keys → ${outPath}`);
