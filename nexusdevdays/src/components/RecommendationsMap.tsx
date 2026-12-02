"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type * as L from "leaflet";
import type {
  Feature,
  FeatureCollection,
  Polygon,
  MultiPolygon,
} from "geojson";

import type { Recommendation } from "@/types/recommendation";
import { fetchSchoolDistrictGeo, type DistrictFeatureProps } from "@/lib/school-district-geo";
import { normalizeGeoid } from "@/lib/district-geo";
import { TIER_COLOR } from "@/lib/health-colors";

type Props = {
  recommendations: Recommendation[];
  selectedId: string | null;
  /** Build site (gap zone) to emphasize, driven by hovering the panel. */
  activeZoneId?: string | null;
  onSelect: (rec: Recommendation | null) => void;
};

type PrivateSchool = {
  name: string;
  city: string;
  parish: string | null;
  lat: number;
  lng: number;
  enrollment: number | null;
  orientation: string | null;
  nonwhitePct: number | null;
  demographics?: { white: number | null };
};

const LA_CENTER: [number, number] = [31.0, -91.8];
const LA_BOUNDS: [[number, number], [number, number]] = [
  [28.8, -94.2],
  [33.1, -88.8],
];

function priorityColor(p: number): string {
  if (p >= 60) return "#dc2626";
  if (p >= 40) return "#ea580c";
  if (p >= 25) return "#f59e0b";
  return "#0ea5e9";
}

