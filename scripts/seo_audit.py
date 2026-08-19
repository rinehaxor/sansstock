"""Helper: fetch live pages, run parse_html, write full audit JSON."""
import urllib.request
import subprocess
import sys
import json
import os
import tempfile

PY = os.path.join(os.path.expanduser("~"), ".claude", "skills", "seo", ".venv", "Scripts", "python.exe")
SCRIPTS = os.path.join(os.path.expanduser("~"), ".claude", "skills", "seo", "scripts")

PAGES = {
    "home":    "https://emitenhub.com",
    "emiten":  "https://emitenhub.com/emiten",
    "emiten_bbri": "https://emitenhub.com/emiten/BBRI",
    "artikel": "https://emitenhub.com/artikel",
}

results = {}

for name, url in PAGES.items():
    tmp = os.path.join(tempfile.gettempdir(), f"page_{name}.html")
    try:
        req = urllib.request.Request(url, headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
        })
        html = urllib.request.urlopen(req, timeout=20).read().decode("utf-8")
        with open(tmp, "w", encoding="utf-8") as f:
            f.write(html)
        proc = subprocess.run(
            [PY, os.path.join(SCRIPTS, "parse_html.py"), tmp, "--url", url, "--json"],
            capture_output=True, text=True, timeout=30
        )
        try:
            data = json.loads(proc.stdout)
        except Exception:
            data = {"raw_stdout": proc.stdout.strip()[:2000], "stderr": proc.stderr.strip()[:500]}
        # Extract key signals only
        results[name] = {
            "url": url,
            "title": data.get("title", "MISSING"),
            "meta_description": data.get("meta_description", "MISSING"),
            "canonical": data.get("canonical", "MISSING"),
            "meta_robots": data.get("meta_robots", "MISSING"),
            "h1": data.get("h1", []),
            "og": {k: v for k, v in (data.get("open_graph") or {}).items()},
            "schema_types": [s.get("@type") for s in (data.get("schema") or [])],
            "word_count": data.get("word_count", 0),
            "hreflang": data.get("hreflang", []),
        }
    except Exception as e:
        results[name] = {"url": url, "error": str(e)}
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)

print(json.dumps(results, indent=2, ensure_ascii=False))
