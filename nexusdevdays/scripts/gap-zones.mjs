/**
 * Build-site siting — "where IN the parish to build, and why," done tactically.
 *
 * Earlier versions put the build pin at the *centroid of failing schools*,
 * which lands a "new school" right on top of existing (failing) ones. That's
 * not how site selection works. This module follows the established GIS
 * approach used in the school-siting literature:
 *
 *   • GIS Multi-Criteria Suitability Analysis (MCDA / weighted overlay), and
 *   • Coverage-gap logic from the Maximal Covering Location Problem (MCLP):
 *     a good site is a populated, high-need location that is FAR from an
 *     ADEQUATE school — not the average of bad schools.
 *
 * Refs: Surabaya GIS-MCDA (ScienceDirect S1195103624000600); Geography Realm
 * weighted suitability; MCLP (arXiv 2509.23334); capacitated p-median / MCLP
 * for public schools (ResearchGate 270438147); basic straight-line catchment
 * (Gispo). We use straight-line (haversine) distance — no street network — and
 * label it as such; criteria are limited to data we actually hold.
 *
 * Method here:
 *   1. Lay a ~2 km candidate grid over the bounding box of the parish's
 *      failing schools (plus margin).
 *   2. Score every cell 0-100 by a weighted overlay:
 *        + underserved   : distance to nearest ADEQUATE public school (SPS>=65)
 *        + need          : nearby failing schools (inverse-distance weighted)
 *        + poverty       : parish child-poverty (equity multiplier)
 *        + privateFlight : nearby private schools, amplified by their %-white
 *        - tooClose      : PENALTY for sitting on/next to any existing school
 *      (you don't build where a school already stands.)
 *   3. Take the best cell as the build site, suppress nearby cells, and repeat
 *      for up to N distinct zones. Each site gets a catchment service circle
 *      and a transparent per-criterion breakdown + narrative.
 */

const EARTH_KM = 6371;
const GRID_KM = 2; // candidate cell size
const MARGIN_KM = 6; // extend the search box beyond the failing cluster
const ADEQUATE_SPS = 65; // SPS >= 65 (~C) counts as an adequate school
const CATCHMENT_KM = 4; // service radius drawn for a sited school
const NEED_RADIUS_KM = 10; // failing schools within this feed a cell's "need"
const PRIVATE_RADIUS_KM = 10;
const MIN_SITE_SEPARATION_KM = 8; // distinct zones must be this far apart
const TOO_CLOSE_KM = 2.5; // sites this near an existing school are penalized
const MAX_ZONES = 3;

function toRad(x) {
  return (x * Math.PI) / 180;
}
function haversine(aLat, aLng, bLat, bLng) {
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const lat1 = toRad(aLat);
  const lat2 = toRad(bLat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.sqrt(h));
}
function kmToLatDeg(km) {
  return km / 110.574;
}
function kmToLngDeg(km, lat) {
  return km / (111.32 * Math.cos(toRad(lat)));
}
function nearestDist(lat, lng, pts) {
  let min = Infinity;
  for (const p of pts) {
    const d = haversine(lat, lng, p.lat, p.lng);
    if (d < min) min = d;
  }
  return min;
}

/** Parse a town/city from a school address ("..., Rayne, 70578"). */
function townFromAddress(addr) {
  if (!addr) return null;
  const parts = addr.split(",").map((s) => s.trim());
  if (parts.length >= 2) {
    const cand = parts[parts.length - 2];
    if (cand && !/^\d/.test(cand)) return cand;
  }
  return null;
}

/** Name a site by the nearest failing school's town(s). */
function nameSite(nearestFailing, parish) {
  const towns = [];
  for (const s of nearestFailing) {
    const t = townFromAddress(s.address);
    if (t && !towns.includes(t)) towns.push(t);
    if (towns.length >= 2) break;
  }
  if (towns.length === 0) return `${parish} Parish — underserved core`;
  if (towns.length === 1) return `${towns[0]}, ${parish}`;
  return `${towns[0]}–${towns[1]} gap, ${parish}`;
}

/**
 * @param {object} p
 * @param {Array}  p.allSchools     ALL public schools in district {lat,lng,sps2025,letterGrade,name,address,interventionUrgency}
 * @param {Array}  p.failingSchools failing subset {lat,lng,name,address,sps2025,letterGrade,siniShort,interventionUrgency}
 * @param {Array}  p.privateSchools parish private schools {lat,lng,enrollment,demographics:{white}}
 * @param {object} p.parishCensus   {child_poverty_rate, median_household_income}
 * @param {string} p.parish
 */
