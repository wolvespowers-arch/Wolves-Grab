
import io
import os
import re
import shutil
import subprocess
import tempfile
from urllib.parse import urlparse
from urllib.request import Request, urlopen

import yt_dlp
import imageio_ffmpeg

from flask import Flask, request, jsonify, send_file
from PIL import Image, ImageDraw, ImageOps, UnidentifiedImageError


# ==================================================
# WOLVES GRAB - BACKEND
# ==================================================

app = Flask(__name__, static_folder="static", static_url_path="")

app.config["MAX_CONTENT_LENGTH"] = 110 * 1024 * 1024

MAX_IMAGE_SIZE = 20 * 1024 * 1024
MAX_MEDIA_SIZE = 100 * 1024 * 1024

FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()

ALLOWED_IMAGE_HOSTS = (
    "tiktokcdn.com",
    "tiktokcdn-us.com",
    "ibytedtos.com",
    "muscdn.com",
    "cdninstagram.com",
    "fbcdn.net",
    "fbsbx.com",
)


# ==================================================
# GENERAL HELPERS
# ==================================================

def valid_url(url):
    if not url:
        return False

    try:
        parsed = urlparse(url.strip())

        return (
            parsed.scheme in ("http", "https")
            and bool(parsed.hostname)
            and not parsed.username
            and not parsed.password
        )

    except Exception:
        return False


def json_error(message, status=400):
    return jsonify({"error": message}), status


def safe_filename(name):
    name = re.sub(r"[^a-zA-Z0-9_-]+", "-", name or "wolves-grab")
    return name.strip("-")[:70] or "wolves-grab"


def remove_folder(folder):
    shutil.rmtree(folder, ignore_errors=True)


# ==================================================
# IMAGE URL VALIDATION
# ==================================================

def allowed_image_url(url):
    if not valid_url(url):
        return False

    host = (urlparse(url).hostname or "").lower()

    return any(
        host == allowed or host.endswith("." + allowed)
        for allowed in ALLOWED_IMAGE_HOSTS
    )


# ==================================================
# HOME
# ==================================================

@app.route("/")
def home():
    return app.send_static_file("index.html")


# ==================================================
# APP ICON
# ==================================================

@app.route("/icon-<int:size>.png")
def app_icon(size):
    size = max(32, min(size, 512))

    image = Image.new("RGB", (size, size), "#143530")
    draw = ImageDraw.Draw(image)

    draw.rounded_rectangle(
        (
            size * 0.12,
            size * 0.12,
            size * 0.88,
            size * 0.88
        ),
        radius=int(size * 0.16),
        fill="#f0a81c"
    )

    draw.text(
        (size * 0.5, size * 0.5),
        "WG",
        fill="#143530",
        anchor="mm"
    )

    output = io.BytesIO()
    image.save(output, format="PNG")
    output.seek(0)

    return send_file(output, mimetype="image/png")


# ==================================================
# MEDIA INFORMATION
# ==================================================

@app.route("/api/info")
def get_info():
    url = request.args.get("url", "").strip()

    if not valid_url(url):
        return json_error("Please enter a valid media link.")

    options = {
        "quiet": True,
        "no_warnings": True,
        "skip_download": True,
        "noplaylist": True,
        "socket_timeout": 25,
        "extractor_retries": 2,
    }

    try:
        with yt_dlp.YoutubeDL(options) as ydl:
            info = ydl.extract_info(url, download=False)

        if not info:
            return json_error("No media was found.")

        heights = sorted({
            int(item["height"])
            for item in info.get("formats", [])
            if item.get("height")
            and item.get("vcodec") != "none"
        })

        return jsonify({
            "kind": "video",
            "title": info.get("title") or "Untitled",
            "thumbnail": info.get("thumbnail") or "",
            "duration": info.get("duration") or 0,
            "uploader": info.get("uploader") or "",
            "caption": info.get("description") or "",
            "heights": heights
        })

    except Exception:
        return json_error(
            "Couldn't read this link. It may be private, unsupported or unavailable."
        )


# ==================================================
# VIDEO AND AUDIO DOWNLOAD
# ==================================================

