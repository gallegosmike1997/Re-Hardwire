#!/usr/bin/env python3
"""AI security triage.

Fetches open CodeQL code-scanning alerts, classifies them with the
Mistral API when MISTRAL_API_KEY is set (heuristic fallback otherwise),
writes triage-report.json / triage-report.md plus the job step summary,
and in fix mode drafts patch PRs for AI-proposed fixes.

Safety rules for drafted patches:
- always a new branch + PR, never a direct push to an existing branch
- diffs are applied with `git apply --check` first and must pass frontend
  lint/typecheck when they touch frontend/
- diffs touching .github/ are rejected so the pipeline cannot edit itself
- at most MAX_FIX_PRS patch PRs per run (default 5)

Requires only git, python3 and GITHUB_TOKEN with security-events read
plus contents/pull-requests write in fix mode.
"""
import json
import os
import re
import subprocess
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

REPO = os.environ.get("GITHUB_REPOSITORY", "")
API_URL = os.environ.get("GITHUB_API_URL", "https://api.github.com").rstrip("/")
GH_TOKEN = os.environ.get("GH_TOKEN", "")
MISTRAL_KEY = os.environ.get("MISTRAL_API_KEY", "")
MISTRAL_MODEL = os.environ.get("MISTRAL_MODEL", "mistral-large-latest")
AUTO_FIX = os.environ.get("AUTO_FIX", "false").strip().lower() in ("1", "true", "yes")
MAX_FIX_PRS = int(os.environ.get("MAX_FIX_PRS", "5"))
MAX_FINDINGS = int(os.environ.get("MAX_FINDINGS", "15"))
MAX_PATCH_CHARS = 20000
SUMMARY = os.environ.get("GITHUB_STEP_SUMMARY", "")

OUT_JSON = Path("triage-report.json")
OUT_MD = Path("triage-report.md")

SYSTEM_PROMPT = (
    "You are an application-security triage assistant reviewing static-analysis "
    "findings from CodeQL for this repository. Judge each finding in context: "
    "exploitability, data sensitivity, and whether the flagged pattern is "
    "intentional (test scaffolding, non-crypto randomness, etc.). Respond ONLY "
    "with a JSON object of the shape {\"findings\": [...]}. For each finding "
    "return: id, verdict (true_positive | likely_false_positive | needs_review), "
    "priority (high | medium | low), rationale (1-2 sentences), fix_summary "
    "(short description or empty). Additionally include patch (a minimal "
    "unified diff with a/ b/ prefixes) ONLY when the fix is small, mechanical "
    "and you are confident; never propose dependency changes, never touch "
    "paths under .github/, and omit patch entirely when unsure."
)


def run(cmd, input_text=None, check=True):
    proc = subprocess.run(
        cmd, input=input_text, capture_output=True, text=True
    )
    if check and proc.returncode != 0:
        raise RuntimeError(
            f"command failed ({proc.returncode}): {' '.join(cmd)}\n{proc.stderr.strip()}"
        )
    return proc