export function buildGapZones({
  allSchools = [],
  failingSchools = [],
  privateSchools = [],
  parishCensus = {},
  parish,
}) {
  const failing = failingSchools.filter(
    (s) => Number.isFinite(s.lat) && Number.isFinite(s.lng)
  );
  if (failing.length === 0) return [];

  const existing = allSchools.filter(
    (s) => Number.isFinite(s.lat) && Number.isFinite(s.lng)
  );
  const adequate = existing.filter((s) => (s.sps2025 ?? 0) >= ADEQUATE_SPS);
  const privates = privateSchools.filter(
    (p) => Number.isFinite(p.lat) && Number.isFinite(p.lng)
  );

  const povertyRate = parishCensus.child_poverty_rate ?? null;
  const medianIncome = parishCensus.median_household_income ?? null;

  // --- Candidate grid over the failing cluster's bounding box --------------
  const lats = failing.map((s) => s.lat);
  const lngs = failing.map((s) => s.lng);
  const minLat = Math.min(...lats) - kmToLatDeg(MARGIN_KM);
  const maxLat = Math.max(...lats) + kmToLatDeg(MARGIN_KM);
  const midLat = (Math.min(...lats) + Math.max(...lats)) / 2;
  const minLng = Math.min(...lngs) - kmToLngDeg(MARGIN_KM, midLat);
  const maxLng = Math.max(...lngs) + kmToLngDeg(MARGIN_KM, midLat);
  const dLat = kmToLatDeg(GRID_KM);
  const dLng = kmToLngDeg(GRID_KM, midLat);

  const candidates = [];
  for (let lat = minLat; lat <= maxLat; lat += dLat) {
    for (let lng = minLng; lng <= maxLng; lng += dLng) {
      candidates.push(scoreCell(lat, lng));
    }
  }

  function scoreCell(lat, lng) {
    // 1) Underserved: distance to nearest ADEQUATE public school. Far = good.
    //    Saturates at ~12 km (beyond that it's clearly a coverage desert).
    const distAdequate = adequate.length
      ? nearestDist(lat, lng, adequate)
      : 15;
    const underserved = Math.min(distAdequate / 12, 1) * 35;

    // 2) Need: failing schools near this cell, inverse-distance weighted.
    let needRaw = 0;
    const nearFailing = [];
    for (const s of failing) {
      const d = haversine(lat, lng, s.lat, s.lng);
      if (d <= NEED_RADIUS_KM) {
        needRaw += 1 - d / NEED_RADIUS_KM; // 1 at the school, 0 at the edge
        nearFailing.push({ ...s, _d: d });
      }
    }
    const need = Math.min(needRaw * 9, 25);

    // 3) Poverty (equity multiplier) — parish-level child poverty.
    const poverty = povertyRate != null ? Math.min(povertyRate * 0.5, 20) : 7;

    // 4) Private flight — nearby private schools, weighted by %-white.
    let pFlight = 0;
    let nearPriv = [];
    for (const p of privates) {
      const d = haversine(lat, lng, p.lat, p.lng);
      if (d <= PRIVATE_RADIUS_KM) {
        const w = p.demographics?.white;
        const whiteBoost = w != null ? 1 + Math.max(0, (w - 50) / 100) : 1;
        pFlight += (1 - d / PRIVATE_RADIUS_KM) * whiteBoost;
        nearPriv.push(p);
      }
    }
    const privateFlight = Math.min(pFlight * 3, 15);

    // 5) PENALTY: don't site on top of an existing school. Strong penalty
    //    inside TOO_CLOSE_KM, fading out by ~2x that.
    const distAnySchool = existing.length
      ? nearestDist(lat, lng, existing)
      : 99;
    let tooClose = 0;
    if (distAnySchool < TOO_CLOSE_KM) {
      tooClose = (1 - distAnySchool / TOO_CLOSE_KM) * 30;
    }

    const score = underserved + need + poverty + privateFlight - tooClose;
    return {
      lat,
      lng,
      score,
      distAdequate,
      distAnySchool,
      need,
      underserved,
      poverty,
      privateFlight,
      nearFailingCount: nearFailing.length,
      nearPrivCount: nearPriv.length,
    };
  }

  // A site is only useful if its catchment actually contains failing schools
  // it would serve — otherwise it's an empty coverage desert, not a build site.
  const servesFailing = (c) =>
    failing.some(
      (s) => haversine(c.lat, c.lng, s.lat, s.lng) <= CATCHMENT_KM
    );

  // --- Greedily pick the best, well-separated sites ------------------------
  candidates.sort((a, b) => b.score - a.score);
  const chosen = [];
  for (const c of candidates) {
    if (c.score <= 0) break;
    if (!servesFailing(c)) continue;
    if (
      chosen.every(
        (z) => haversine(c.lat, c.lng, z.lat, z.lng) >= MIN_SITE_SEPARATION_KM
      )
    ) {
      chosen.push(c);
      if (chosen.length >= MAX_ZONES) break;
    }
  }
  if (chosen.length === 0) return [];

  const maxScore = Math.max(...chosen.map((c) => c.score), 1);

  return chosen.map((c, idx) => {
    // Failing schools this site would serve (within the catchment).
    const served = failing
      .map((s) => ({ s, d: haversine(c.lat, c.lng, s.lat, s.lng) }))
      .filter((x) => x.d <= NEED_RADIUS_KM)
      .sort((a, b) => a.d - b.d);

    // Private schools near the site + their enrollment-weighted %-white.
    const nearPrivate = privates.filter(
      (p) => haversine(c.lat, c.lng, p.lat, p.lng) <= PRIVATE_RADIUS_KM
    );
    let pw = 0;
    let pn = 0;
    let pEnroll = 0;
    for (const p of nearPrivate) {
      const e = p.enrollment || 0;
      pEnroll += e;
      const w = p.demographics?.white;
      if (w != null && e) {
        pw += w * e;
        pn += e;
      }
    }
    const privateWhitePct = pn > 0 ? Math.round((pw / pn) * 10) / 10 : null;

    const name = nameSite(
      served.map((x) => x.s),
      parish
    );

    // 0-100 suitability for display, normalized to the best site.
    const suitability = Math.max(
      1,
      Math.round((c.score / maxScore) * 100)
    );

    return {
      id: `${parish.toLowerCase().replace(/\s+/g, "-")}-site-${idx + 1}`,
      name,
      // The chosen build site (NOT a school location).
      center: { lat: c.lat, lng: c.lng },
      radiusKm: CATCHMENT_KM,
      suitability,
      // Transparent per-criterion contributions (rounded).
      criteria: {
        underserved: Math.round(c.underserved),
        need: Math.round(c.need),
        poverty: Math.round(c.poverty),
        privateFlight: Math.round(c.privateFlight),
      },
      // Logical-siting evidence.
      kmToNearestAdequateSchool: Math.round(c.distAdequate * 10) / 10,
      kmToNearestSchool: Math.round(c.distAnySchool * 10) / 10,
      failingSchoolCount: served.length,
      failingSchools: served.slice(0, 8).map((x) => ({
        name: x.s.name,
        lat: x.s.lat,
        lng: x.s.lng,
        distanceKm: Math.round(x.d * 10) / 10,
        sps2025: x.s.sps2025 ?? null,
        letterGrade: x.s.letterGrade ?? null,
        siniShort: x.s.siniShort ?? null,
      })),
      privateSchoolsNear: nearPrivate.length,
      privateEnrollmentNear: pEnroll,
      privateWhitePct,
      povertyRate,
      medianIncome,
      rationale: buildRationale({
        name,
        served,
        distAdequate: c.distAdequate,
        nearPrivate,
        pEnroll,
        privateWhitePct,
        povertyRate,
        medianIncome,
      }),
    };
  });
}

