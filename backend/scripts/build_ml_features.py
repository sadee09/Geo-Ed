"""
Train two small interpretable models over master_schools.json and write
predictions back as new columns.

We deliberately keep the models small and inspectable:

1. K-means (k=5) over a *barrier* feature vector to group every school into
   one of five "lived-reality" archetypes (high-poverty rural, urban SpEd-heavy,
   coastal Title-I, etc). Cluster labels are derived from feature centroids,
   not LLM-named — they describe what the cluster *is*, not what it sounds like.

2. Logistic regression to predict probability that a SINI school will be
   on-track-to-exit intervention. Train labels come straight from LDOE
   (`sini_on_track_exit`). The trained coefficients are exported so the
   frontend can show *why* a probability is what it is.

Run after `build_master_school_dataset.py`. Writes back into
`master_schools.json` and emits a side-car `ml_model_info.json` with
feature names, coefficients, and cluster centroids.
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parents[1]
MASTER_PATH = ROOT / "data" / "processed" / "master_schools.json"
MODEL_INFO_PATH = ROOT / "data" / "processed" / "ml_model_info.json"

# Subgroup flag features we mine out of sini_equity_subgroups text.
SUBGROUP_FLAGS = [
    ("flag_econ_disadv", "Economically Disadvantaged"),
    ("flag_sped", "Students with Disabilities"),
    ("flag_ell", "English Learner"),
    ("flag_black", "Black or African American"),
    ("flag_hispanic", "Hispanic/Latino"),
    ("flag_homeless", "Homeless"),
]

# Severity weight matching the hand-tuned hierarchy already in the proposal.
SINI_SEVERITY = {"CIR": 3, "UIR": 2, "UIN": 1}


def _subgroup_list(raw):
    if not raw:
        return []
    if isinstance(raw, list):
        return [s.strip() for s in raw if s]
    return [s.strip() for s in str(raw).split(",") if s.strip()]


def _trend_slope(row):
    """Slope (pts/year) of SPS 2022→2025 if at least 2 years exist."""
    yrs, vals = [], []
    for y in ("2022", "2023", "2024", "2025"):
        v = row.get(f"sps_{y}")
        if v is None or not math.isfinite(float(v) if v is not None else float("nan")):
            continue
        yrs.append(int(y))
        vals.append(float(v))
    if len(yrs) < 2:
        return None
    x = np.array(yrs, dtype=float)
    y = np.array(vals, dtype=float)
    return float(np.polyfit(x, y, 1)[0])


def build_feature_frame(schools):
    rows = []
    for s in schools:
        subgroups = _subgroup_list(s.get("sini_equity_subgroups"))
        flag_vals = {key: int(name in subgroups) for key, name in SUBGROUP_FLAGS}

        sps = s.get("sps_2025")
        sps_val = float(sps) if sps is not None else None
        poverty = s.get("census_poverty_rate")
        poverty_val = float(poverty) if poverty is not None else None
        trend = s.get("sps_trend_slope")
        if trend is None:
            trend = _trend_slope(s)
        # SINI severity (0 if none)
        sev = SINI_SEVERITY.get(s.get("sini_worst_label_short") or "", 0)
        subgroup_count = int(s.get("sini_equity_subgroup_count") or 0)

        rows.append(
            {
                "site_code": s.get("site_code"),
                "sps": sps_val,
                "poverty": poverty_val,
                "trend": trend,
                "severity": sev,
                "subgroup_count": subgroup_count,
                "on_track_exit": s.get("sini_on_track_exit"),
                **flag_vals,
            }
        )
    return pd.DataFrame(rows)


def _impute(df, cols):
    """Median impute numerical columns so the models can still run on partial rows."""
    medians = {c: df[c].median(skipna=True) for c in cols}
    for c in cols:
        df[c] = df[c].fillna(medians[c])
    return medians


def fit_clusters(df, k=5, random_state=42):
    """K-means over barrier features. Returns cluster assignment + centroid table."""
    feats = [
        "poverty",
        "subgroup_count",
        "sps",
        "trend",
        "flag_econ_disadv",
        "flag_sped",
        "flag_ell",
        "flag_black",
        "flag_hispanic",
        "flag_homeless",
    ]
    X = df[feats].to_numpy(dtype=float)
    scaler = StandardScaler()
    Xs = scaler.fit_transform(X)
    km = KMeans(n_clusters=k, n_init=10, random_state=random_state)
    labels = km.fit_predict(Xs)

    # Inverse-transform centroids back to feature space for interpretable labels.
    centers_raw = scaler.inverse_transform(km.cluster_centers_)
    centroids = pd.DataFrame(centers_raw, columns=feats)
    centroids["size"] = pd.Series(labels).value_counts().reindex(range(k)).fillna(0).astype(int)

    cluster_names = _name_clusters(centroids)
    return labels, centroids, cluster_names, feats


def _name_clusters(centroids):
    """Assign a descriptive label per cluster based on its dominant feature."""
    names = {}
    for i, row in centroids.iterrows():
        parts = []
        if row["poverty"] >= 28:
            parts.append("High-poverty")
        elif row["poverty"] >= 22:
            parts.append("Mid-poverty")
        else:
            parts.append("Lower-poverty")

        # Dominant subgroup signal
        flags = {
            "SpEd-heavy": row["flag_sped"],
            "ELL-heavy": row["flag_ell"],
            "Black-majority-flagged": row["flag_black"],
            "Hispanic-flagged": row["flag_hispanic"],
            "Homelessness-affected": row["flag_homeless"],
        }
        top_flag, top_val = max(flags.items(), key=lambda kv: kv[1])
        if top_val > 0.25:
            parts.append(top_flag)

        # Trajectory cue
        if row["trend"] is not None and not pd.isna(row["trend"]):
            if row["trend"] > 1.0:
                parts.append("improving")
            elif row["trend"] < -1.0:
                parts.append("declining")

        names[i] = " · ".join(parts) if parts else f"Cluster {i}"
    return names


def fit_improvement(df, feats):
    """Logistic regression on `on_track_exit` for SINI-labeled schools only."""
    labeled = df.dropna(subset=["on_track_exit"]).copy()
    labeled["on_track_exit"] = labeled["on_track_exit"].astype(int)
    if len(labeled) < 50 or labeled["on_track_exit"].sum() < 10:
        return None
    X = labeled[feats].to_numpy(dtype=float)
    y = labeled["on_track_exit"].to_numpy()
    scaler = StandardScaler()
    Xs = scaler.fit_transform(X)
    clf = LogisticRegression(max_iter=500, class_weight="balanced")
    clf.fit(Xs, y)

    # Predict for *every* school (not just labeled), so the UI can show a
    # forward-looking signal for non-SINI schools too.
    all_X = df[feats].to_numpy(dtype=float)
    all_proba = clf.predict_proba(scaler.transform(all_X))[:, 1]
    accuracy = float(clf.score(Xs, y))

    coef = dict(zip(feats, clf.coef_[0].tolist()))
    return {
        "proba": all_proba.tolist(),
        "coefficients": coef,
        "intercept": float(clf.intercept_[0]),
        "training_n": int(len(labeled)),
        "positive_n": int(labeled["on_track_exit"].sum()),
        "training_accuracy": round(accuracy, 3),
        "feature_means": {c: float(np.mean(X[:, i])) for i, c in enumerate(feats)},
        "feature_stds": {c: float(np.std(X[:, i]) or 1.0) for i, c in enumerate(feats)},
    }


def barrier_index_per_school(df):
    """A simple, transparent 0-100 barrier index.

    Equal-weighted mix of poverty + subgroup-flag count + SpEd/ELL/Homeless
    flags. Higher = more barriers stacking against students.
    """
    poverty = df["poverty"].fillna(df["poverty"].median()).clip(0, 50) / 50.0
    sg_count = df["subgroup_count"].fillna(0).clip(0, 5) / 5.0
    sped = df["flag_sped"].fillna(0)
    ell = df["flag_ell"].fillna(0)
    homeless = df["flag_homeless"].fillna(0)
    econ = df["flag_econ_disadv"].fillna(0)

    score = (
        0.30 * poverty
        + 0.25 * sg_count
        + 0.15 * econ
        + 0.10 * sped
        + 0.10 * ell
        + 0.10 * homeless
    ) * 100.0
    return score.round(1).tolist()


def main():
    print(f"Loading {MASTER_PATH}…")
    schools = json.loads(MASTER_PATH.read_text())
    print(f"  {len(schools)} schools")

    df = build_feature_frame(schools)
    num_cols = [
        "sps",
        "poverty",
        "trend",
        "severity",
        "subgroup_count",
    ] + [k for k, _ in SUBGROUP_FLAGS]
    medians = _impute(df, num_cols)

    print("Fitting K-means barrier clusters…")
    labels, centroids, cluster_names, cluster_feats = fit_clusters(df)
    df["cluster_id"] = labels.astype(int)
    df["cluster_label"] = df["cluster_id"].map(cluster_names)

    print("Fitting improvement-probability model…")
    improvement_feats = [
        "sps",
        "trend",
        "severity",
        "poverty",
        "subgroup_count",
        "flag_econ_disadv",
        "flag_sped",
        "flag_ell",
        "flag_black",
        "flag_hispanic",
        "flag_homeless",
    ]
    improvement = fit_improvement(df, improvement_feats)
    if improvement is None:
        print("  Not enough labels — skipping improvement model")
        df["improvement_probability"] = np.nan
    else:
        df["improvement_probability"] = [round(p * 100, 1) for p in improvement["proba"]]
        print(
            f"  Trained on {improvement['training_n']} schools "
            f"({improvement['positive_n']} positive) · "
            f"accuracy {improvement['training_accuracy']:.2f}"
        )

    print("Computing per-school barrier index…")
    df["barrier_index"] = barrier_index_per_school(df)

    # Merge back into the JSON
    by_site = {row["site_code"]: row for _, row in df.iterrows()}
    for s in schools:
        row = by_site.get(s.get("site_code"))
        if row is None:
            continue
        s["cluster_id"] = int(row["cluster_id"])
        s["cluster_label"] = str(row["cluster_label"])
        s["barrier_index"] = float(row["barrier_index"])
        prob = row["improvement_probability"]
        s["improvement_probability"] = (
            float(prob) if prob is not None and not (isinstance(prob, float) and math.isnan(prob)) else None
        )

    MASTER_PATH.write_text(json.dumps(schools, indent=2))
    print(f"Wrote per-school ML fields back to {MASTER_PATH.name}")

    model_info = {
        "generated_at": pd.Timestamp.utcnow().isoformat(),
        "kmeans": {
            "k": int(centroids.shape[0]),
            "features": cluster_feats,
            "centroids": [
                {
                    "cluster_id": int(i),
                    "label": cluster_names[i],
                    "size": int(centroids.loc[i, "size"]),
                    **{c: float(centroids.loc[i, c]) for c in cluster_feats},
                }
                for i in range(centroids.shape[0])
            ],
        },
        "improvement_model": improvement,
        "barrier_index": {
            "formula": "0.30*poverty + 0.25*subgroup_count + 0.15*ED + 0.10*SpEd + 0.10*ELL + 0.10*Homeless",
            "range": "0–100",
            "note": "Higher = more barriers stacking against students.",
        },
        "imputation_medians": medians,
    }
    MODEL_INFO_PATH.write_text(json.dumps(model_info, indent=2, default=str))
    print(f"Wrote {MODEL_INFO_PATH.name}")


if __name__ == "__main__":
    main()
