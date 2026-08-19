"""Helper script: fetch & parse multiple pages for SEO audit."""
import urllib.request
import subprocess
import sys
import json
import os

PY = os.path.join(os.path.expanduser("~"), ".claude", "skills", "seo", ".venv", "Scripts", "python.exe")
SCRIPTS = os.path.join(os.path.expanduser("~"), ".claude", "skills", "seo", "scripts")

PAGES = [
    "https://emitenhub.com",
    "https://emitenhub.com/berita",
    "https://emitenhub.com/emiten",
    "https://emitenhub.com/kategori",
]

results = {}

for url in PAGES:
    slug = url.replace("https://emitenhub.com", "").replace("/", "_") or "_home"
    tmp = os.path.join(os.environ.get("TEMP", "/tmp"), f"page{slug}.html")
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        html = urllib.request.urlopen(req, timeout=15).read().decode("utf-8")
        with open(tmp, "w", encoding="utf-8") as f:
            f.write(html)
        proc = subprocess.run(
            [PY, os.path.join(SCRIPTS, "parse_html.py"), tmp, "--url", url, "--json"],
            capture_output=True, text=True
        )
        try:
            data = json.loads(proc.stdout)
        except Exception:
            data = {"raw": proc.stdout.strip(), "error": proc.stderr.strip()}
        results[url] = data
    except Exception as e:
        results[url] = {"error": str(e)}
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)

print(json.dumps(results, indent=2, ensure_ascii=False))
