# scripts/share.mjs から呼ばれる。256色のPNGにし、点数の帯(225〜355行)だけ後から差し込める形に分けて保存する
import base64, io, json, struct, zlib
from PIL import Image
W, H, Y0, Y1 = 1200, 630, 225, 355
def chunk(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
def rows(px, a, b): return b''.join(b'\0' + px[y * W:(y + 1) * W] for y in range(a, b))
def deflate(d, last):
    c = zlib.compressobj(9, zlib.DEFLATED, -15); return c.compress(d) + c.flush(zlib.Z_FINISH if last else zlib.Z_FULL_FLUSH)
for name, v in json.load(open('.wrangler/share/in.json')).items():
    im = Image.open(io.BytesIO(base64.b64decode(v['png']))).convert('RGB').quantize(256, dither=Image.Dither.FLOYDSTEINBERG)
    px, pal = im.tobytes(), bytes(im.getpalette()[:768]).ljust(768, b'\0')
    head = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', W, H, 8, 3, 0, 0, 0)) + chunk(b'PLTE', pal)
    if not v['glyphs']:
        out = head + chunk(b'IDAT', zlib.compress(rows(px, 0, H), 9)) + chunk(b'IEND', b'')
        open(f'src/share/{name}.bin', 'wb').write(out); print(name, len(out)); continue
    top, band, bot = rows(px, 0, Y0), rows(px, Y0, Y1), rows(px, Y1, H)
    parts = [head + chunk(b'IDAT', b'\x78\xda' + deflate(top, False)), chunk(b'IDAT', deflate(bot, True)), zlib.compress(band, 9), zlib.compress(px[H * W:], 9)]
    meta = json.dumps({'glyphs': v['glyphs'], 'sizes': [len(p) for p in parts], 'top': zlib.adler32(top), 'bot': zlib.adler32(bot), 'botLen': len(bot)}, ensure_ascii=True).encode()
    out = struct.pack('>I', len(meta)) + meta + b''.join(parts)
    open(f'src/share/{name}.bin', 'wb').write(out); print(name, len(out))