export default function RecommendationsMap({
  recommendations,
  selectedId,
  activeZoneId,
  onSelect,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const polyLayerRef = useRef<L.GeoJSON | null>(null);
  const markersRef = useRef<L.LayerGroup | null>(null);
  // Zone id -> its build-site marker + catchment circle, for panel-hover sync.
  const zoneLayersRef = useRef<
    Map<string, { marker: L.Marker; circle: L.Circle }>
  >(new Map());
  const [LRef, setLRef] = useState<typeof L | null>(null);
  const [geo, setGeo] = useState<FeatureCollection<
    Polygon | MultiPolygon,
    DistrictFeatureProps
  > | null>(null);
  const [privateSchools, setPrivateSchools] = useState<PrivateSchool[]>([]);

  const recById = useMemo(() => {
    const m = new Map<string, Recommendation>();
    for (const r of recommendations) m.set(r.id, r);
    return m;
  }, [recommendations]);

  const recByGeoid = useMemo(() => {
    const m = new Map<string, Recommendation>();
    for (const r of recommendations) {
      if (r.districtGeoid) m.set(r.districtGeoid, r);
    }
    return m;
  }, [recommendations]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const leaflet = await import("leaflet");
      if (mounted) setLRef(leaflet);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!LRef || !containerRef.current || mapRef.current) return;
    const map = LRef.map(containerRef.current, {
      center: LA_CENTER,
      zoom: 7,
      minZoom: 6,
      maxZoom: 14,
      preferCanvas: true,
    });
    LRef.tileLayer(
      "https://cartodb-basemaps-{s}.global.ssl.fastly.net/light_nolabels/{z}/{x}/{y}.png",
      {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/">OSM</a> &copy; <a href="https://carto.com/">Carto</a>',
        maxZoom: 19,
      }
    ).addTo(map);
    map.setMaxBounds(LA_BOUNDS);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [LRef]);

  useEffect(() => {
    fetchSchoolDistrictGeo().then(setGeo).catch(console.error);
  }, []);

  useEffect(() => {
    fetch("/data/private-schools.json")
      .then((r) => r.json())
      .then((d) => setPrivateSchools(d.schools || []))
      .catch(console.error);
  }, []);

  const privateByParish = useMemo(() => {
    const m = new Map<string, PrivateSchool[]>();
    for (const s of privateSchools) {
      if (!s.parish) continue;
      const arr = m.get(s.parish) || [];
      arr.push(s);
      m.set(s.parish, arr);
    }
    return m;
  }, [privateSchools]);

  // Render polygons — only highlight recommendation districts
  useEffect(() => {
    if (!LRef || !mapRef.current || !geo) return;
    if (polyLayerRef.current) polyLayerRef.current.remove();

    const layer = LRef.geoJSON<DistrictFeatureProps>(geo, {
      style: (f) => {
        const ff = f as Feature<Polygon | MultiPolygon, DistrictFeatureProps>;
        const geoid = normalizeGeoid(ff.properties.geoid);
        const rec = geoid ? recByGeoid.get(geoid) : null;
        if (!rec) {
          return {
            color: "#cbd5e1",
            weight: 0.5,
            fillColor: "#e2e8f0",
            fillOpacity: 0.25,
          };
        }
        const isSelected = rec.id === selectedId;
        return {
          color: isSelected ? "#0f172a" : "#ffffff",
          weight: isSelected ? 2.5 : 1,
          fillColor: priorityColor(rec.priorityScore),
          fillOpacity: isSelected ? 0.7 : 0.45,
        };
      },
      onEachFeature: (feature, lyr) => {
        const ff = feature as Feature<
          Polygon | MultiPolygon,
          DistrictFeatureProps
        >;
        const geoid = normalizeGeoid(ff.properties.geoid);
        const rec = geoid ? recByGeoid.get(geoid) : null;
        if (!rec) return;
        const tip = `<div style="font:600 12px system-ui;">${rec.districtName}</div>
          <div style="font:11px/1.4 system-ui; color:#475569;">
            Priority <b style="color:${priorityColor(rec.priorityScore)}">${
          rec.priorityScore
        }</b> · ${rec.headline}
          </div>`;
        lyr.bindTooltip(tip, { sticky: true });
        (lyr as L.Path).on("click", () => onSelect(rec));
      },
    });
    layer.addTo(mapRef.current);
    polyLayerRef.current = layer;
  }, [LRef, geo, recByGeoid, selectedId, onSelect]);

  // Render rec centroid markers + focus-school pins
  useEffect(() => {
    if (!LRef || !mapRef.current) return;
    if (markersRef.current) markersRef.current.remove();
    const group = LRef.layerGroup();
    zoneLayersRef.current = new Map();

    for (const rec of recommendations) {
      const isSelected = rec.id === selectedId;
      const c = priorityColor(rec.priorityScore);

      // Big centroid pin with priority number
      const html = `<div style="
        background:${c};
        color:#fff;
        border:2px solid #fff;
        box-shadow: 0 4px 10px rgba(15, 23, 42, ${isSelected ? "0.45" : "0.25"});
        border-radius: 999px;
        width: ${isSelected ? 38 : 28}px;
        height: ${isSelected ? 38 : 28}px;
        display:flex;
        align-items:center;
        justify-content:center;
        font: 700 ${isSelected ? "13px" : "11px"}/1 system-ui;
        cursor:pointer;
      ">${rec.priorityScore}</div>`;
      const icon = LRef.divIcon({
        html,
        className: "recommendation-pin",
        iconSize: [isSelected ? 38 : 28, isSelected ? 38 : 28],
        iconAnchor: [isSelected ? 19 : 14, isSelected ? 19 : 14],
      });
      const marker = LRef.marker([rec.centroid.lat, rec.centroid.lng], {
        icon,
        zIndexOffset: isSelected ? 500 : 100,
      });
      marker.bindTooltip(
        `<div style="font:600 12px system-ui;">${rec.districtName}</div>
        <div style="font:11px/1.4 system-ui; color:#475569;">${rec.headline}</div>`,
        { direction: "top", offset: [0, -8] }
      );
      marker.on("click", () => onSelect(rec));
      group.addLayer(marker);

      // Pinpoint incoming investments / companies at their real site
      // coordinates (from LED press releases) for EVERY recommendation, so you
      // can see where money is landing statewide without zooming or selecting.
      // Non-geocoded ones fan out around the district centroid.
      if (rec.topInvestments.length > 0) {
        const ungeocoded = rec.topInvestments.filter(
          (inv) => inv.lat == null || inv.lng == null
        );
        const radius = 0.07; // ~7km spread for non-geocoded fallbacks
        let fbIdx = 0;
        rec.topInvestments.forEach((inv) => {
          let lat: number;
          let lng: number;
          if (inv.lat != null && inv.lng != null) {
            lat = inv.lat;
            lng = inv.lng;
          } else {
            const n = Math.max(ungeocoded.length, 1);
            const angle = (2 * Math.PI * fbIdx) / n - Math.PI / 2;
            lat = rec.centroid.lat + (n > 1 ? radius * Math.sin(angle) : 0);
            lng = rec.centroid.lng + (n > 1 ? radius * Math.cos(angle) : 0);
            fbIdx++;
          }

          const usd = inv.investmentUsd;
          const usdLabel =
            usd != null
              ? usd >= 1e9
                ? `$${(usd / 1e9).toFixed(1)}B`
                : usd >= 1e6
                ? `$${(usd / 1e6).toFixed(0)}M`
                : `$${usd.toLocaleString()}`
              : "";

          // Expanded label when its district is selected; compact otherwise.
          // Both states get a clear hover-grow via the .investment-pin CSS.
          const expandedHtml = `<div class="inv-marker inv-marker--expanded">
            <span class="inv-marker__emoji">💼</span>${inv.company}${
            usdLabel ? ` · <b>${usdLabel}</b>` : ""
          }</div>`;
          const compactHtml = `<div class="inv-marker inv-marker--compact" title="${
            inv.company
          }">💼${usdLabel ? `<span class="inv-marker__amt">${usdLabel}</span>` : ""}</div>`;

          const invIcon = LRef!.divIcon({
            html: isSelected ? expandedHtml : compactHtml,
            className: "investment-pin",
            iconSize: undefined,
            iconAnchor: [12, 12],
          });
          const im = LRef!.marker([lat, lng], {
            icon: invIcon,
            riseOnHover: true,
            zIndexOffset: isSelected ? 700 : 400,
          });
          im.bindTooltip(
            `<div style="font:600 12px system-ui;">${inv.company}</div>
            <div style="font:11px/1.4 system-ui; color:#475569;">${
              inv.sector ? inv.sector.replace(/_/g, " ") : "—"
            }${usdLabel ? ` · ${usdLabel} invested` : ""}${
              inv.totalJobs ? ` · ${inv.totalJobs.toLocaleString()} jobs` : ""
            }</div>${
              inv.locationName
                ? `<div style="font:11px/1.4 system-ui; color:#64748b;">📍 ${inv.locationName}</div>`
                : ""
            }<div style="font:10px/1.4 system-ui; color:#94a3b8;">in ${rec.districtName}</div>`,
            { direction: "top", offset: [0, -10] }
          );
          im.on("click", () => onSelect(rec));
          group.addLayer(im);
        });
      }

      // When selected, draw the gap-zone service areas (where IN the parish to
      // build) + the private schools that signal families opting out.
      if (isSelected) {
        rec.gapZones.forEach((zone, zi) => {
          const isTop = zi === 0;
          const circle = LRef.circle([zone.center.lat, zone.center.lng], {
            radius: zone.radiusKm * 1000,
            color: isTop ? "#7c3aed" : "#a78bfa",
            weight: isTop ? 2.5 : 1.5,
            dashArray: isTop ? undefined : "6 5",
            fillColor: "#8b5cf6",
            fillOpacity: isTop ? 0.14 : 0.07,
          });
          circle.bindTooltip(
            `<div style="font:700 12px system-ui;">🏗️ ${zone.name}</div>
            <div style="font:11px/1.5 system-ui; color:#475569;">
              Suitability <b style="color:#7c3aed;">${zone.suitability}</b> ·
              ${zone.kmToNearestAdequateSchool} km to nearest adequate school
            </div>
            <div style="font:10px/1.4 system-ui; color:#475569;">
              serves ${zone.failingSchoolCount} failing · ${zone.privateSchoolsNear} private nearby
            </div>
            <div style="font:10px/1.4 system-ui; color:#94a3b8;">Suggested build site · ${zone.radiusKm} km catchment</div>`,
            { sticky: true }
          );
          circle.on("click", () => onSelect(rec));
          group.addLayer(circle);

          // Center marker labeling the build SITE (a coverage gap, not a school).
          const zoneIcon = LRef.divIcon({
            html: `<div class="zone-marker${
              isTop ? " zone-marker--top" : ""
            }">🏗️ Build site${isTop ? "" : ` ${zi + 1}`}</div>`,
            className: "zone-pin",
            iconSize: undefined,
            iconAnchor: [12, 12],
          });
          const zoneMarker = LRef.marker([zone.center.lat, zone.center.lng], {
            icon: zoneIcon,
            zIndexOffset: 550,
          }).on("click", () => onSelect(rec));
          group.addLayer(zoneMarker);

          // Remember this zone's layers so hovering its panel row can
          // emphasize it + pop its tooltip.
          zoneLayersRef.current.set(zone.id, {
            marker: zoneMarker,
            circle,
          });
        });

        // Private schools in this parish — the "opting out" signal.
        const parishPrivate = rec.parish
          ? privateByParish.get(rec.parish) ?? []
          : [];
        for (const ps of parishPrivate) {
          if (!ps.lat || !ps.lng) continue;
          // Size by enrollment, color by racial composition: deep amber =
          // heavily white (strong opt-out signal), teal = more diverse.
          const whitePct = ps.demographics?.white ?? null;
          const fill =
            whitePct == null
              ? "#0891b2"
              : whitePct >= 75
              ? "#b45309"
              : whitePct >= 50
              ? "#d97706"
              : "#0891b2";
          const r =
            ps.enrollment != null
              ? Math.max(3, Math.min(9, Math.sqrt(ps.enrollment) / 6))
              : 4;
          const pm = LRef.circleMarker([ps.lat, ps.lng], {
            radius: r,
            color: "#fff",
            weight: 1.25,
            fillColor: fill,
            fillOpacity: 0.85,
          });
          pm.bindTooltip(
            `<div style="font:600 11px system-ui;">${ps.name}</div>
            <div style="font:10px/1.4 system-ui; color:#64748b;">Private${
              ps.orientation ? ` · ${ps.orientation}` : ""
            } · ${
              ps.enrollment
                ? `${ps.enrollment.toLocaleString()} students`
                : "enrollment n/a"
            }</div>${
              whitePct != null
                ? `<div style="font:10px system-ui; color:#94a3b8;">${whitePct.toFixed(
                    0
                  )}% white${
                    ps.nonwhitePct != null
                      ? ` · ${ps.nonwhitePct.toFixed(0)}% students of color`
                      : ""
                  }</div>`
                : ""
            }`,
            { direction: "top", offset: [0, -4] }
          );
          group.addLayer(pm);
        }
      }

      // When selected, also show focus schools as small dots
      if (isSelected) {
        for (const fs of rec.focusSchools) {
          if (!fs.lat || !fs.lng) continue;
          const cm = LRef.circleMarker([fs.lat, fs.lng], {
            radius: 4,
            color: "#0f172a",
            weight: 1,
            fillColor:
              fs.urgency === "CRITICAL"
                ? "#dc2626"
                : fs.urgency === "URGENT"
                ? "#ea580c"
                : "#f59e0b",
            fillOpacity: 0.95,
          });
          cm.bindTooltip(
            `<div style="font:600 11px system-ui;">${fs.name}</div>
            <div style="font:10px system-ui; color:#64748b;">Grade ${fs.letterGrade ?? "—"} · SPS ${
              fs.sps2025 ?? "—"
            }${fs.siniShort ? ` · ${fs.siniShort} (state intervention)` : ""}</div>`,
            { direction: "top", offset: [0, -4] }
          );
          group.addLayer(cm);
        }
      }
    }

    group.addTo(mapRef.current);
    markersRef.current = group;
  }, [recommendations, selectedId, LRef, onSelect, privateByParish]);

  // Emphasize the build site the user is pointing at in the panel: pop its
  // tooltip and pulse its marker so it's obvious which one the row refers to.
  useEffect(() => {
    const layers = zoneLayersRef.current;
    for (const [id, { marker, circle }] of layers) {
      const el = (marker as unknown as { _icon?: HTMLElement })._icon;
      const active = id === activeZoneId;
      if (el) el.classList.toggle("zone-pin--active", active);
      if (active) {
        circle.openTooltip();
        marker.setZIndexOffset(900);
      } else {
        circle.closeTooltip();
        marker.setZIndexOffset(550);
      }
    }
  }, [activeZoneId, selectedId, recommendations]);

  // Zoom to selected recommendation
  useEffect(() => {
    if (!LRef || !mapRef.current || !selectedId) return;
    const rec = recById.get(selectedId);
    if (!rec) return;
    const points: [number, number][] = rec.focusSchools
      .filter((s) => s.lat && s.lng)
      .map((s) => [s.lat, s.lng] as [number, number]);
    for (const zone of rec.gapZones) {
      points.push([zone.center.lat, zone.center.lng]);
    }
    for (const inv of rec.topInvestments) {
      if (inv.lat != null && inv.lng != null) {
        points.push([inv.lat, inv.lng]);
      }
    }
    if (rec.topInvestments.some((i) => i.lat == null || i.lng == null)) {
      // Non-geocoded investments are anchored near the centroid; keep in view.
      points.push([rec.centroid.lat, rec.centroid.lng]);
    }
    if (points.length > 0) {
      const bounds = LRef.latLngBounds(points);
      mapRef.current.fitBounds(bounds, { padding: [60, 60], maxZoom: 11 });
    } else {
      mapRef.current.setView([rec.centroid.lat, rec.centroid.lng], 10);
    }
  }, [selectedId, recById, LRef]);

  return (
    <div
      ref={containerRef}
      className="h-full w-full"
      style={{ background: "#f1f5f9" }}
      aria-label="School recommendations map"
    />
  );
}
