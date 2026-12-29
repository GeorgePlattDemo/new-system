"""Validate maintained navigation and approved README bytes across the tested owners.
Immutable source links retain their revisions; current main links resolve against
these exact checkouts. This checks destinations, not the truth of every claim.
"""
from pathlib import Path
from urllib.parse import unquote, urlsplit
from html import unescape
import hashlib
import os
import re
import subprocess

SYSTEM = Path(__file__).resolve().parents[1]
ROOTS = {
    'new-system': SYSTEM,
    'store-zero': Path(os.environ.get('STORE_ZERO_ROOT', '/tmp/store-zero-main')).resolve(),
    '3d-solutions-program': Path(os.environ.get('PROGRAM_ROOT', SYSTEM / '.program')).resolve(),
}
FROZEN = {
    'new-system': '7bdde70dc05f20ea446d21b2d85baf958f1bc146',
    'store-zero': 'd15de599d9f86f7354b7a92f56d8ca4136de7ea8',
    '3d-solutions-program': 'da0eea7633c33f516ea68859e406227707e03b56',
}
# Pinned historical checkouts retain their historical approved README bytes.
# An exact source revision determines the expected identity; never move a pin
# or substitute current-main README bytes merely to satisfy this assertion.
# Documentary current proof has its own reviewed Store commit. The runtime
# checkout in ROOTS remains fixed to System's independently inspected Store.
# The new definitions source is documentary only, separate from the original Program and Store pins.
PROGRAM_DEFINITIONS_ROOT = Path(os.environ.get('PROGRAM_DEFINITIONS_ROOT', SYSTEM / '.program-definitions')).resolve()
PROGRAM_DEFINITIONS_COMMIT = '44d4e43a5dffcf42cdcb5ff715027c355864c4f2'
PROGRAM_DEFINITIONS_BLOB = '67ef0b248ee6f9efceeae2ec671a02c987e9b2a5'
SYSTEM_PREDECESSOR_BLOB = '8c9ecaae571b9063415ad3e425cda546d83649f8'
STORE_DOCS_ROOT = Path(os.environ.get('STORE_DOCS_ROOT', SYSTEM / '.store-zero-docs')).resolve()
STORE_DOCS_COMMIT = 'c4cd6b0d520005bde63223fb7b87b7e6c722d583'
STORE_DOCS_README_BLOB = 'd15de599d9f86f7354b7a92f56d8ca4136de7ea8'
STORE_DOCS_PROOF_BLOB = '0cbd5a067250ca394b92529d75c0e009a56e3e89'
STORE_CURRENT_PROOF_PATH = 'PROJECT-1-CURRENT-DIGITAL-MANUFACTURING-PROOF.md'

FROZEN_PINNED = {
    'store-zero': {
        '10d36c09ff6e0dac3c098a004821efea81a2b58d': 'f4d4abdf01a78d4cdb180e97b8d04765647ccc02',
    },
    '3d-solutions-program': {
        'ab23b32fa4b72aece9d0a43f60806d9b2cca0a88': 'de9a5437c5cb453633eff87b737017aa9ea884de',
    },
}

def anchors(text):
    text = re.sub(r'^```[^\n]*\n.*?^```[^\n]*$', '', text, flags=re.M | re.S)
    counts, result = {}, set()
    for title in re.findall(r'^#{1,6} (.+)$', text, re.M):
        base = re.sub(r'[^\w -]', '', title.lower()).replace(' ', '-')
        n = counts.get(base, 0)
        result.add(base + (f'-{n}' if n else ''))
        counts[base] = n + 1
    return result

errors, checked = [], 0

def check(repo, path, target, *, resource=False):
    global checked
    url = urlsplit(unescape(unquote(target)))
    dest = None
    if not url.scheme and not url.netloc:
        if resource and re.search(r'[$<>+{}\\]', url.path):
            return # A computed URL is checked after actual browser navigation.
        if resource and url.path.startswith('/api/'):
            return # Server endpoints are exercised over HTTP by browser acceptance.
        dest = (SYSTEM / 'public' / url.path.lstrip('/')) if resource and url.path.startswith('/') else (path.parent / url.path).resolve() if url.path else path
    elif url.netloc == 'github.com':
        parts = url.path.strip('/').split('/')
        if len(parts) >= 2 and parts[0] == 'GeorgePlattDemo' and parts[1] in ROOTS:
            if len(parts) == 2:
                dest = ROOTS[parts[1]] / 'README.md'
            elif len(parts) >= 5 and parts[2] in {'blob', 'tree'} and parts[3] == 'main':
                subpath = '/'.join(parts[4:])
                if parts[1] == '3d-solutions-program' and subpath == 'docs/DEFINITIONS.md':
                    dest = PROGRAM_DEFINITIONS_ROOT / subpath
                else:
                    dest = (STORE_DOCS_ROOT if parts[1] == 'store-zero' and subpath == STORE_CURRENT_PROOF_PATH else ROOTS[parts[1]]) / subpath
    if dest is None:
        return # External and immutable sources retain their own identities.
    checked += 1
    if not dest.exists():
        errors.append(f'{repo}/{path.relative_to(ROOTS[repo])}: missing {target}')
    elif url.fragment and dest.suffix in {'.md', '.html'}:
        text = dest.read_text()
        ids = anchors(text) if dest.suffix == '.md' else set(re.findall(r'\bid=["\x27]([^"\x27]+)', text))
        if dest.name == 'README.md':
            ids.add('readme') # GitHub's repository README container.
        if url.fragment not in ids:
            errors.append(f'{repo}/{path.relative_to(ROOTS[repo])}: missing heading {target}')

