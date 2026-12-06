
import io
import json
import os
import re
import shutil
import tempfile

from html import unescape
from urllib.parse import urlparse

from flask import (
    Flask, request, jsonify, send_file,
    Response, after_this_request
)

from PIL import Image, ImageDraw
import yt_dlp

app = Flask(__name__, static_folder="static", static_url_path="")

ALLOWED_IMG_HOSTS = (
    "tiktokcdn.com", "tiktokcdn-us.com", "tiktokcdn-eu.com",
    "tiktokv.com", "tiktokv.us", "byteimg.com",
    "ibyteimg.com", "muscdn.com", "cdninstagram.com",
    "fbcdn.net",
)


def http_get(url, **kw):
    from curl_cffi import requests as cr
    return cr.get(
        url,
        impersonate="chrome",
        timeout=25,
        allow_redirects=True,
        headers={"Accept-Language": "en-US,en;q=0.9"},
        **kw
    )


def host_allowed(u):
    p = urlparse(u)
    host = (p.hostname or "").lower()
    return p.scheme == "https" and any(
        host == h or host.endswith("." + h)
        for h in ALLOWED_IMG_HOSTS
    )


def clean_url(u):
    try:
        return json.loads('"' + u + '"')
    except Exception:
        return unescape(u.replace("\\/", "/"))


def dedupe(items):
    seen = set()
    out = []
    for x in items:
        if x and x not in seen:
            seen.add(x)
            out.append(x)
    return out


def tiktok_photos(html):
    m = re.search(
        r'<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>(.*?)</script>',
        html, re.S
    )

    if not m:
        return None

    try:
        scope = json.loads(m.group(1)).get("__DEFAULT_SCOPE__", {})
    except Exception:
        return None

    for val in scope.values():
        if isinstance(val, dict) and "itemInfo" in val:
            item = val.get("itemInfo", {}).get("itemStruct", {})
            imgs = item.get("imagePost", {}).get("images", [])
            urls = []

            for im in imgs:
                ul = im.get("imageURL", {}).get("urlList", [])
                if ul:
                    urls.append(ul[0])

            if urls:
                return {
                    "photos": urls,
                    "title": item.get("desc") or "TikTok photos",
                    "caption": item.get("desc") or "",
                    "uploader": item.get("author", {}).get("uniqueId")
                }

    return None


def instagram_photos(url):
    m = re.search(
        r'instagram\.com/(?:[^/]+/)?(?:p|reel|tv)/([A-Za-z0-9_-]+)',
        url
    )

    if not m:
        return None

    html = http_get(
        "https://www.instagram.com/p/%s/embed/captioned/" % m.group(1)
    ).text

    urls = [
        clean_url(u)
        for u in re.findall(r'"display_url":"([^"]+)"', html)
    ]

    if not urls:
        urls = [
            unescape(u)
            for u in re.findall(
                r'class="EmbeddedMediaImage"[^>]*src="([^"]+)"',
                html
            )
        ]

    urls = dedupe(urls)

    if urls:
        return {
            "photos": urls,
            "title": "Instagram photos",
            "caption": "",
            "uploader": None
        }

    return None


def extract_photos(url):
    r = http_get(url)
    html = r.text

    found = tiktok_photos(html)
    if found:
        return found

    found = instagram_photos(str(r.url)) or instagram_photos(url)
    if found:
        return found

    og = dedupe([
        unescape(u)
        for u in re.findall(
            r'<meta[^>]+property="og:image"[^>]+content="([^"]+)"',
            html
        )
    ])

    og = [u for u in og if host_allowed(u)]

    if og:
        t = re.search(
            r'<meta[^>]+property="og:title"[^>]+content="([^"]*)"',
            html
        )

        return {
            "photos": og,
            "title": unescape(t.group(1)) if t else "Photos",
            "caption": "",
            "uploader": None
        }

    return None


@app.get("/")
def home():
    return app.send_static_file("index.html")


@app.get("/icon-<int:size>.png")
def icon_png(size):
    size = max(48, min(size, 1024))
    k = size / 512

    im = Image.new("RGB", (size, size), "#143530")
    d = ImageDraw.Draw(im)

    P = lambda pts: [(x * k, y * k) for x, y in pts]

    d.polygon(
        P([(222, 80), (290, 80), (290, 236), (222, 236)]),
        fill="#f0a81c"
    )

    d.polygon(
        P([(130, 214), (382, 214), (256, 352)]),
        fill="#f0a81c"
    )

    d.polygon(
        P([
            (112, 330), (160, 330), (160, 392),
            (352, 392), (352, 330), (400, 330),
            (400, 440), (112, 440)
        ]),
        fill="#e8edef"
    )

    buf = io.BytesIO()
    im.save(buf, "PNG")
    buf.seek(0)

    return send_file(
        buf,
        mimetype="image/png",
        max_age=86400
    )


