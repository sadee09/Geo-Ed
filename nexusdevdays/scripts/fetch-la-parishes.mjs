import { writeFile } from "fs/promises";
import { feature } from "topojson-client";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outPath = path.join(__dirname, "../public/geo/la-parishes.geojson");

const topo = await fetch(
  "https://cdn.jsdelivr.net/npm/us-atlas@3/counties-10m.json",
).then((r) => r.json());

const counties = feature(topo, topo.objects.counties);
const la = {
  type: "FeatureCollection",
  features: counties.features
    .filter((f) => String(f.id).padStart(5, "0").startsWith("22"))
    .map((f) => ({
      ...f,
      id: String(f.id).padStart(5, "0"),
      properties: {
        ...f.properties,
        fips: String(f.id).padStart(5, "0"),
        name: f.properties?.name ?? "",
      },
    })),
};

await writeFile(outPath, JSON.stringify(la));
console.log(`Wrote ${la.features.length} parishes to ${outPath}`);
