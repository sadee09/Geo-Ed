"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type * as L from "leaflet";
import type {
  Feature,
  FeatureCollection,
  Polygon,
  MultiPolygon,
} from "geojson";

import type { District } from "@/types/district";
import type { PublicSchool } from "@/types/public-school";
import {
  fetchSchoolDistrictGeo,
  type DistrictFeatureProps,
} from "@/lib/school-district-geo";
import { buildDistrictByGeoid, normalizeGeoid } from "@/lib/district-geo";
import {
  NO_DATA_COLOR,
  TIER_COLOR,
  TIER_LABEL,
  urgencyColor,
  barrierColor,
} from "@/lib/health-colors";

export type MapView = "health" | "barriers";

type Props = {
  districts: District[];
  selectedGeoid: string | null;
  onSelectDistrict: (district: District | null) => void;
  streetMap: boolean;
  schools: PublicSchool[];
  onSelectSchool?: (school: PublicSchool) => void;
  selectedSchool?: PublicSchool | null;
  /** "health" = tier color, "barriers" = barrier-index color. Defaults to health. */
  view?: MapView;
};

const LA_CENTER: [number, number] = [31.0, -91.8];
const LA_BOUNDS: [[number, number], [number, number]] = [
  [28.8, -94.2],
  [33.1, -88.8],
];