@app.route("/api/download")
def download_media():
    url = request.args.get("url", "").strip()
    kind = request.args.get("kind", "video")
    quality = request.args.get("quality", "best")

    if not valid_url(url):
        return json_error("Please enter a valid link.")

    if kind not in ("video", "audio"):
        return json_error("Unsupported download type.")

    folder = tempfile.mkdtemp(prefix="wolves-grab-")

    options = {
        "quiet": True,
        "no_warnings": True,
        "noplaylist": True,
        "outtmpl": os.path.join(folder, "%(id)s.%(ext)s"),
        "socket_timeout": 30,
        "retries": 2,
        "ffmpeg_location": FFMPEG,
    }

    if kind == "audio":
        options.update({
            "format": "bestaudio/best",
            "postprocessors": [{
                "key": "FFmpegExtractAudio",
                "preferredcodec": "mp3",
                "preferredquality": "192",
            }]
        })

    else:
        height = None

        if quality.isdigit():
            height = min(int(quality), 1080)

        if height:
            options["format"] = (
                f"bestvideo[height<={height}]+bestaudio/"
                f"best[height<={height}]/best"
            )
        else:
            options["format"] = "bestvideo+bestaudio/best"

        options["merge_output_format"] = "mp4"

    try:
        with yt_dlp.YoutubeDL(options) as ydl:
            ydl.download([url])

        files = [
            os.path.join(folder, name)
            for name in os.listdir(folder)
            if os.path.isfile(os.path.join(folder, name))
        ]

        if not files:
            raise RuntimeError("No output file.")

        path = max(files, key=os.path.getsize)

        if kind == "audio":
            filename = "wolves-grab-audio.mp3"
            mimetype = "audio/mpeg"
        else:
            extension = os.path.splitext(path)[1]
            filename = "wolves-grab-video" + extension
            mimetype = "video/mp4"

        response = send_file(
            path,
            as_attachment=True,
            download_name=filename,
            mimetype=mimetype
        )

        response.call_on_close(lambda: remove_folder(folder))

        return response

    except Exception:
        remove_folder(folder)

        return json_error(
            "Download failed. The link may be unsupported or the server may be busy.",
            500
        )


# ==================================================
# PHOTO RETRIEVAL
# ==================================================

@app.route("/api/photo")
def get_photo():
    src = request.args.get("src", "")

    if not allowed_image_url(src):
        return json_error("Unsupported image source.", 403)

    try:
        req = Request(
            src,
            headers={"User-Agent": "Mozilla/5.0"}
        )

        with urlopen(req, timeout=20) as remote:
            data = remote.read(MAX_IMAGE_SIZE + 1)

        if len(data) > MAX_IMAGE_SIZE:
            return json_error("Image is too large.")

        image = Image.open(io.BytesIO(data))
        image = ImageOps.exif_transpose(image).convert("RGB")

        output = io.BytesIO()
        image.save(output, format="JPEG", quality=90)
        output.seek(0)

        if request.args.get("inline") == "1":
            return send_file(output, mimetype="image/jpeg")

        return send_file(
            output,
            mimetype="image/jpeg",
            as_attachment=True,
            download_name="wolves-grab-photo.jpg"
        )

    except Exception:
        return json_error("Couldn't retrieve this photo.", 500)


# ==================================================
# IMAGE PROCESSING
# ==================================================

@app.route("/api/image/process", methods=["POST"])
def process_image():
    uploaded = request.files.get("file")
    action = request.form.get("action", "").lower()

    if not uploaded or not uploaded.filename:
        return json_error("Choose an image first.")

    if action not in ("resize", "compress", "convert", "crop"):
        return json_error("Unsupported image operation.")

    data = uploaded.read(MAX_IMAGE_SIZE + 1)

    if len(data) > MAX_IMAGE_SIZE:
        return json_error("Maximum image size is 20 MB.")

    try:
        image = Image.open(io.BytesIO(data))
        image = ImageOps.exif_transpose(image)

        if action == "resize":
            width = int(request.form.get("width", 0))
            height = int(request.form.get("height", 0))

            if not (1 <= width <= 6000 and 1 <= height <= 6000):
                return json_error("Enter valid dimensions.")

            image.thumbnail(
                (width, height),
                Image.Resampling.LANCZOS
            )

        elif action == "crop":
            left = int(request.form.get("left", 0))
            top = int(request.form.get("top", 0))
            width = int(request.form.get("width", 0))
            height = int(request.form.get("height", 0))

            if min(left, top) < 0 or min(width, height) <= 0:
                return json_error("Invalid crop dimensions.")

            if left + width > image.width or top + height > image.height:
                return json_error("Crop area is outside the image.")

            image = image.crop((
                left,
                top,
                left + width,
                top + height
            ))

        output_format = request.form.get("format", "JPEG").upper()

        if action == "compress":
            output_format = "JPEG"

        if output_format not in ("JPEG", "PNG", "WEBP"):
            output_format = "PNG"

        if output_format == "JPEG":
            image = image.convert("RGB")

        output = io.BytesIO()
        save_options = {}

        if output_format in ("JPEG", "WEBP"):
            quality = int(request.form.get("quality", 85))
            save_options["quality"] = max(20, min(quality, 95))

        image.save(output, format=output_format, **save_options)
        output.seek(0)

        extensions = {
            "JPEG": "jpg",
            "PNG": "png",
            "WEBP": "webp"
        }

        return send_file(
            output,
            mimetype="image/" + output_format.lower(),
            as_attachment=True,
            download_name="wolves-grab-image." + extensions[output_format]
        )

    except (UnidentifiedImageError, OSError):
        return json_error("Unsupported or damaged image.")

    except (ValueError, TypeError):
        return json_error("Check the image settings.")

    except Exception:
        return json_error("Image processing failed.", 500)


