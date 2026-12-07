
(() => {
  "use strict";

  if (window.WolvesVisualEditor) return;
  window.WolvesVisualEditor = true;

  const style = document.createElement("style");
  style.textContent = `
    .wg-editor {
      margin: 16px 0;
      padding: 14px;
      border: 1px solid var(--border, #d8ded9);
      border-radius: 16px;
      background: var(--card, #fff);
      color: var(--text, #18352e);
    }
    .wg-editor h3 { margin: 0 0 12px; font-size: 16px; }
    .wg-preview {
      width: 100%;
      max-height: 360px;
      display: block;
      object-fit: contain;
      border-radius: 12px;
      background: #101714;
    }
    .wg-timeline {
      margin-top: 14px;
      padding: 12px;
      border-radius: 12px;
      background: var(--soft, #edf1ed);
    }
    .wg-track {
      position: relative;
      height: 38px;
      border-radius: 8px;
      background: repeating-linear-gradient(
        90deg, #526e60 0 24px, #698775 24px 48px
      );
      margin: 10px 0 18px;
    }
    .wg-track.audio {
      background: repeating-linear-gradient(
        90deg, #315e4c 0 5px, #497b61 5px 9px
      );
    }
    .wg-selection {
      position: absolute;
      top: 0;
      bottom: 0;
      border: 2px solid #d3ad54;
      background: #d3ad5430;
      pointer-events: none;
    }
    .wg-range {
      position: absolute;
      inset: -8px 0 auto;
      width: 100%;
      height: 54px;
      margin: 0;
      appearance: none;
      background: transparent;
      pointer-events: none;
    }
    .wg-range::-webkit-slider-thumb {
      appearance: none;
      width: 18px;
      height: 48px;
      border-radius: 6px;
      background: #d3ad54;
      border: 2px solid white;
      cursor: ew-resize;
      pointer-events: auto;
    }
    .wg-range::-moz-range-thumb {
      width: 14px;
      height: 44px;
      border-radius: 6px;
      background: #d3ad54;
      border: 2px solid white;
      cursor: ew-resize;
      pointer-events: auto;
    }
    .wg-times {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      font-size: 12px;
      font-weight: 600;
    }
    .wg-times span { font-variant-numeric: tabular-nums; }
    .wg-crop-wrap {
      position: relative;
      width: 100%;
      overflow: hidden;
      background: #101714;
      border-radius: 12px;
      touch-action: none;
    }
    .wg-crop-canvas {
      display: block;
      width: 100%;
      max-height: 420px;
      object-fit: contain;
      margin: auto;
      touch-action: none;
      cursor: crosshair;
    }
    .wg-help {
      margin: 10px 0 0;
      font-size: 12px;
      opacity: .75;
    }
    .wg-status {
      font-size: 12px;
      margin-top: 8px;
      opacity: .8;
    }
    .wg-wave {
      width: 100%;
      height: 48px;
      display: block;
      margin-top: 8px;
    }
  `;
  document.head.appendChild(style);

  const $ = (selector, root = document) =>
    root.querySelector(selector);

  const formatTime = seconds => {
    seconds = Math.max(0, Number(seconds) || 0);
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  };

  function findField(form, pattern) {
    return [...form.querySelectorAll("input, select")]
      .find(el => pattern.test(
        `${el.name || ""} ${el.id || ""} ${el.placeholder || ""}`
      ));
  }

  function setField(form, pattern, name, value) {
    let field = findField(form, pattern);

    if (!field) {
      field = document.createElement("input");
      field.type = "hidden";
      field.name = name;
      form.appendChild(field);
    }

    field.value = String(value);
  }

  function addEditor(form, title) {
    if (!form || $(".wg-editor", form)) return null;

    const box = document.createElement("section");
    box.className = "wg-editor";
    box.innerHTML = `<h3>${title}</h3>`;
    form.prepend(box);
    return box;
  }

  function setupTimeline(form, kind) {
    if (!form) return;

    const file = $('input[type="file"]', form);
    if (!file) return;

    const box = addEditor(
      form,
      kind === "video" ? "🎬 Video preview & trimming" :
                         "🎧 Audio preview & trimming"
    );
    if (!box) return;

    const media = document.createElement(
      kind === "video" ? "video" : "audio"
    );
    media.className = "wg-preview";
    media.controls = true;
    media.preload = "metadata";
    if (kind === "video") media.playsInline = true;

    const timeline = document.createElement("div");
    timeline.className = "wg-timeline";
    timeline.innerHTML = `
      <div class="wg-times">
        <span class="wg-start-label">Start: 00:00</span>
        <span class="wg-end-label">End: 00:00</span>
      </div>
      <div class="wg-track ${kind === "audio" ? "audio" : ""}">
        <div class="wg-selection"></div>
        <input class="wg-range wg-start" type="range" min="0" max="1" step="0.01" value="0">
        <input class="wg-range wg-end" type="range" min="0" max="1" step="0.01" value="1">
      </div>
      <div class="wg-times">
        <span class="wg-duration">Duration: 00:00</span>
        <span class="wg-selected">Selected: 00:00</span>
      </div>
      <p class="wg-help">Drag the gold handles to select the part you want to keep.</p>
    `;

    box.append(media, timeline);

    const startSlider = $(".wg-start", timeline);
    const endSlider = $(".wg-end", timeline);
    const selection = $(".wg-selection", timeline);

    let duration = 0;
    let objectUrl = null;

    function update() {
      let start = Number(startSlider.value);
      let end = Number(endSlider.value);

      if (start > end) {
        if (document.activeElement === startSlider) {
          start = end;
          startSlider.value = start;
        } else {
          end = start;
          endSlider.value = end;
        }
      }

      const left = duration ? start / duration * 100 : 0;
      const right = duration ? end / duration * 100 : 100;

      selection.style.left = `${left}%`;
      selection.style.width = `${Math.max(0, right - left)}%`;

      $(".wg-start-label", timeline).textContent =
        `Start: ${formatTime(start)}`;
      $(".wg-end-label", timeline).textContent =
        `End: ${formatTime(end)}`;
      $(".wg-duration", timeline).textContent =
        `Duration: ${formatTime(duration)}`;
      $(".wg-selected", timeline).textContent =
        `Selected: ${formatTime(Math.max(0, end - start))}`;

      setField(form, /\b(start|start_time|trim_start)\b/i,
        "start", start);
      setField(form, /\b(end|end_time|trim_end)\b/i,
        "end", end);
    }

    function loadFile(selected) {
      if (!selected) return;

      if (objectUrl) URL.revokeObjectURL(objectUrl);
      objectUrl = URL.createObjectURL(selected);
      media.src = objectUrl;

      media.onloadedmetadata = () => {
        duration = Number(media.duration) || 0;

        if (!Number.isFinite(duration) || duration <= 0) {
          $(".wg-help", timeline).textContent =
            "This file's duration could not be read.";
          return;
        }

        startSlider.max = duration;
        endSlider.max = duration;
        startSlider.value = 0;
        endSlider.value = duration;
        update();
      };
    }

    file.addEventListener("change", () => loadFile(file.files[0]));
    startSlider.addEventListener("input", update);
    endSlider.addEventListener("input", update);

    if (file.files && file.files[0]) loadFile(file.files[0]);

    if (kind === "audio") {
      const wave = document.createElement("canvas");
      wave.className = "wg-wave";
      wave.width = 600;
      wave.height = 70;
      timeline.appendChild(wave);

      file.addEventListener("change", async () => {
        const selected = file.files[0];
        if (!selected) return;

        try {
          const AudioContextClass =
            window.AudioContext || window.webkitAudioContext;
          if (!AudioContextClass) return;

          const context = new AudioContextClass();
          const buffer = await context.decodeAudioData(
            await selected.arrayBuffer()
          );
          const data = buffer.getChannelData(0);
          const ctx = wave.getContext("2d");
          const step = Math.ceil(data.length / wave.width);

          ctx.clearRect(0, 0, wave.width, wave.height);
          ctx.fillStyle = "#4c8b68";

          for (let x = 0; x < wave.width; x++) {
            let peak = 0;
            for (let j = 0; j < step; j++) {
              peak = Math.max(peak, Math.abs(data[x * step + j] || 0));
            }
            const height = Math.max(2, peak * 62);
            ctx.fillRect(x, (wave.height - height) / 2, 2, height);
          }

          await context.close();
        } catch {
          const ctx = wave.getContext("2d");
          ctx.clearRect(0, 0, wave.width, wave.height);
          ctx.fillStyle = "#4c8b68";
          for (let x = 0; x < wave.width; x += 8) {
            const height = 8 + Math.random() * 45;
            ctx.fillRect(x, (wave.height - height) / 2, 4, height);
          }
        }
      });
    }
  }

  function setupCrop(form) {
    if (!form) return;

    const file = $('input[type="file"]', form);
    if (!file) return;

    const box = addEditor(form, "✂️ Image crop preview");
    if (!box) return;

    const wrap = document.createElement("div");
    wrap.className = "wg-crop-wrap";

    const canvas = document.createElement("canvas");
    canvas.className = "wg-crop-canvas";
    wrap.appendChild(canvas);

    const help = document.createElement("p");
    help.className = "wg-help";
    help.textContent = "Drag across the image to select the area you want to keep.";

    const status = document.createElement("p");
    status.className = "wg-status";
    status.textContent = "Choose an image to begin.";

    box.append(wrap, help, status);

    const ctx = canvas.getContext("2d");
    const image = new Image();

    let loaded = false;
    let drawing = false;
    let startX = 0;
    let startY = 0;
    let crop = null;
    let scale = 1;

    function getPoint(event) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: Math.max(0, Math.min(canvas.width,
          (event.clientX - rect.left) * canvas.width / rect.width)),
        y: Math.max(0, Math.min(canvas.height,
          (event.clientY - rect.top) * canvas.height / rect.height))
      };
    }

    function draw() {
      if (!loaded) return;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

      if (!crop) return;

      ctx.fillStyle = "rgba(0,0,0,.48)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.clearRect(crop.x, crop.y, crop.w, crop.h);
      ctx.drawImage(
        image,
        crop.x / scale, crop.y / scale,
        crop.w / scale, crop.h / scale,
        crop.x, crop.y, crop.w, crop.h
      );

      ctx.strokeStyle = "#e0bd61";
      ctx.lineWidth = Math.max(2, canvas.width / 250);
      ctx.strokeRect(crop.x, crop.y, crop.w, crop.h);

      const x = Math.round(crop.x / scale);
      const y = Math.round(crop.y / scale);
      const w = Math.round(crop.w / scale);
      const h = Math.round(crop.h / scale);

      setField(form, /\b(x|left|crop_x)\b/i, "x", x);
      setField(form, /\b(y|top|crop_y)\b/i, "y", y);
      setField(form, /\b(width|crop_width)\b/i, "width", w);
      setField(form, /\b(height|crop_height)\b/i, "height", h);

      status.textContent = `Crop area: ${w} × ${h} pixels`;
    }

    canvas.addEventListener("pointerdown", event => {
      if (!loaded) return;
      canvas.setPointerCapture(event.pointerId);
      const point = getPoint(event);
      startX = point.x;
      startY = point.y;
      crop = { x: startX, y: startY, w: 0, h: 0 };
      drawing = true;
      draw();
    });

    canvas.addEventListener("pointermove", event => {
      if (!drawing) return;
      const point = getPoint(event);
      crop = {
        x: Math.min(startX, point.x),
        y: Math.min(startY, point.y),
        w: Math.abs(point.x - startX),
        h: Math.abs(point.y - startY)
      };
      draw();
    });

    function finishCrop() {
      drawing = false;
      if (crop && (crop.w < 2 || crop.h < 2)) {
        crop = null;
        draw();
        status.textContent = "Drag a larger crop area.";
      }
    }

    canvas.addEventListener("pointerup", finishCrop);
    canvas.addEventListener("pointercancel", finishCrop);

    file.addEventListener("change", () => {
      const selected = file.files[0];
      if (!selected) return;

      if (!selected.type.startsWith("image/")) {
        status.textContent = "Please choose an image file.";
        return;
      }

      const url = URL.createObjectURL(selected);
      image.onload = () => {
        const maxWidth = 1000;
        const maxHeight = 650;
        scale = Math.min(
          1,
          maxWidth / image.naturalWidth,
          maxHeight / image.naturalHeight
        );

        canvas.width = Math.round(image.naturalWidth * scale);
        canvas.height = Math.round(image.naturalHeight * scale);
        crop = {
          x: 0, y: 0,
          w: canvas.width, h: canvas.height
        };
        loaded = true;
        draw();
        URL.revokeObjectURL(url);
      };
      image.onerror = () => {
        status.textContent = "This image could not be previewed.";
        URL.revokeObjectURL(url);
      };
      image.src = url;
    });
  }

  function init() {
    setupTimeline($("#videoTrimForm"), "video");
    setupTimeline($("#audioTrimForm"), "audio");
    setupCrop($("#imageCropForm"));
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
      