def api_request(method, path, body=None):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(
        f"{API_URL}/{path.lstrip('/')}",
        data=data,
        headers={
            "Authorization": f"Bearer {GH_TOKEN}",
            "Accept": "application/vnd.github+json",
            "Content-Type": "application/json",
            "User-Agent": "ai-security-triage",
        },
        method=method,
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        raw = resp.read().decode("utf-8")
    return json.loads(raw) if raw else None


def fetch_alerts():
    alerts, page = [], 1
    while page <= 5:
        batch = api_request(
            "GET",
            f"repos/{REPO}/code-scanning/alerts?state=open&per_page=100&page={page}",
        )
        if not batch:
            break
        alerts.extend(batch)
        if len(batch) < 100:
            break
        page += 1
    return alerts


def snippet_for(path, line, width=5, max_chars=1200):
    try:
        text = Path(path).read_text(encoding="utf-8", errors="replace")
    except OSError:
        return ""
    lines = text.splitlines()
    if not lines:
        return ""
    start = max(0, (line or 1) - width - 1)
    end = min(len(lines), (line or 1) + width + 5)
    chunk = "\n".join(
        f"{i + 1}: {lines[i]}" for i in range(start, end)
    )
    return chunk[:max_chars]


def compact(alert):
    inst = alert.get("most_recent_instance") or {}
    loc = inst.get("location") or {}
    rule = alert.get("rule") or {}
    path = loc.get("path", "")
    line = loc.get("start_line", 0)
    return {
        "id": alert.get("number"),
        "rule": rule.get("id", "unknown"),
        "severity": rule.get("security_severity_level")
        or rule.get("severity")
        or "unknown",
        "message": (inst.get("message") or {}).get("text", ""),
        "path": path,
        "line": line,
        "url": alert.get("html_url", ""),
        "snippet": snippet_for(path, line),
        "production_path": not re.search(
            r"(^|/)(scripts?|tests?|__tests__|fixtures|build|dist)(/|$)", path
        ),
    }


def heuristic_verdict(f):
    rule = f["rule"]
    if rule == "js/missing-origin-check":
        verdict, priority = "true_positive", "high"
        rationale = (
            "Message handlers without origin checks allow cross-origin "
            "script injection; validate event.origin against an allowlist."
        )
    elif rule == "js/insecure-randomness":
        verdict = "needs_review"
        priority = "medium" if f["production_path"] else "low"
        rationale = (
            "Math.random is only a defect if the value is used for security "
            "purposes (tokens, ids that must be unguessable). Confirm usage."
        )
    elif rule in ("js/insecure-temporary-file", "js/http-to-file-access"):
        verdict = "needs_review"
        priority = "low" if not f["production_path"] else "medium"
        rationale = (
            "Common in local test tooling; still worth tightening if the "
            "script ever runs against untrusted input."
        )
    else:
        verdict = "needs_review"
        priority = "medium" if f["severity"] in ("error", "high", "critical") else "low"
        rationale = "No heuristic for this rule; manual review recommended."
    return {
        "verdict": verdict,
        "priority": priority,
        "rationale": rationale,
        "fix_summary": "",
        "patch": "",
        "source": "heuristic",
    }


def mistral_triage(findings):
    body = {
        "model": MISTRAL_MODEL,
        "temperature": 0.2,
        "max_tokens": 4000,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {
                "role": "user",
                "content": (
                    "Triage these CodeQL findings.\n"
                    + json.dumps(findings, indent=1)
                ),
            },
        ],
    }
    req = urllib.request.Request(
        "https://api.mistral.ai/v1/chat/completions",
        data=json.dumps(body).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {MISTRAL_KEY}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=180) as resp:
        payload = json.loads(resp.read().decode("utf-8"))
    content = payload["choices"][0]["message"]["content"]
    content = re.sub(r"^```(?:json)?|```$", "", content.strip(), flags=re.M)
    data = json.loads(content)
    return {item.get("id"): item for item in data.get("findings", [])}


VALID_VERDICTS = {"true_positive", "likely_false_positive", "needs_review"}


def merge(finding, ai):
    base = heuristic_verdict(finding)
    if not ai:
        return base
    base["source"] = "mistral"
    base["verdict"] = ai.get("verdict") if ai.get("verdict") in VALID_VERDICTS else base["verdict"]
    if ai.get("priority") in ("high", "medium", "low"):
        base["priority"] = ai["priority"]
    base["rationale"] = ai.get("rationale") or base["rationale"]
    base["fix_summary"] = ai.get("fix_summary") or ""
    patch = ai.get("patch") or ""
    base["patch"] = patch if len(patch) <= MAX_PATCH_CHARS else ""
    return base


def patch_paths(patch):
    return re.findall(r"^\+\+\+ b/(.+)$", patch, flags=re.M)


def draft_pr(finding, triage):
    patch = triage.get("patch", "")
    paths = patch_paths(patch)
    if not patch or not paths:
        return {"status": "skipped: no usable patch"}
    if any(p.startswith(".github/") for p in paths):
        return {"status": "skipped: patch touches .github/"}
    slug = re.sub(r"[^a-z0-9]+", "-", finding["rule"].lower()).strip("-")
    branch = f"security/ai-fix/{slug}-{finding['id']}"
    start = run(["git", "rev-parse", "HEAD"]).stdout.strip()
    try:
        run(["git", "checkout", "-b", branch])
        result = run(["git", "apply", "--check", "-"], input_text=patch, check=False)
        if result.returncode != 0:
            return {"status": f"skipped: diff did not apply ({result.stderr.strip()[:200]})"}
        run(["git", "apply", "-"], input_text=patch)
        if any(p.startswith("frontend/") for p in paths):
            for npm in (["ci"], ["run", "lint"], ["run", "typecheck"]):
                proc = run(["npm", *npm, "--prefix", "frontend"], check=False)
                if proc.returncode != 0:
                    return {
                        "status": f"skipped: frontend check failed ({' '.join(npm)})"
                    }
        run(["git", "add", "-A"])
        run(
            [
                "git",
                "-c",
                "user.name=ai-security-triage[bot]",
                "-c",
                "user.email=actions@users.noreply.github.com",
                "commit",
                "-m",
                (
                    f"security: AI-drafted fix for {finding['rule']} "
                    f"(alert #{finding['id']})\n\n"
                    "Auto-generated by the AI security triage workflow.\n"
                    "Requires human review before merge."
                ),
            ]
        )
        run(["git", "push", "origin", branch])
        title = f"security(ai): fix {finding['rule']} (alert #{finding['id']})"
        body = (
            f"AI-drafted fix for CodeQL alert "
            f"[#{finding['id']}]({finding['url']}) ({finding['severity']}).\n\n"
            f"**Verdict:** {triage['verdict']}\n\n"
            f"**Rationale:** {triage['rationale']}\n\n"
            f"**Fix:** {triage.get('fix_summary') or 'see diff'}\n\n"
            "⚠ AI-generated patch — review carefully. CI (lint/typecheck/CodeQL) "
            "must pass before merge."
        )
        pr = api_request(
            "POST",
            f"repos/{REPO}/pulls",
            {
                "title": title,
                "head": branch,
                "base": "main",
                "body": body,
            },
        )
        return {"status": f"pr opened (#{pr['number']})", "branch": branch, "title": title}
    except RuntimeError as exc:
        return {"status": f"error: {str(exc)[:200]}"}
    finally:
        run(["git", "checkout", start], check=False)
        run(["git", "reset", "--hard", start], check=False)
        run(["git", "clean", "-fd"], check=False)