# ==================================================
# VIDEO AND AUDIO PROCESSING
# ==================================================

@app.route("/api/media/process", methods=["POST"])
def process_media():
    uploaded = request.files.get("file")
    action = request.form.get("action", "").lower()

    allowed_actions = (
        "video_trim",
        "video_convert",
        "video_resize",
        "audio_extract",
        "audio_trim",
        "audio_convert"
    )

    if not uploaded or not uploaded.filename:
        return json_error("Choose a media file first.")

    if action not in allowed_actions:
        return json_error("Unsupported media operation.")

    data = uploaded.read(MAX_MEDIA_SIZE + 1)

    if len(data) > MAX_MEDIA_SIZE:
        return json_error("Maximum file size is 100 MB.")

    folder = tempfile.mkdtemp(prefix="wolves-studio-")

    input_path = os.path.join(folder, "input")
    output_path = os.path.join(folder, "output")

    with open(input_path, "wb") as file:
        file.write(data)

    try:
        command = [FFMPEG, "-y", "-i", input_path]

        if action in ("video_trim", "audio_trim"):
            start = float(request.form.get("start", 0))
            end = float(request.form.get("end", 0))

            if start < 0 or end <= start or end - start > 3600:
                raise ValueError("Enter valid start and end times.")

            command += [
                "-ss", str(start),
                "-t", str(end - start)
            ]

        if action == "video_trim":
            output_path += ".mp4"

            command += [
                "-c:v", "libx264",
                "-c:a", "aac",
                "-movflags", "+faststart"
            ]

            filename = "wolves-grab-trimmed.mp4"

        elif action == "video_convert":
            target = request.form.get("format", "mp4").lower()

            if target not in ("mp4", "webm"):
                raise ValueError("Choose MP4 or WEBM.")

            output_path += "." + target

            if target == "mp4":
                command += ["-c:v", "libx264", "-c:a", "aac"]
            else:
                command += ["-c:v", "libvpx-vp9", "-c:a", "libopus"]

            filename = "wolves-grab-video." + target

        elif action == "video_resize":
            width = int(request.form.get("width", 1280))
            height = int(request.form.get("height", 720))

            if not (2 <= width <= 3840 and 2 <= height <= 2160):
                raise ValueError("Invalid video dimensions.")

            width -= width % 2
            height -= height % 2

            output_path += ".mp4"

            command += [
                "-vf", f"scale={width}:{height}",
                "-c:v", "libx264",
                "-c:a", "aac"
            ]

            filename = "wolves-grab-resized.mp4"

        elif action == "audio_extract":
            output_path += ".mp3"

            command += [
                "-vn",
                "-codec:a", "libmp3lame",
                "-b:a", "192k"
            ]

            filename = "wolves-grab-audio.mp3"

        elif action == "audio_trim":
            output_path += ".mp3"

            command += [
                "-vn",
                "-codec:a", "libmp3lame",
                "-b:a", "192k"
            ]

            filename = "wolves-grab-trimmed.mp3"

        else:
            target = request.form.get("format", "mp3").lower()

            audio_formats = {
                "mp3": ["-codec:a", "libmp3lame", "-b:a", "192k"],
                "wav": ["-codec:a", "pcm_s16le"],
                "m4a": ["-codec:a", "aac", "-b:a", "192k"]
            }

            if target not in audio_formats:
                raise ValueError("Choose MP3, WAV or M4A.")

            output_path += "." + target
            command += ["-vn"] + audio_formats[target]

            filename = "wolves-grab-audio." + target

        command.append(output_path)

        result = subprocess.run(
            command,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            timeout=240
        )

        if result.returncode != 0 or not os.path.exists(output_path):
            raise RuntimeError("FFmpeg processing failed.")

        response = send_file(
            output_path,
            as_attachment=True,
            download_name=filename
        )

        response.call_on_close(lambda: remove_folder(folder))

        return response

    except ValueError as error:
        remove_folder(folder)
        return json_error(str(error))

    except subprocess.TimeoutExpired:
        remove_folder(folder)
        return json_error("Processing took too long. Try a smaller file.", 500)

    except Exception:
        remove_folder(folder)
        return json_error("Media processing failed.", 500)


# ==================================================
# ERROR HANDLERS
# ==================================================

@app.errorhandler(413)
def file_too_large(error):
    return json_error("Uploaded file is too large.", 413)


@app.errorhandler(500)
def server_error(error):
    return json_error("Something went wrong on the server.", 500)


# ==================================================
# START APPLICATION
# ==================================================

if __name__ == "__main__":
    app.run(
        host="0.0.0.0",
        port=int(os.environ.get("PORT", 5000))
    )
    
