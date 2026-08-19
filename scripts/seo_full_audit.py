"""Full SEO audit for emitenhub.com using claude-seo parse_html.py script."""
import sys, os, json, subprocess, tempfile
sys.stdout.reconfigure(encoding='utf-8')

VENV_PY = os.path.expanduser(r"~\.claude\skills\seo\.venv\Scripts\python.exe")
PARSE_HTML = os.path.expanduser(r"~\.claude\skills\seo\scripts\parse_html.py")

try:
    import requests
except ImportError:
    subprocess.run([VENV_PY, "-m", "pip", "install", "requests", "-q"])
    import requests

URLS = [
    "https://emitenhub.com",
    "https://emitenhub.com/emiten/BBRI",
    "https://emitenhub.com/artikel",
    "https://emitenhub.com/robots.txt",
    "https://emitenhub.com/sitemap-index.xml",
    "https://emitenhub.com/sitemap.xml",
]
HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; SEOAuditBot/1.0)"}

def fetch(url):
    try:
        r = requests.get(url, headers=HEADERS, timeout=15)
        return r.text, r.status_code
    except Exception as e:
        return None, 0

def parse_html(html, url):
    with tempfile.NamedTemporaryFile(mode='w', suffix='.html', encoding='utf-8', delete=False) as f:
        f.write(html)
        tmp = f.name
    try:
        r = subprocess.run([VENV_PY, PARSE_HTML, tmp, "--url", url, "--json"],
                           capture_output=True, text=True, encoding='utf-8')
        if r.returncode == 0 and r.stdout.strip():
            return json.loads(r.stdout)
    except Exception as e:
        print(f"  parse error: {e}")
    finally:
        os.unlink(tmp)
    return None

def chk(val, label):
    print(f"    {'[OK]' if val else '[!!]'} {label}: {str(val)[:100] if val else 'MISSING'}")

def audit(url):
    print(f"\n{'='*60}\nAUDITING: {url}\n{'='*60}")
    html, status = fetch(url)
    if not html:
        print(f"  GAGAL FETCH status={status}")
        return None
    print(f"  HTTP Status: {status}")

    # Raw files
    if 'robots.txt' in url or url.endswith('.xml'):
        for ln in html.splitlines()[:35]:
            print(f"  {ln}")
        return {"_raw": True}

    d = parse_html(html, url)
    if not d:
        print("  parse_html.py gagal / no output")
        return None

    print()
    chk(d.get('title'), 'title')
    desc = d.get('meta_description','')
    print(f"    [{'OK' if desc else '!!'}] meta_desc ({len(desc)} chars): {desc[:100]}")
    chk(d.get('canonical'), 'canonical')
    chk(d.get('robots'), 'robots meta')

    og = d.get('og') or {}
    print(f"\n  OPEN GRAPH:")
    for k,v in og.items():
        print(f"    {'[OK]' if v else '[!!]'} {k}: {str(v)[:90]}")
    og_img = og.get('og:image','')
    if 'og-image.png' in og_img: print(f"    [OK] og:image pakai og-image.png")
    elif 'logo.png' in og_img:   print(f"    [!!] og:image masih logo.png (belum deploy)")
    elif not og_img:              print(f"    [!!] og:image MISSING!")

    tw = d.get('twitter') or {}
    print(f"\n  TWITTER: {'[OK] ' + tw.get('twitter:card','') if tw else '[!!] MISSING'}")

    h1s = d.get('h1',[])
    print(f"\n  H1 ({len(h1s)}): {h1s[:2]}")

    schemas = d.get('schema') or d.get('json_ld') or d.get('structured_data') or []
    ss = json.dumps(schemas)
    stypes = []
    for s in schemas:
        if isinstance(s, dict):
            t = s.get('@type','')
            if isinstance(t, list): stypes.extend(t)
            elif t: stypes.append(t)
            for g in (s.get('@graph') or []):
                gt = g.get('@type','')
                if gt: stypes.append(gt)
    print(f"\n  SCHEMA TYPES: {stypes or 'NONE'}")
    print(f"  GEO/AEO SIGNALS:")
    for sig in ['speakable','about','mentions','NewsArticle','BreadcrumbList','SearchAction','Corporation']:
        print(f"    {'[OK]' if sig in ss else '[--]'} {sig}")

    hreflang = d.get('hreflang',[])
    print(f"\n  HREFLANG: {'[OK] '+str(hreflang) if hreflang else '[--] none (single-lang OK)'}")

    imgs = d.get('images') or {}
    if imgs and isinstance(imgs, dict):
        print(f'  IMAGES: total={imgs.get("total",0)}, missing_alt={imgs.get("missing_alt",0)}')
    elif imgs and isinstance(imgs, list):
        no_alt = sum(1 for im in imgs if isinstance(im, dict) and not im.get('alt'))
        print(f'  IMAGES: total={len(imgs)}, missing_alt={no_alt}')

    return d

# ── RUN ─────────────────────────────────────────────────────────────────────
results = {}
for url in URLS:
    results[url] = audit(url)

# ── SUMMARY ─────────────────────────────────────────────────────────────────
print(f"\n\n{'='*60}\nSUMMARY - emitenhub.com SEO Audit\n{'='*60}")
issues, ok = [], []
for url, d in results.items():
    if d is None:
        issues.append(f"FAIL  {url}")
        continue
    if d.get('_raw'):
        ok.append(f"OK    {url}")
        continue
    og_img = (d.get('og') or {}).get('og:image','')
    has_issue = False
    if 'logo.png' in og_img:
        issues.append(f"WARN  {url} - og:image masih logo.png (belum deploy)")
        has_issue = True
    if not d.get('canonical'):
        issues.append(f"WARN  {url} - canonical MISSING")
        has_issue = True
    if not d.get('meta_description'):
        issues.append(f"WARN  {url} - meta desc MISSING")
        has_issue = True
    if not has_issue:
        ok.append(f"OK    {url}")

for o in ok: print(f"  {o}")
if issues:
    print(f"\nISSUES:")
    for i in issues: print(f"  {i}")
else:
    print(f"\nSemua OK - tidak ada issue kritikal!")
