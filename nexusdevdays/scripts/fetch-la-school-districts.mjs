import { writeFile, mkdir } from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import AdmZip from "adm-zip";
import * as shapefile from "shapefile";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const zipUrl =
  "https://www2.census.gov/geo/tiger/TIGER2022/UNSD/tl_2022_22_unsd.zip";
const tmpDir = path.join(root, ".tmp", "tiger-unsd");
const outPath = path.join(root, "public/geo/la-school-districts.geojson");
const indexPath = path.join(root, "public/data/school-district-index.json");

console.log("Downloading TIGER unified school districts for Louisiana…");
const zipBuffer = Buffer.from(await fetch(zipUrl).then((r) => {
  if (!r.ok) throw new Error(`Download failed: ${r.status} ${r.statusText}`);
  return r.arrayBuffer();
}));

await mkdir(tmpDir, { recursive: true });
const zip = new AdmZip(zipBuffer);
zip.extractAllTo(tmpDir, true);

const shpEntry = zip
  .getEntries()
  .find((e) => e.entryName.endsWith(".shp") && !e.isDirectory);
if (!shpEntry) throw new Error("No .shp file found in archive");

const shpPath = path.join(tmpDir, path.basename(shpEntry.entryName));
const dbfPath = shpPath.replace(/\.shp$/i, ".dbf");

const features = [];
const source = await shapefile.open(shpPath, dbfPath);

while (true) {
  const result = await source.read();
  if (result.done) break;
  const { properties, geometry } = result.value;
  const geoid = String(properties.GEOID ?? properties.GEOID20 ?? "").padStart(
    7,
    "0",
  );
  const name =
    properties.NAME ??
    properties.NAMELSAD ??
    properties.BASENAME ??
    "Unknown district";

  features.push({
    type: "Feature",
    id: geoid,
    properties: {
      geoid,
      name: String(name),
      lsad: properties.LSAD ?? null,
      aland: properties.ALAND ?? null,
    },
    geometry,
  });
}

const collection = { type: "FeatureCollection", features };
await mkdir(path.dirname(outPath), { recursive: true });
await writeFile(outPath, JSON.stringify(collection));

const index = features
  .map((f) => ({
    geoid: f.properties.geoid,
    name: f.properties.name,
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

await writeFile(indexPath, JSON.stringify({ districts: index }, null, 2));

console.log(`Wrote ${features.length} school districts to ${outPath}`);
console.log(`District name index: ${indexPath}`);
console.log("Sample districts:");
for (const row of index.filter((d) =>
  /orleans|zachary|baker|central|jefferson|caddo|baton/i.test(d.name),
).slice(0, 15)) {
  console.log(`  ${row.geoid}  ${row.name}`);
}