@app.get("/api/info")
def info():
    url = request.args.get("url", "").strip()

    if not url.startswith(("http://", "https://")):
        return jsonify(
            error="Paste a full link starting with http:// or https://"
        ), 400

    try:
        with yt_dlp.YoutubeDL({
            "quiet": True,
            "noplaylist": True
        }) as ydl:
            d = ydl.extract_info(url, download=False)

        heights = set()

        for f in (d.get("formats") or []):
            if f.get("vcodec") == "none":
                continue

            height = f.get("height")

            if not height:
                resolution = str(f.get("resolution") or "")
                match = re.search(r"x(\d{3,4})$", resolution)
                if match:
                    height = match.group(1)

            try:
                height = int(height)
                if height > 0:
                    heights.add(height)
            except (TypeError, ValueError):
                continue

        return jsonify(
            kind="video",
            title=d.get("title"),
            thumbnail=d.get("thumbnail"),
            duration=d.get("duration"),
            uploader=d.get("uploader"),
            caption=d.get("description") or d.get("title") or "",
            heights=sorted(heights, reverse=True)
        )

    except Exception:
        pass

    try:
        found = extract_photos(url)
    except Exception:
        found = None

    if found:
        return jsonify(
            kind="photos",
            title=found["title"],
            uploader=found["uploader"],
            caption=found.get("caption", ""),
            photos=found["photos"][:40]
        )

    return jsonify(
        error="Could not find a video or photos at that link. Check it is public."
    ), 400


@app.get("/api/photo")
def photo():
    src = request.args.get("src", "")

    if not host_allowed(src):
        return jsonify(error="Image source not allowed"), 400

    try:
        data = http_get(src).content
    except Exception:
        return jsonify(error="Could not fetch the photo"), 400

    if not data or len(data) > 25 * 1024 * 1024:
        return jsonify(error="Photo not available"), 400

    try:
        im = Image.open(io.BytesIO(data)).convert("RGB")
        buf = io.BytesIO()
        im.save(buf, "JPEG", quality=93)
        data = buf.getvalue()
    except Exception:
        pass

    name = re.sub(
        r"[^A-Za-z0-9_-]",
        "",
        request.args.get("name", "photo")
    )[:40] or "photo"

    disp = "inline" if request.args.get("inline") else "attachment"

    return Response(
        data,
        mimetype="image/jpeg",
        headers={
            "Content-Disposition":
            '%s; filename="%s.jpg"' % (disp, name)
        }
    )


@app.get("/api/download")
def download():
    url = request.args.get("url", "").strip()
    kind = request.args.get("kind", "video")

    if not url.startswith(("http://", "https://")):
        return jsonify(error="Invalid link"), 400

    tmp = tempfile.mkdtemp()

    opts = {
        "quiet": True,
        "noplaylist": True,
        "outtmpl": os.path.join(tmp, "%(title).80s.%(ext)s")
    }

    if kind == "audio":
        opts["format"] = "bestaudio/best"

    else:
        quality = request.args.get("quality", "best")

        if quality.isdigit():
            h = max(144, min(int(quality), 4320))

            opts["format"] = (
                f"bestvideo[height<={h}]+bestaudio/"
                f"best[height<={h}]/best"
            )
        else:
            opts["format"] = "bestvideo+bestaudio/best"

        opts["merge_output_format"] = "mp4"

    try:
        with yt_dlp.YoutubeDL(opts) as ydl:
            ydl.download([url])

        files = [
            os.path.join(tmp, f)
            for f in os.listdir(tmp)
            if os.path.isfile(os.path.join(tmp, f))
        ]

        if not files:
            raise Exception("No downloaded file found")

        path = max(files, key=os.path.getsize)

    except Exception:
        shutil.rmtree(tmp, ignore_errors=True)

        return jsonify(
            error="Download failed. Check the video or server configuration."
        ), 400

    @after_this_request
    def cleanup(resp):
        shutil.rmtree(tmp, ignore_errors=True)
        return resp

    return send_file(path, as_attachment=True)


if __name__ == "__main__":
    app.run(
        host="0.0.0.0",
        port=int(os.environ.get("PORT", 5000))
    )
    
