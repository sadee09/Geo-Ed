"""
Monthly data-refresh worker.

Re-runs the live-data fetches (LED + BLS) and the pipeline rebuild, diffs
the new master_schools.json against the previous month's snapshot, and:

  1. Writes the diff to backend/data/processed/_last_diff.json
  2. Emails the user a summary via Gmail SMTP if anything changed
  3. Updates the snapshot file so the *next* run diffs against this one

Designed to be run by GitHub Actions on a monthly cron. Works locally too:

    GMAIL_USER=you@gmail.com GMAIL_APP_PASSWORD=abcd .venv/bin/python scripts/refresh.py

Env vars:
  GMAIL_USER             — Gmail address sending the mail
  GMAIL_APP_PASSWORD     — Google app password (NOT your login password)
  NOTIFY_EMAIL           — recipient (defaults to GMAIL_USER)
  SKIP_FETCH=1           — skip the live fetches (use existing raw data)
  SKIP_EMAIL=1           — skip the email send (still writes diff)
"""

from __future__ import annotations

import json
import os
import smtplib
import subprocess
import sys
from datetime import datetime, timezone
from email.message import EmailMessage
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PROC = ROOT / "data" / "processed"
SCRIPTS = ROOT / "scripts"
MASTER = PROC / "master_schools.json"
SNAPSHOT = PROC / "_master_schools_snapshot.json"
DIFF_OUT = PROC / "_last_diff.json"

PY = sys.executable


def run(cmd: list[str]) -> int:
    """Run a subprocess and stream output."""
    print(f"\n$ {' '.join(cmd)}")
    return subprocess.call(cmd, cwd=ROOT)


def fetch_step():
    if os.environ.get("SKIP_FETCH"):
        print("SKIP_FETCH=1 — skipping live fetches")
        return
    # Live data only. LDOE xlsx files are annual and don't change month to month.
    for cmd in (
        [PY, str(SCRIPTS / "fetch_led_investments.py")],
        [PY, str(SCRIPTS / "fetch_bls_louisiana.py")],
    ):
        if run(cmd) != 0:
            print(f"  ⚠ {cmd[-1]} returned non-zero — continuing")


def rebuild_step():
    """Re-derive every downstream artifact, in pipeline order."""
    steps = [
        SCRIPTS / "build_master_school_dataset.py",
        SCRIPTS / "build_ml_features.py",
        SCRIPTS / "build_frontend_dataset.py",
        SCRIPTS / "validate.py",
    ]
    for s in steps:
        rc = run([PY, str(s)])
        if rc != 0:
            raise SystemExit(f"Pipeline step failed: {s.name} (exit {rc})")


def diff_schools(prev: list[dict], curr: list[dict]) -> dict:
    """Compare two master_schools snapshots by site_code.

    Returns a dict with:
      added            — schools in curr but not prev (with name + parish)
      removed          — schools in prev but not curr
      score_movers     — schools whose intersection_score changed by ≥5
      new_sini         — schools newly flagged with any SINI label
      cleared_sini     — schools that previously had SINI but no longer do
    """
    prev_by = {s.get("site_code"): s for s in prev}
    curr_by = {s.get("site_code"): s for s in curr}

    added = [
        {
            "site_code": c.get("site_code"),
            "school_name": c.get("school_name"),
            "parish": c.get("parish"),
            "school_system": c.get("school_system"),
            "sps_2025": c.get("sps_2025"),
            "letter_grade_2025": c.get("letter_grade_2025"),
        }
        for code, c in curr_by.items()
        if code not in prev_by
    ]
    removed = [
        {
            "site_code": p.get("site_code"),
            "school_name": p.get("school_name"),
            "parish": p.get("parish"),
        }
        for code, p in prev_by.items()
        if code not in curr_by
    ]

    movers = []
    new_sini = []
    cleared_sini = []
    for code, c in curr_by.items():
        p = prev_by.get(code)
        if not p:
            continue
        ci = c.get("intersection_score") or 0
        pi = p.get("intersection_score") or 0
        if abs(ci - pi) >= 5:
            movers.append(
                {
                    "site_code": code,
                    "school_name": c.get("school_name"),
                    "parish": c.get("parish"),
                    "prev_intersection": round(pi, 1),
                    "curr_intersection": round(ci, 1),
                    "delta": round(ci - pi, 1),
                }
            )
        c_sini = c.get("sini_worst_label_short")
        p_sini = p.get("sini_worst_label_short")
        if c_sini and not p_sini:
            new_sini.append(
                {
                    "site_code": code,
                    "school_name": c.get("school_name"),
                    "parish": c.get("parish"),
                    "label": c_sini,
                }
            )
        elif p_sini and not c_sini:
            cleared_sini.append(
                {
                    "site_code": code,
                    "school_name": c.get("school_name"),
                    "parish": c.get("parish"),
                    "prev_label": p_sini,
                }
            )

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "counts": {
            "added": len(added),
            "removed": len(removed),
            "score_movers": len(movers),
            "new_sini": len(new_sini),
            "cleared_sini": len(cleared_sini),
        },
        "added": added,
        "removed": removed,
        "score_movers": movers,
        "new_sini": new_sini,
        "cleared_sini": cleared_sini,
    }


