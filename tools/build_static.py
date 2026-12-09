"""Convierte el espejo de WordPress (download/) en un sitio estático (site/).

Uso: python3 -I tools/build_static.py download site
"""
import os
import re
import shutil
import sys
import urllib.parse

HOST = 'cleans-chile-detailing-car-bccc60.flowcode-ai.cl'  # host de origen (WordPress)
SRC, OUT = sys.argv[1], sys.argv[2]

# 1) Copiar y renombrar archivos con query string (style.css?ver=1.css -> style.css)
if os.path.exists(OUT):
    shutil.rmtree(OUT)
shutil.copytree(SRC, OUT)
for root, _, files in os.walk(OUT):
    for f in files:
        if '?' in f:
            base = f.split('?')[0]
            src = os.path.join(root, f)
            dst = os.path.join(root, base)
            if base == 'index.html' or os.path.exists(dst):
                os.remove(src)  # variantes filtradas (?include_category=...) o duplicados
            else:
                os.rename(src, dst)
shutil.rmtree(os.path.join(OUT, 'cdn-cgi'), ignore_errors=True)


def cf_decode(hexstr):
    key = int(hexstr[:2], 16)
    return ''.join(chr(int(hexstr[i:i + 2], 16) ^ key) for i in range(2, len(hexstr), 2))


def local_path(path):
    """Ruta local (relativa a la raíz) para un path del sitio original."""
    path = urllib.parse.unquote(path)
    path = re.sub(r'/page/1/?$', '/', path)
    return path.lstrip('/')


def rel_prefix(file_path):
    depth = os.path.relpath(file_path, OUT).count(os.sep)
    return '../' * depth or './'


SKIP_URL = re.compile(r'(wp-json|xmlrpc\.php|/feed/?$|/comments/feed|wp-admin|wp-login|admin-ajax|\?p=\d+)')
ATTR_URL = re.compile(r'((?:href|src|action|data-src|data-bg|poster)=["\'])(?:https?:)?//' + re.escape(HOST) + r'(/[^"\']*)?(["\'])')
SRCSET = re.compile(r'((?:srcset|data-srcset|imagesrcset)=["\'])([^"\']+)(["\'])')
CSS_URL = re.compile(r'url\(\s*(["\']?)(?:https?:)?//' + re.escape(HOST) + r'(/[^)"\']*)\1\s*\)')


def fix_url(path, prefix):
    if path is None:
        path = '/'
    p = urllib.parse.urlsplit(path)
    lp = local_path(p.path)
    frag = f'#{p.fragment}' if p.fragment else ''
    return (prefix + lp if lp else prefix) + frag


def process_html(fp):
    t = open(fp, encoding='utf-8', errors='ignore').read()
    prefix = rel_prefix(fp)

    # Quitar <link> a feeds, wp-json, xmlrpc, oEmbed, shortlink, canonical (es un mockup)
    t = re.sub(r'<link[^>]+(?:rel=["\'](?:alternate|EditURI|https://api\.w\.org/|shortlink|canonical|pingback)["\'])[^>]*>\s*', '', t)
    # Mockup: que no compita en Google con el sitio principal
    t = re.sub(r'<meta name="robots"[^>]*>', '', t)
    t = t.replace('<head>', '<head>\n<meta name="robots" content="noindex, nofollow">', 1)

    # Emails ofuscados por Cloudflare
    t = re.sub(r'<a href="/cdn-cgi/l/email-protection#([0-9a-f]+)"',
               lambda m: f'<a href="mailto:{cf_decode(m.group(1))}"', t)
    t = re.sub(r'<span class="__cf_email__" data-cfemail="([0-9a-f]+)">[^<]*</span>',
               lambda m: cf_decode(m.group(1)), t)
    t = re.sub(r'<a href="[^"]*email-protection"([^>]*?) class="__cf_email__" data-cfemail="([0-9a-f]+)">[^<]*</a>',
               lambda m: f'<a href="mailto:{cf_decode(m.group(2))}"{m.group(1)}>{cf_decode(m.group(2))}</a>', t)
    t = re.sub(r'<script[^>]+email-decode\.min\.js[^>]*></script>', '', t)

    # Cargador de emojis de WordPress (apunta al dominio original)
    t = re.sub(r'<script[^>]*>(?:(?!</script>).)*?(?:_wpemojiSettings|wp-emoji)(?:(?!</script>).)*?</script>\s*', '', t, flags=re.S)
    t = re.sub(r'<script[^>]+wp-emoji[^>]*>\s*</script>\s*', '', t)

    # Captchas (no funcionan fuera del dominio original)
    t = re.sub(r'<script[^>]+(?:recaptcha|turnstile|challenges\.cloudflare\.com)[^>]*></script>', '', t)
    t = re.sub(r'<div[^>]+class="[^"]*(?:cf-turnstile|g-recaptcha|wpforms-recaptcha-container)[^"]*"[^>]*>.*?</div>\s*', '', t, flags=re.S)

    # URLs absolutas del sitio -> relativas
    def attr(m):
        path = m.group(2) or '/'
        if SKIP_URL.search(path):
            return f'{m.group(1)}#{m.group(3)}'
        return f'{m.group(1)}{fix_url(path, prefix)}{m.group(3)}'
    t = ATTR_URL.sub(attr, t)

    def srcset(m):
        parts = []
        for item in m.group(2).split(','):
            item = item.strip()
            if not item:
                continue
            bits = item.split()
            u = bits[0]
            mm = re.match(r'(?:https?:)?//' + re.escape(HOST) + r'(/.*)', u)
            if mm:
                bits[0] = fix_url(mm.group(1), prefix)
            parts.append(' '.join(bits))
        return f'{m.group(1)}{", ".join(parts)}{m.group(3)}'
    t = SRCSET.sub(srcset, t)
    t = CSS_URL.sub(lambda m: f'url({m.group(1)}{fix_url(m.group(2), prefix)}{m.group(1)})', t)

    # Links root-relative que quedaron ("/algo")
    t = re.sub(r'((?:href|src)=["\'])/(?!/)([^"\']*)(["\'])',
               lambda m: f'{m.group(1)}{fix_url("/" + m.group(2), prefix)}{m.group(3)}', t)

    # Script que reemplaza el envío de formularios por WhatsApp
    tag = f'<script src="{prefix}static-forms.js"></script>\n</body>'
    t = t.replace('</body>', tag, 1) if 'static-forms.js' not in t else t
    open(fp, 'w', encoding='utf-8').write(t)


def process_css(fp):
    t = open(fp, encoding='utf-8', errors='ignore').read()
    prefix = rel_prefix(fp)
    t2 = CSS_URL.sub(lambda m: f'url({m.group(1)}{fix_url(m.group(2), prefix)}{m.group(1)})', t)
    # url(...?ver=x) relativo -> sin query
    t2 = re.sub(r'url\((["\']?)([^)"\':]+?)\?[^)"\']*\1\)', r'url(\1\2\1)', t2)
    if t2 != t:
        open(fp, 'w', encoding='utf-8').write(t2)


n = 0
for root, _, files in os.walk(OUT):
    for f in files:
        fp = os.path.join(root, f)
        if f.endswith('.html'):
            process_html(fp)
            n += 1
        elif f.endswith('.css'):
            process_css(fp)

shutil.copy(os.path.join(os.path.dirname(__file__), 'static-forms.js'), os.path.join(OUT, 'static-forms.js'))
open(os.path.join(OUT, '.nojekyll'), 'w').close()
print(f'{n} páginas procesadas')