def write_reports(findings, ai_status, fixes):
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    rows = []
    for f in findings:
        t = f["triage"]
        fix = fixes.get(f["id"], {})
        rows.append(
            {
                "id": f["id"],
                "rule": f["rule"],
                "severity": f["severity"],
                "verdict": t["verdict"],
                "priority": t["priority"],
                "location": f"{f['path']}:{f['line']}",
                "rationale": t["rationale"],
                "fix": fix.get("status", "not attempted"),
                "url": f["url"],
                "source": t["source"],
            }
        )
    OUT_JSON.write_text(
        json.dumps(
            {"generated_at": now, "repository": REPO, "ai_status": ai_status, "findings": rows},
            indent=2,
        ),
        encoding="utf-8",
    )
    lines = [
        "# AI security triage",
        "",
        f"Generated {now} | AI status: **{ai_status}** | findings: {len(rows)}",
        "",
        "| Alert | Rule | Severity | Verdict | Priority | Location | Fix |",
        "|---|---|---|---|---|---|---|",
    ]
    for r in rows:
        lines.append(
            f"| [#{r['id']}]({r['url']}) | {r['rule']} | {r['severity']} "
            f"| {r['verdict']} | {r['priority']} | `{r['location']}` | {r['fix']} |"
        )
    lines += ["", "## Rationale", ""]
    for r in rows:
        lines.append(f"- **#{r['id']} {r['rule']}** ({r['source']}): {r['rationale']}")
    report = "\n".join(lines) + "\n"
    OUT_MD.write_text(report, encoding="utf-8")
    if SUMMARY:
        with open(SUMMARY, "a", encoding="utf-8") as fh:
            fh.write(report)
    return rows


def main():
    if not REPO or not GH_TOKEN:
        print("GITHUB_REPOSITORY and GH_TOKEN are required", file=sys.stderr)
        return 1
    alerts = fetch_alerts()
    if not alerts:
        print("No open code-scanning alerts; nothing to triage.")
        return 0
    findings = [compact(a) for a in alerts[:MAX_FINDINGS]]
    if len(alerts) > MAX_FINDINGS:
        print(f"Note: {len(alerts)} open alerts, triaging first {MAX_FINDINGS}.")

    ai_status = "skipped: MISTRAL_API_KEY not set (heuristic triage only)"
    ai_by_id = {}
    if MISTRAL_KEY:
        try:
            ai_by_id = mistral_triage(findings)
            ai_status = f"ok ({MISTRAL_MODEL}, {len(ai_by_id)} classified)"
        except Exception as exc:  # noqa: BLE001 - report any AI failure in the summary
            ai_status = f"failed: {str(exc)[:200]} (heuristic triage used)"

    for f in findings:
        f["triage"] = merge(f, ai_by_id.get(f["id"]))

    fixes = {}
    if AUTO_FIX:
        candidates = [f for f in findings if f["triage"].get("patch")]
        print(f"Auto-fix enabled: {len(candidates)} patch candidate(s).")
        for f in candidates[:MAX_FIX_PRS]:
            fixes[f["id"]] = draft_pr(f, f["triage"])
            print(f"alert #{f['id']}: {fixes[f['id']]['status']}")
    else:
        print("Auto-fix disabled for this run (triage report only).")

    rows = write_reports(findings, ai_status, fixes)
    counts = {}
    for r in rows:
        counts[r["verdict"]] = counts.get(r["verdict"], 0) + 1
    print("Triage complete:", json.dumps(counts))
    return 0


if __name__ == "__main__":
    sys.exit(main())
