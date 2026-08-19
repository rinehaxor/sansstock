"""Bulk replace /logo.png` with /og-image.png` in all Astro page files."""
import os

pages_dir = r"d:\ProjekGabut\sansstocks\sansstocks\src\pages"
changed = []

for root, dirs, files in os.walk(pages_dir):
    for fname in files:
        if fname.endswith('.astro'):
            fpath = os.path.join(root, fname)
            with open(fpath, 'r', encoding='utf-8') as f:
                content = f.read()
            # Replace pageImage logo.png with og-image.png (only in pageImage context)
            new_content = content.replace("/logo.png`", "/og-image.png`")
            # Also fix author page where logo.png is fallback in og:image
            new_content = new_content.replace("|| `${siteUrl}/logo.png`", "|| `${siteUrl}/og-image.png`")
            if new_content != content:
                with open(fpath, 'w', encoding='utf-8') as f:
                    f.write(new_content)
                changed.append(fpath.replace(pages_dir, ''))
                print(f"Updated: {fname}")

print(f"\nTotal: {len(changed)} files updated")