# Test the exact candidate (not current main or a local copy) while the common activation PR awaits review.
# The historical System vocabulary and historical Program checkout remain independently checked.
if not PROGRAM_DEFINITIONS_ROOT.is_dir():
    raise SystemExit('Missing Program definitions documentary checkout')
defs_head = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=PROGRAM_DEFINITIONS_ROOT, text=True).strip()
assert defs_head == PROGRAM_DEFINITIONS_COMMIT, 'Program definitions checkout differs from reviewed revision'
assert not subprocess.check_output(['git', 'status', '--porcelain'], cwd=PROGRAM_DEFINITIONS_ROOT, text=True).strip(), 'Program definitions checkout not clean'
for path, expected in [(PROGRAM_DEFINITIONS_ROOT / 'docs/DEFINITIONS.md', PROGRAM_DEFINITIONS_BLOB),
                       (SYSTEM / 'docs/DEFINITIONS.md', SYSTEM_PREDECESSOR_BLOB)]:
    raw = path.read_bytes()
    assert hashlib.sha1(f'blob {len(raw)}\0'.encode() + raw).hexdigest() == expected, f'Definition byte identity changed: {path}'
assert 'Controlling Program-wide definitions release · STB-DEFINITIONS-2.0' in (PROGRAM_DEFINITIONS_ROOT / 'docs/DEFINITIONS.md').read_text(), 'Reviewed activation release line absent'

# The current public proof is checked against an exact Store documentary
# checkout, never against the old executable runtime and never by skipping links.
if not STORE_DOCS_ROOT.is_dir():
    raise SystemExit('Missing Store documentary proof checkout')
docs_head = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=STORE_DOCS_ROOT, text=True).strip()
assert docs_head == STORE_DOCS_COMMIT, 'Store documentary proof checkout differs from approved revision'
for filename, sha in [('README.md', STORE_DOCS_README_BLOB), (STORE_CURRENT_PROOF_PATH, STORE_DOCS_PROOF_BLOB)]:
    b = (STORE_DOCS_ROOT / filename).read_bytes()
    assert hashlib.sha1(f'blob {len(b)}\0'.encode() + b).hexdigest() == sha, 'Store documentary proof identity changed: ' + filename
assert not subprocess.check_output(['git', 'status', '--porcelain'], cwd=STORE_DOCS_ROOT, text=True).strip(), 'Store documentary checkout not clean'

for repo, root in ROOTS.items():
    readme = (root / 'README.md').read_bytes() # Missing owner checkout is a failure.
    checkout_sha = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=root, text=True).strip()
    expected_readme_sha = FROZEN_PINNED.get(repo, {}).get(checkout_sha, FROZEN[repo])
    assert hashlib.sha1(f'blob {len(readme)}\0'.encode() + readme).hexdigest() == expected_readme_sha, f'{repo}: root README freeze violated at {checkout_sha}'
    # Tracked paths include current and sealed evidence without walking generated dependencies.
    for name in subprocess.check_output(['git', 'ls-files'], cwd=root, text=True).splitlines():
        path = root / name
        if path.suffix == '.md':
            text = path.read_text()
            for target in re.findall(r'\]\(([^)\s]+)\)', text):
                check(repo, path, target)
        elif repo != 'new-system' or not name.startswith('public/live/') or path.suffix not in {'.html', '.js', '.mjs', '.css'}:
            continue
        else:
            text = path.read_text()
        # Include JavaScript-inserted guide links, raw citations and HTML navigation.
        for target in re.findall(r'https?://[^\s<>"\x27`\\)\]}]+', text):
            check(repo, path, target.rstrip('.,;:'))
        if repo == 'new-system' and name.startswith('public/live/'):
            for target in re.findall(r'\b(?:src|href|data-[\w-]*artifact)\s*=\s*["\x27]([^"\x27]+)', text):
                check(repo, path, target, resource=True)
            for target in re.findall(r'(?:\bfrom\s*|\bimport\s*\(?)["\x27](\.[^"\x27]+)', text):
                check(repo, path, target, resource=True)
if errors:
    raise SystemExit('\n'.join(errors))
print(f'PASS: {checked} current local/cross-repository destinations; all three root READMEs frozen')