def is_diff_empty(diff: dict) -> bool:
    c = diff["counts"]
    return all(v == 0 for v in c.values())


def render_email(diff: dict) -> tuple[str, str]:
    c = diff["counts"]
    subject_parts = []
    if c["added"]:
        subject_parts.append(f"{c['added']} new schools")
    if c["new_sini"]:
        subject_parts.append(f"{c['new_sini']} new SINI flags")
    if c["score_movers"]:
        subject_parts.append(f"{c['score_movers']} score movers")
    if not subject_parts:
        subject_parts.append("no changes")
    subject = "[LA Schools] " + ", ".join(subject_parts) + f" — {datetime.utcnow():%B %Y}"

    lines = [
        "Monthly Louisiana school data refresh.",
        "",
        f"Generated: {diff['generated_at']}",
        "",
        "Summary:",
    ]
    for k, v in c.items():
        lines.append(f"  • {k.replace('_', ' ')}: {v}")
    lines.append("")

    def section(name: str, rows: list[dict], render):
        if not rows:
            return
        lines.append(f"--- {name} ({len(rows)}) ---")
        for r in rows[:10]:
            lines.append("  " + render(r))
        if len(rows) > 10:
            lines.append(f"  … and {len(rows) - 10} more")
        lines.append("")

    section(
        "New schools",
        diff["added"],
        lambda r: f"{r['school_name']} ({r.get('parish') or 'Unknown'} · {r.get('school_system') or '—'})",
    )
    section(
        "Removed schools",
        diff["removed"],
        lambda r: f"{r['school_name']} ({r.get('parish') or 'Unknown'})",
    )
    section(
        "Newly flagged SINI",
        diff["new_sini"],
        lambda r: f"{r['school_name']} — {r['label']} ({r.get('parish') or 'Unknown'})",
    )
    section(
        "Cleared SINI flags",
        diff["cleared_sini"],
        lambda r: f"{r['school_name']} (was {r['prev_label']}, {r.get('parish') or 'Unknown'})",
    )
    section(
        "Big intersection score movers (|Δ| ≥ 5)",
        diff["score_movers"],
        lambda r: f"{r['school_name']}: {r['prev_intersection']} → {r['curr_intersection']} (Δ {r['delta']})",
    )

    lines.append("--")
    lines.append("Run by backend/scripts/refresh.py · diff at backend/data/processed/_last_diff.json")
    return subject, "\n".join(lines)


def send_email(subject: str, body: str) -> bool:
    if os.environ.get("SKIP_EMAIL"):
        print("SKIP_EMAIL=1 — skipping send")
        return False
    user = os.environ.get("GMAIL_USER")
    pw = os.environ.get("GMAIL_APP_PASSWORD")
    to = os.environ.get("NOTIFY_EMAIL") or user
    if not user or not pw:
        print("⚠ GMAIL_USER / GMAIL_APP_PASSWORD not set — skipping email")
        return False

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = user
    msg["To"] = to
    msg.set_content(body)

    print(f"Sending email to {to}…")
    with smtplib.SMTP_SSL("smtp.gmail.com", 465) as smtp:
        smtp.login(user, pw)
        smtp.send_message(msg)
    print("  ✓ email sent")
    return True


def main():
    print(f"=== Louisiana schools data refresh @ {datetime.utcnow().isoformat()}Z ===")
    fetch_step()
    rebuild_step()

    curr = json.loads(MASTER.read_text())
    if SNAPSHOT.exists():
        prev = json.loads(SNAPSHOT.read_text())
        diff = diff_schools(prev, curr)
    else:
        # First run — treat everything as "added" only for reporting
        print("No prior snapshot found — treating this run as baseline.")
        diff = {
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "counts": {
                "added": 0,
                "removed": 0,
                "score_movers": 0,
                "new_sini": 0,
                "cleared_sini": 0,
            },
            "added": [],
            "removed": [],
            "score_movers": [],
            "new_sini": [],
            "cleared_sini": [],
            "note": "baseline snapshot — no diff to compute",
        }

    DIFF_OUT.write_text(json.dumps(diff, indent=2))
    print(f"\nWrote diff → {DIFF_OUT.relative_to(ROOT)}")
    print(f"  counts: {diff['counts']}")

    if is_diff_empty(diff):
        print("No material changes this cycle.")
    else:
        subject, body = render_email(diff)
        print(f"\n--- email preview ---\n{subject}\n\n{body[:600]}…")
        send_email(subject, body)

    # Save snapshot for next month
    SNAPSHOT.write_text(json.dumps(curr, indent=2))
    print(f"\nSnapshot updated → {SNAPSHOT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
