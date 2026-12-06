
# Wolves Grab

**Wolves Grab by WolvesPowers**

Drop the link. Take the media.

Wolves Grab is a media utility platform for downloading permitted public media and processing personal media files.

## Features

- Video information lookup
- Video downloads
- Audio extraction
- Photo retrieval where supported
- Image resizing
- Image cropping
- Image compression
- Image format conversion
- Video trimming
- Video resizing
- Video format conversion
- Audio trimming
- Audio format conversion
- Installable web app

## Technology

- Python
- Flask
- yt-dlp
- Pillow
- FFmpeg
- Gunicorn
- HTML, CSS and JavaScript

## Project structure

```text
Wolves-Grab/
├── app.py
├── requirements.txt
├── Procfile
├── README.md
└── static/
    ├── index.html
    ├── style.css
    ├── script.js
    ├── manifest.json
    ├── icon.svg
    └── sw.js
```

## Installation

Install dependencies:

```bash
pip install -r requirements.txt
```

Start the application:

```bash
python app.py
```

Open:

http://localhost:5000

## Render deployment

Build command:

```bash
pip install -r requirements.txt
```

Start command:

```bash
gunicorn app:app --timeout 300
```

## Responsible use

Only download media you own or have permission to save. Respect copyright, privacy and each platform's terms.

## Project

Created by WolvesPowers.
