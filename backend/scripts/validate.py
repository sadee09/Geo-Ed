"""
Data-flow validator. Run after `build_master_school_dataset.py` and
`build_frontend_dataset.py` to assert the pipeline didn't drift.

Exits non-zero on any assertion failure so it can gate CI/cron.

Checks are deliberately loose-but-meaningful:
  - Counts are within expected envelopes (not exact).
  - Critical fields are present where they must be.
  - Every score is in [0, 100].
  - Every LED record has a non-empty source URL string.
  - The headline finding (Richland #1) is preserved — if it ever breaks,
    something upstream changed and we want a loud failure.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PROC = ROOT / "data" / "processed"

MASTER = PROC / "master_schools.json"
FRONTEND = PROC / "frontend_dataset.json"
LED = PROC / "led_investments.json"
ML_INFO = PROC / "ml_model_info.json"


class ValidationError(Exception):
    pass


def require(cond: bool, msg: str):
    if not cond:
        raise ValidationError(msg)


def in_range(v, lo, hi, label):
    require(
        v is None or (lo <= v <= hi),
        f"{label}={v} outside [{lo}, {hi}]",
    )


def validate_master(schools):
    require(len(schools) >= 1100, f"too few schools ({len(schools)} < 1100)")
    require(len(schools) <= 1400, f"too many schools ({len(schools)} > 1400)")

    null_name = sum(1 for s in schools if not s.get("school_name"))
    require(null_name == 0, f"{null_name} schools missing school_name")

    null_site = sum(1 for s in schools if not s.get("site_code"))
    require(null_site == 0, f"{null_site} schools missing site_code")

    for s in schools:
        in_range(s.get("need_score"), 0, 100, f"{s.get('site_code')} need_score")
        in_range(s.get("opportunity_score"), 0, 100, f"{s.get('site_code')} opportunity_score")
        in_range(s.get("equity_score"), 0, 100, f"{s.get('site_code')} equity_score")
        in_range(
            s.get("intersection_score"),
            0,
            100,
            f"{s.get('site_code')} intersection_score",
        )
        in_range(s.get("barrier_index"), 0, 100, f"{s.get('site_code')} barrier_index")
        in_range(
            s.get("improvement_probability"),
            0,
            100,
            f"{s.get('site_code')} improvement_probability",
        )

    # Cluster coverage — every school should have a cluster after ML step
    no_cluster = sum(1 for s in schools if s.get("cluster_id") is None)
    require(
        no_cluster < len(schools) * 0.05,
        f"{no_cluster}/{len(schools)} schools missing cluster_id "
        "(did you run build_ml_features.py?)",
    )

    print(f"  ✓ master_schools.json: {len(schools)} schools, scores valid")


def validate_frontend(payload):
    districts = payload.get("districts", [])
    require(len(districts) >= 60, f"too few districts ({len(districts)})")

    # Richland must still be the headline find — the proposal claims it's #1.
    by_intersection = sorted(
        districts,
        key=lambda d: d.get("scores", {}).get("intersection") or 0,
        reverse=True,
    )
    top = by_intersection[0]
    require(
        top.get("parish") == "Richland",
        f"Richland not #1 in intersection (got {top.get('parish')} = "
        f"{top.get('scores', {}).get('intersection')}). Upstream data drifted.",
    )

    # Every mapped district should carry barrier rollups now
    no_barriers = sum(
        1
        for d in districts
        if d.get("school_count", 0) >= 5 and "barriers" not in d
    )
    require(
        no_barriers == 0,
        f"{no_barriers} districts >5 schools missing 'barriers' rollup",
    )

    print(
        f"  ✓ frontend_dataset.json: {len(districts)} districts, "
        f"Richland still #1 at {top['scores']['intersection']}"
    )


def validate_led(payload):
    records = []
    if isinstance(payload, dict):
        if isinstance(payload.get("parishes"), dict):
            # Shape: { parishes: { "Caddo": { investments: [...] }, ... } }
            for parish_data in payload["parishes"].values():
                records.extend(parish_data.get("investments") or [])
        else:
            records = payload.get("investments") or payload.get("records") or []
    else:
        records = payload
    require(len(records) >= 5, f"too few LED records ({len(records)})")
    no_url = [r for r in records if not r.get("source_url")]
    require(
        not no_url,
        f"{len(no_url)} LED records missing source_url: "
        + ", ".join(r.get("company", "?") for r in no_url[:3]),
    )
    print(f"  ✓ led_investments.json: {len(records)} verified records")


def validate_ml(info):
    require(info.get("kmeans"), "ml_model_info.json missing kmeans block")
    require(
        info.get("improvement_model") is not None,
        "ml_model_info.json missing improvement_model",
    )
    acc = info["improvement_model"].get("training_accuracy") or 0
    require(
        acc >= 0.65,
        f"improvement model accuracy {acc} below 0.65 sanity floor",
    )
    print(f"  ✓ ml_model_info.json: improvement accuracy {acc}")


def main() -> int:
    failures = []

    def step(name, fn):
        print(f"→ {name}")
        try:
            fn()
        except FileNotFoundError as e:
            failures.append(f"{name}: missing file — {e}")
        except ValidationError as e:
            failures.append(f"{name}: {e}")
        except Exception as e:
            failures.append(f"{name}: unexpected {type(e).__name__}: {e}")

    step("master_schools", lambda: validate_master(json.loads(MASTER.read_text())))
    step("frontend_dataset", lambda: validate_frontend(json.loads(FRONTEND.read_text())))
    step("led_investments", lambda: validate_led(json.loads(LED.read_text())))
    step("ml_model_info", lambda: validate_ml(json.loads(ML_INFO.read_text())))

    if failures:
        print("\n❌ VALIDATION FAILED")
        for f in failures:
            print(f"  - {f}")
        return 1
    print("\n✅ All validations passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
