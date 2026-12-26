"""Build PainMap 3D.

1. node tools/precompute.mjs   -> data/body-male.bin, data/body-female.bin (precomputed models, gzip)
2. python build.py             -> painmap-3d.html          (web version: loads body-*.bin next to it)
                                  painmap-3d-offline.html  (single file for Windows/Android, data and 3D libraries embedded)
                                  site/                    (the live web page, published to the gh-pages branch)
"""
import base64, html, json, pathlib, re, shutil, subprocess, sys
root = pathlib.Path(__file__).parent
src = root / 'src'
if '--skip-data' not in sys.argv:
    subprocess.run(['node', str(root / 'tools' / 'precompute.mjs')], check=True)
js = "import * as THREE from 'three';\nimport { OrbitControls } from 'three/addons/controls/OrbitControls.js';\nimport { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';\n"
for name in ['a_body.js', 'b_db.js', 'c_classify.js', 'd_structures.js', 'g_loader.js', 'h_modest.js', 'f_prompt.js', 'e_app.js']:
    js += f"\n// ---- {name} ----\n" + (src / name).read_text(encoding='utf-8')
notices = html.escape((root / 'THIRD_PARTY_NOTICES.md').read_text(encoding='utf-8'))  # travels inside every shared copy
page = (src / 'page.html').read_text(encoding='utf-8').replace('<!--NOTICES-->', notices).replace('/*APP_JS*/', js)
(root / 'painmap-3d.html').write_text(page, encoding='utf-8')
for sex in ['male', 'female']:  # web version data files (base64 text; the artifact host serves text, not raw binary)
    (root / 'data' / f'body-{sex}.txt').write_text(base64.b64encode((root / 'data' / f'body-{sex}.bin').read_bytes()).decode(), encoding='ascii')
embedded = ''.join(
    f'<script type="text/plain" id="data-body-{sex}">{base64.b64encode((root / "data" / f"body-{sex}.bin").read_bytes()).decode()}</script>\n'
    for sex in ['male', 'female'])
# The web page loads the 3D libraries from jsDelivr and its lettering from Google Fonts. The single file carries the
# libraries and uses the device's own font, so it works with no internet and contacts nobody.
three = root / 'tools' / 'node_modules' / 'three'
helper = root / 'tools' / 'node_modules' / 'three-mesh-bvh'
for folder, package in ((three, 'three'), (helper, 'three-mesh-bvh')):
    wanted = re.search(package + r'@([\d.]+)/', page).group(1)
    installed = json.loads((folder / 'package.json').read_text(encoding='utf-8'))['version']
    if installed != wanted:
        raise SystemExit(f'{package} {installed} is installed in tools but the page uses {wanted}: run "npm install {package}@{wanted}" in tools')
library = {
    'three': three / 'build' / 'three.module.min.js',
    'three/addons/controls/OrbitControls.js': three / 'examples' / 'jsm' / 'controls' / 'OrbitControls.js',
    'three/addons/utils/BufferGeometryUtils.js': three / 'examples' / 'jsm' / 'utils' / 'BufferGeometryUtils.js',
    'three-mesh-bvh': helper / 'build' / 'index.module.js',
}


def carry_library(found):
    imports = json.loads(found.group(1))['imports']
    del imports['three/addons/']
    for name, path in library.items():
        imports[name] = 'data:text/javascript;base64,' + base64.b64encode(path.read_bytes()).decode()
    return '<script type="importmap">' + json.dumps({'imports': imports}) + '</script>'


offline_page, replaced = re.subn(r'<script type="importmap">(.*?)</script>', carry_library, page, count=1, flags=re.S)
if replaced != 1:
    raise SystemExit('import map not found in page.html')
offline_page, dropped = re.subn(r'<link [^>]*href="https://fonts\.googleapis\.com[^>]*>\r?\n', '', offline_page)
if dropped != 2:
    raise SystemExit(f'expected to remove 2 Google Fonts links, removed {dropped}')
def document(content):
    return ('<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'
        '<style>:root{padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}body{margin:0}[hidden]{display:none!important}</style>\n'
        '</head>\n<body>\n' + content + '\n</body>\n</html>\n')


full = document(embedded + offline_page)
(root / 'painmap-3d-offline.html').write_text(full, encoding='utf-8')
# the live web page: the same self-contained app, fetching the body data from beside it so it starts sooner
site = root / 'site'
site.mkdir(exist_ok=True)
(site / 'index.html').write_text(document(offline_page), encoding='utf-8')
(site / '.nojekyll').write_text('', encoding='utf-8')
for sex in ['male', 'female']:
    shutil.copyfile(root / 'data' / f'body-{sex}.txt', site / f'body-{sex}.txt')
print('web page', len(page) // 1024, 'KB; offline file', len(full) // 1024, 'KB')