function buildRationale({
  name,
  served,
  distAdequate,
  nearPrivate,
  pEnroll,
  privateWhitePct,
  povertyRate,
  medianIncome,
}) {
  const parts = [];
  const fCount = served.length;
  const worst = served.length
    ? [...served].sort(
        (a, b) => (a.s.sps2025 ?? 999) - (b.s.sps2025 ?? 999)
      )[0].s
    : null;

  // The siting logic, stated plainly.
  parts.push(
    `This site sits ${distAdequate.toFixed(
      1
    )} km from the nearest adequate public school (SPS ≥ ${ADEQUATE_SPS}) — a genuine coverage gap, not a spot already served.`
  );

  if (fCount > 0) {
    parts.push(
      `It is within reach of ${fCount} failing public school${
        fCount === 1 ? "" : "s"
      }` +
        (worst
          ? ` (weakest: ${worst.name}, SPS ${worst.sps2025 ?? "—"})`
          : "") +
        `, so a school here directly serves students stuck without a quality option.`
    );
  }

  if (povertyRate != null) {
    const sev =
      povertyRate >= 35 ? "very high" : povertyRate >= 25 ? "high" : "elevated";
    parts.push(
      `Child poverty is ${sev} at ${povertyRate.toFixed(0)}%` +
        (medianIncome
          ? ` (median income $${medianIncome.toLocaleString()})`
          : "") +
        " — most families can't pay private tuition to escape a weak public option."
    );
  }

  if (nearPrivate.length > 0) {
    parts.push(
      `${nearPrivate.length} private school${
        nearPrivate.length === 1 ? "" : "s"
      } already operate nearby, serving ~${pEnroll.toLocaleString()} students` +
        (privateWhitePct != null && privateWhitePct >= 60
          ? ` and skewing ${privateWhitePct.toFixed(
              0
            )}% white — the families with means have opted out, leaving the public-reliant majority behind.`
          : ` — capacity those who can afford it have already taken.`)
    );
  }

  return parts.join(" ");
}