export default function LouisianaMap({
  districts,
  selectedGeoid,
  onSelectDistrict,
  streetMap,
  schools,
  onSelectSchool,
  selectedSchool,
  view = "health",
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const polyLayerRef = useRef<L.GeoJSON | null>(null);
  const schoolLayerRef = useRef<L.LayerGroup | null>(null);
  const streetLayerRef = useRef<L.TileLayer | null>(null);
  const lightLayerRef = useRef<L.TileLayer | null>(null);
  const featureLayerByGeoidRef = useRef<Map<string, L.Path>>(new Map());
  const markerBySchoolIdRef = useRef<Map<string, L.CircleMarker>>(new Map());
  const markerBaseRadiusRef = useRef<Map<string, number>>(new Map());
  const prevSelectedIdRef = useRef<string | null>(null);
  const onSelectSchoolRef = useRef(onSelectSchool);
  useEffect(() => { onSelectSchoolRef.current = onSelectSchool; }, [onSelectSchool]);
  const [LRef, setLRef] = useState<typeof L | null>(null);
  const [geo, setGeo] = useState<FeatureCollection<
    Polygon | MultiPolygon,
    DistrictFeatureProps
  > | null>(null);

  const districtByGeoid = useMemo(
    () => buildDistrictByGeoid(districts),
    [districts]
  );

  // Dynamic import of Leaflet (client only)
  useEffect(() => {
    let mounted = true;
    (async () => {
      const leaflet = await import("leaflet");
      if (!mounted) return;
      setLRef(leaflet);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Initialize map
  useEffect(() => {
    if (!LRef || !containerRef.current || mapRef.current) return;

    const map = LRef.map(containerRef.current, {
      center: LA_CENTER,
      zoom: 7,
      minZoom: 6,
      maxZoom: 14,
      zoomControl: true,
      scrollWheelZoom: true,
      preferCanvas: false,
      boxZoom: false,
    });

    // Light gray background — always present
    const light = LRef.tileLayer(
      "https://cartodb-basemaps-{s}.global.ssl.fastly.net/light_nolabels/{z}/{x}/{y}.png",
      {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/">OSM</a> &copy; <a href="https://carto.com/">Carto</a>',
        maxZoom: 19,
      }
    );
    light.addTo(map);
    lightLayerRef.current = light;

    map.setMaxBounds(LA_BOUNDS);

    // Schools pane above polygons; pane div passes clicks through, SVG paths handle their own hits
    const schoolsPane = map.createPane("schoolsPane");
    schoolsPane.style.zIndex = "450";
    schoolsPane.style.pointerEvents = "none";

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [LRef]);

  // Toggle street basemap
  useEffect(() => {
    if (!LRef || !mapRef.current) return;
    if (streetMap) {
      if (!streetLayerRef.current) {
        streetLayerRef.current = LRef.tileLayer(
          "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
          {
            attribution: '&copy; OpenStreetMap contributors',
            maxZoom: 19,
          }
        );
      }
      streetLayerRef.current.addTo(mapRef.current);
      if (lightLayerRef.current) mapRef.current.removeLayer(lightLayerRef.current);
    } else {
      if (streetLayerRef.current) mapRef.current.removeLayer(streetLayerRef.current);
      if (lightLayerRef.current) lightLayerRef.current.addTo(mapRef.current);
    }
  }, [streetMap, LRef]);

  // Load GeoJSON
  useEffect(() => {
    fetchSchoolDistrictGeo().then(setGeo).catch(console.error);
  }, []);

  // Render polygons
  useEffect(() => {
    if (!LRef || !mapRef.current || !geo) return;
    if (polyLayerRef.current) {
      polyLayerRef.current.remove();
      polyLayerRef.current = null;
    }
    featureLayerByGeoidRef.current.clear();

    const styleFor = (
      feature: Feature<Polygon | MultiPolygon, DistrictFeatureProps>
    ): L.PathOptions => {
      const geoid = normalizeGeoid(feature.properties.geoid);
      const d = geoid ? districtByGeoid.get(geoid) : null;
      if (!d) {
        return {
          color: NO_DATA_COLOR,
          weight: 1,
          fillColor: NO_DATA_COLOR,
          fillOpacity: 0.05,
        };
      }
      const isSelected = selectedGeoid === geoid;
      const fillColor =
        view === "barriers"
          ? barrierColor(d.barriers?.avgBarrierIndex ?? null)
          : TIER_COLOR[d.healthTier];
      return {
        color: isSelected ? "#0f172a" : "#ffffff",
        weight: isSelected ? 2.5 : 1,
        fillColor,
        fillOpacity: isSelected ? 0.78 : 0.55,
      };
    };

    const layer = LRef.geoJSON<DistrictFeatureProps>(geo, {
      style: (f) => styleFor(f as Feature<Polygon | MultiPolygon, DistrictFeatureProps>),
      onEachFeature: (feature, lyr) => {
        const geoid = normalizeGeoid(
          (feature as Feature<Polygon | MultiPolygon, DistrictFeatureProps>)
            .properties.geoid
        );
        if (geoid) {
          featureLayerByGeoidRef.current.set(geoid, lyr as L.Path);
        }
        const path = lyr as L.Path & {
          on: L.Evented["on"];
          bringToFront: () => void;
        };
        const d = geoid ? districtByGeoid.get(geoid) : null;
        if (d) lyr.bindTooltip(
          `<div style="font:700 12px system-ui">${d.name}</div>
           <div style="font:11px system-ui;margin-top:3px;opacity:0.85">${TIER_LABEL[d.healthTier]} · ${d.schoolCount} schools</div>`,
          { sticky: false, direction: "top", offset: [0, -4], className: "leaflet-tooltip-name" }
        );
        path.on("click", () => {
          if (d) { lyr.closeTooltip(); onSelectDistrict(d); }
        });
        path.on("mouseover", () => {
          path.setStyle({ weight: 2.5, color: "#0f172a" });
        });
        path.on("mouseout", () => {
          if (geoid !== selectedGeoid) {
            path.setStyle(
              styleFor(
                feature as Feature<Polygon | MultiPolygon, DistrictFeatureProps>
              )
            );
          }
        });
      },
    });

    layer.addTo(mapRef.current);
    polyLayerRef.current = layer;
  }, [LRef, geo, districtByGeoid, selectedGeoid, onSelectDistrict, view]);

  // Update polygon styles when selection changes (without rebuilding)
  useEffect(() => {
    if (!polyLayerRef.current) return;
    polyLayerRef.current.eachLayer((lyr) => {
      const f = (lyr as L.Path & { feature?: Feature }).feature as
        | Feature<Polygon | MultiPolygon, DistrictFeatureProps>
        | undefined;
      if (!f) return;
      const geoid = normalizeGeoid(f.properties.geoid);
      const d = geoid ? districtByGeoid.get(geoid) : null;
      const isSelected = selectedGeoid === geoid;
      if (!d) return;
      const fillColor =
        view === "barriers"
          ? barrierColor(d.barriers?.avgBarrierIndex ?? null)
          : TIER_COLOR[d.healthTier];
      (lyr as L.Path).setStyle({
        color: isSelected ? "#0f172a" : "#ffffff",
        weight: isSelected ? 2.5 : 1,
        fillColor,
        fillOpacity: isSelected ? 0.78 : 0.55,
      });
    });
  }, [selectedGeoid, districtByGeoid, view]);

  // Zoom-to-bounds when district selected
  useEffect(() => {
    if (!LRef || !mapRef.current || !selectedGeoid) return;
    const lyr = featureLayerByGeoidRef.current.get(selectedGeoid);
    if (!lyr) return;
    const bounds = (lyr as L.Polygon).getBounds?.();
    if (bounds && bounds.isValid()) {
      mapRef.current.fitBounds(bounds, { padding: [40, 40], maxZoom: 11 });
    }
  }, [selectedGeoid, LRef]);

  // Render school points for the selected district
  useEffect(() => {
    if (!LRef || !mapRef.current) return;
    if (schoolLayerRef.current) {
      schoolLayerRef.current.remove();
      schoolLayerRef.current = null;
    }
    if (!schools.length) return;

    markerBySchoolIdRef.current.clear();
    markerBaseRadiusRef.current.clear();
    const group = LRef.layerGroup();
    for (const s of schools) {
      if (!s.lat || !s.lng) continue;
      const urgency = s.interventionUrgency || "NONE";
      const color = urgencyColor(urgency);
      const isCritical = urgency === "CRITICAL";
      const baseRadius = isCritical ? 7 : 5;
      const marker = LRef.circleMarker([s.lat, s.lng], {
        radius: baseRadius,
        color: "#0f172a",
        weight: 1,
        fillColor: color,
        fillOpacity: 0.9,
        bubblingMouseEvents: false,
        pane: "schoolsPane",
      });
      const bucketLabel: Record<string, string> = {
        BUILD_TRANSFORM: "Build / Transform",
        IMPROVE_EXISTING: "Improve Existing",
        EXPAND_ADAPT: "Expand / Adapt",
        MAINTAIN: "Maintain",
      };
      marker.bindTooltip(
        `<div style="font:700 12px system-ui">${s.name}</div>
         <div style="font:11px system-ui;margin-top:3px;opacity:0.85">
           SPS ${s.sps2025 ?? "—"} · ${s.letterGrade ?? "—"}
           ${s.bucket ? ` · ${bucketLabel[s.bucket] ?? s.bucket}` : ""}
         </div>`,
        { direction: "top", offset: [0, -8], className: "leaflet-tooltip-name" }
      );
      marker.on("click", (e) => {
        LRef.DomEvent.stopPropagation(e);
        marker.closeTooltip();
        onSelectSchoolRef.current?.(s);
      });
      markerBySchoolIdRef.current.set(s.id, marker);
      markerBaseRadiusRef.current.set(s.id, baseRadius);
      group.addLayer(marker);
    }
    group.addTo(mapRef.current);
    group.eachLayer((lyr) => {
      const el = (lyr as L.CircleMarker).getElement?.();
      if (el) el.setAttribute("pointer-events", "visiblePainted");
    });
    schoolLayerRef.current = group;
  }, [schools, LRef]);

  // Highlight selected school marker — only touch prev and current to avoid canvas redraw issues
  useEffect(() => {
    const prevId = prevSelectedIdRef.current;
    const newId = selectedSchool?.id ?? null;

    // Reset previously selected
    if (prevId && prevId !== newId) {
      const prev = markerBySchoolIdRef.current.get(prevId);
      const base = markerBaseRadiusRef.current.get(prevId) ?? 5;
      if (prev) { prev.setRadius(base); prev.setStyle({ color: "#0f172a", weight: 1, fillOpacity: 0.9 }); }
    }

    // Highlight newly selected
    if (newId) {
      const next = markerBySchoolIdRef.current.get(newId);
      const base = markerBaseRadiusRef.current.get(newId) ?? 5;
      if (next) { next.setRadius(base + 4); next.setStyle({ color: "#ffffff", weight: 3, fillOpacity: 1 }); }
    }

    prevSelectedIdRef.current = newId;
  }, [selectedSchool]);

  return (
    <div
      ref={containerRef}
      className="h-full w-full"
      style={{
        background:
          "linear-gradient(180deg, rgba(248,250,252,1) 0%, rgba(241,245,249,1) 100%)",
      }}
      aria-label="Louisiana school districts map"
    />
  );
}
