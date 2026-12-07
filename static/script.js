
"use strict";

/* =========================================
   WOLVES GRAB - COMPLETE MAIN JAVASCRIPT
   Original features + visual editors
   ========================================= */

function initWolvesGrab() {
  const $ = id => document.getElementById(id);

  const HISTORY_KEY = "wg-history";
  const THEME_KEY = "wg-theme";

  let currentMedia = null;
  let installPrompt = null;

  const editorUrls = new WeakMap();
   /* THEME SWITCHER */

function applyTheme(theme) {
  const light = theme === "light";

  document.body.classList.toggle("light-mode", light);
  document.body.classList.toggle("light", light);

  document.documentElement.dataset.theme = theme;

  const label = $("themeLabel");

  if (label) {
    label.textContent = light ? "Dark mode" : "Light mode";
  }

  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch (error) {
    console.warn("Theme preference could not be saved.", error);
  }
}

const themeButton = $("theme");

if (themeButton) {
  themeButton.addEventListener("click", () => {
    const isLight = document.body.classList.contains("light-mode");
    applyTheme(isLight ? "dark" : "light");
  });
}

let savedTheme = "dark";

try {
  savedTheme = localStorage.getItem(THEME_KEY) || "dark";
} catch (error) {
  console.warn("Could not read saved theme.", error);
}

applyTheme(savedTheme);

  /* =========================================
     MESSAGES
     ========================================= */

  function msg(text, error = false) {
    const box = $("msg");
    if (!box) return;

    box.textContent = text;
    box.className = error ? "message err" : "message";

    if ($("report")) {
      $("report").hidden = !error;
    }
  }

  /* =========================================
     EDITOR STYLES
     ========================================= */

  function addEditorStyles() {
    if ($("wg-editor-styles")) return;

    const style = document.createElement("style");
    style.id = "wg-editor-styles";

    style.textContent = `
      .wg-editor {
        margin-top: 18px;
        padding: 14px;
        border: 1px solid var(--border, #d5ded9);
        border-radius: 14px;
        background: var(--card, #fff);
        color: inherit;
      }

      .wg-editor h3 {
        margin: 0 0 12px;
        font-size: 16px;
      }

      .wg-preview {
        display: block;
        width: 100%;
        max-height: 340px;
        object-fit: contain;
        border-radius: 10px;
        background: #111;
      }

      .wg-audio-preview {
        display: block;
        width: 100%;
        margin: 12px 0;
      }

      .wg-editor-controls {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 10px;
        margin-top: 12px;
      }

      .wg-editor-controls button {
        cursor: pointer;
      }

      .wg-time-labels {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        margin-top: 10px;
        font-size: 13px;
        font-weight: 600;
      }

      .wg-timeline {
        position: relative;
        height: 44px;
        margin: 14px 0 4px;
        border-radius: 9px;
        background: #26342f;
        touch-action: pan-y;
      }

      .wg-timeline-track {
        position: absolute;
        top: 18px;
        left: 0;
        right: 0;
        height: 8px;
        border-radius: 10px;
        background: #63716a;
      }

      .wg-timeline-selected {
        position: absolute;
        top: 18px;
        height: 8px;
        border-radius: 10px;
        background: #55bd83;
      }

      .wg-timeline input[type="range"] {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 44px;
        margin: 0;
        background: transparent;
        pointer-events: none;
        appearance: none;
        -webkit-appearance: none;
      }

      .wg-timeline input[type="range"]::-webkit-slider-thumb {
        width: 19px;
        height: 30px;
        border: 2px solid white;
        border-radius: 6px;
        background: #55bd83;
        pointer-events: auto;
        appearance: none;
        -webkit-appearance: none;
        cursor: ew-resize;
      }

      .wg-timeline input[type="range"]::-moz-range-thumb {
        width: 16px;
        height: 26px;
        border: 2px solid white;
        border-radius: 6px;
        background: #55bd83;
        pointer-events: auto;
        cursor: ew-resize;
      }

      .wg-editor-hint {
        margin: 8px 0 0;
        font-size: 12px;
        opacity: .75;
      }

      .wg-crop-stage {
        position: relative;
        width: 100%;
        overflow: hidden;
        margin-top: 12px;
        border-radius: 10px;
        background: #17231e;
        touch-action: none;
        user-select: none;
      }

      .wg-crop-canvas {
        display: block;
        width: 100%;
        height: auto;
        cursor: crosshair;
        touch-action: none;
      }

      .wg-crop-info {
        margin-top: 8px;
        font-size: 13px;
      }

      .wg-editor button:disabled {
        opacity: .5;
        cursor: not-allowed;
      }
    `;

    document.head.appendChild(style);
  }

  /* =========================================
     NAVIGATION
     ========================================= */

  function openView(name) {
    const allowed = [
      "home",
      "downloader",
      "studio",
      "images",
      "library"
    ];

    if (!allowed.includes(name)) return;

    document.querySelectorAll(".view").forEach(view => {
      const active = view.id === "view-" + name;
      view.hidden = !active;
      view.classList.toggle("active", active);
    });

    document.querySelectorAll("[data-view]").forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.view === name
      );
    });

    if (name === "library") renderHistory();

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  }

  document.querySelectorAll("[data-view]").forEach(button => {
    button.addEventListener("click", () => {
      openView(button.dataset.view);
    });
  });

  document.querySelectorAll("[data-open]").forEach(button => {
    button.addEventListener("click", () => {
      openView(button.dataset.open);
    });
  });

  /* =========================================
     LOCAL HISTORY
     ========================================= */

  function getHistory() {
    try {
      return JSON.parse(
        localStorage.getItem(HISTORY_KEY) || "[]"
      );
    } catch {
      return [];
    }
  }

  function saveHistory(item) {
    const history = getHistory();

    history.unshift({
      ...item,
      time: Date.now()
    });

    try {
      localStorage.setItem(
        HISTORY_KEY,
        JSON.stringify(history.slice(0, 30))
      );
    } catch (error) {
      console.warn("Could not save history:", error);
    }

    renderHistory();
  }

  function renderHistory() {
    const list = $("hlist");
    const empty = $("empty-library");

    if (!list) return;

    const history = getHistory();

    list.replaceChildren();

    if (empty) {
      empty.hidden = history.length > 0;
    }

    history.forEach(item => {
      const row = document.createElement("div");
      row.className = "history-item";

      const title = document.createElement("strong");
      title.textContent = item.title || "Media item";

      const detail = document.createElement("p");
      detail.textContent =
        (item.type || "Media") + " • " +
        new Date(item.time).toLocaleString();

      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Open link";

      button.addEventListener("click", () => {
        if ($("url")) $("url").value = item.url || "";

        openView("downloader");

        if (item.url) lookupMedia();
      });

      row.append(title, detail, button);
      list.appendChild(row);
    });
  }

  if ($("hclear")) {
    $("hclear").addEventListener("click", () => {
      localStorage.removeItem(HISTORY_KEY);
      renderHistory();
      msg("Recent activity cleared.");
    });
  }

  /* =========================================
     CLIPBOARD
     ========================================= */

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      msg("Copied to clipboard.");
    } catch {
      const field = document.createElement("textarea");
      field.value = text;
      document.body.appendChild(field);
      field.select();

      try {
        document.execCommand("copy");
        msg("Copied to clipboard.");
      } catch {
        msg("Couldn't copy this text.", true);
      }

      field.remove();
    }
  }

  if ($("paste")) {
    $("paste").addEventListener("click", async () => {
      try {
        $("url").value = await navigator.clipboard.readText();
        msg("Link pasted.");
      } catch {
        msg(
          "Clipboard access unavailable. Paste the link manually.",
          true
        );
      }
    });
  }

  /* =========================================
     DOWNLOADER
     ========================================= */

  function formatDuration(seconds) {
    if (!seconds) return "";

    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);

    return mins + ":" + String(secs).padStart(2, "0");
  }

  function setBusy(button, busy, label) {
    if (!button) return;

    if (busy) {
      if (!button.dataset.originalText) {
        button.dataset.originalText = button.textContent;
      }

      button.textContent = label || "Working...";
      button.disabled = true;
    } else {
      button.textContent =
        button.dataset.originalText || button.textContent;

      delete button.dataset.originalText;
      button.disabled = false;
    }
  }

  async function lookupMedia() {
    const url = $("url")?.value.trim();

    if (!url) {
      msg("Paste a media link first.", true);
      return;
    }

    if (!/^https?:\/\//i.test(url)) {
      msg("Please enter a valid web link.", true);
      return;
    }

    const button = $("go");

    setBusy(button, true, "Finding media...");

    if ($("result")) $("result").hidden = true;

    try {
      const response = await fetch(
        "/api/info?url=" + encodeURIComponent(url)
      );

      const data = await response.json();

      if (!response.ok || data.error) {
        throw new Error(
          data.error || "Couldn't find this media."
        );
      }

      currentMedia = {
        ...data,
        sourceUrl: url
      };

      if (data.kind === "photos") {
        showPhotos(data, url);
      } else {
        showVideo(data, url);
      }

      saveHistory({
        title: data.title || "Media",
        type: data.kind || "video",
        url
      });

      msg("Media found successfully.");

    } catch (error) {
      msg(error.message || "Something went wrong.", true);
    } finally {
      setBusy(button, false);
    }
  }

  if ($("go")) {
    $("go").addEventListener("click", lookupMedia);
  }

  if ($("url")) {
    $("url").addEventListener("keydown", event => {
      if (event.key === "Enter") lookupMedia();
    });
  }

  /* =========================================
     VIDEO RESULTS
     ========================================= */

  function showVideo(data, url) {
    if (!$("result")) return;

    $("result").hidden = false;

    const thumb = $("thumb");

    if (thumb) {
      if (data.thumbnail) {
        thumb.src = data.thumbnail;
        thumb.hidden = false;
      } else {
        thumb.hidden = true;
      }
    }

    if ($("title")) {
      $("title").textContent = data.title || "Untitled video";
    }

    const details = [];

    if (data.uploader) details.push(data.uploader);

    if (data.duration) {
      details.push(formatDuration(data.duration));
    }

    if ($("meta")) {
      $("meta").textContent = details.join(" • ");
    }

    if ($("qwrap")) $("qwrap").hidden = false;

    const quality = $("quality");

    if (quality) {
      quality.replaceChildren();

      const best = document.createElement("option");
      best.value = "best";
      best.textContent = "Best available";
      quality.appendChild(best);

      (data.heights || []).slice().reverse().forEach(height => {
        const option = document.createElement("option");
        option.value = String(height);
        option.textContent = height + "p";
        quality.appendChild(option);
      });
    }

    if ($("dlv")) $("dlv").hidden = false;
    if ($("dla")) $("dla").hidden = false;
    if ($("cap")) $("cap").hidden = false;

    currentMedia = {
      ...data,
      sourceUrl: url
    };

    const oldGallery = $("photoGallery");
    if (oldGallery) oldGallery.remove();
  }

  /* =========================================
     PHOTO RESULTS
     ========================================= */

  function showPhotos(data, url) {
    if (!$("result")) return;

    $("result").hidden = false;

    if ($("title")) {
      $("title").textContent = data.title || "Photos";
    }

    if ($("meta")) {
      $("meta").textContent =
        (data.photos || []).length + " photos found";
    }

    if ($("thumb")) $("thumb").hidden = true;
    if ($("qwrap")) $("qwrap").hidden = true;
    if ($("dlv")) $("dlv").hidden = true;
    if ($("dla")) $("dla").hidden = true;
    if ($("cap")) $("cap").hidden = false;

    const inner = $("result").querySelector(".inner");

    if (!inner) {
      msg("Photo gallery area could not be found.", true);
      return;
    }

    const oldGallery = $("photoGallery");
    if (oldGallery) oldGallery.remove();

    const gallery = document.createElement("div");
    gallery.id = "photoGallery";
    gallery.className = "photo-gallery";

    (data.photos || []).forEach((photo, index) => {
      const card = document.createElement("div");
      card.className = "photo-card";

      const image = document.createElement("img");
      image.alt = "Photo " + (index + 1);
      image.loading = "lazy";
      image.src =
        "/api/photo?inline=1&src=" +
        encodeURIComponent(photo);

      const download = document.createElement("a");
      download.textContent = "Download photo";
      download.href =
        "/api/photo?src=" + encodeURIComponent(photo);

      download.download =
        "wolves-grab-photo-" + (index + 1) + ".jpg";

      card.append(image, download);
      gallery.appendChild(card);
    });

    const allButton = document.createElement("button");
    allButton.type = "button";
    allButton.className = "primary";
    allButton.textContent = "Download all photos";

    allButton.addEventListener("click", async () => {
      for (let i = 0; i < (data.photos || []).length; i++) {
        const link = document.createElement("a");

        link.href =
          "/api/photo?src=" +
          encodeURIComponent(data.photos[i]);

        link.download =
          "wolves-grab-photo-" + (i + 1) + ".jpg";

        document.body.appendChild(link);
        link.click();
        link.remove();

        await new Promise(resolve => setTimeout(resolve, 500));
      }
    });

    gallery.appendChild(allButton);
    inner.appendChild(gallery);

    currentMedia = {
      ...data,
      sourceUrl: url
    };
  }

  /* =========================================
     DOWNLOAD ACTIONS
     ========================================= */

  function startDownload(kind) {
    if (!currentMedia || !currentMedia.sourceUrl) {
      msg("Find a video first.", true);
      return;
    }

    const quality = $("quality")?.value || "best";

    const url =
      "/api/download?kind=" + encodeURIComponent(kind) +
      "&quality=" + encodeURIComponent(quality) +
      "&url=" + encodeURIComponent(currentMedia.sourceUrl);

    window.location.href = url;

    msg("Your download is starting.");
  }

  if ($("dlv")) {
    $("dlv").addEventListener("click", () => {
      startDownload("video");
    });
  }

  if ($("dla")) {
    $("dla").addEventListener("click", () => {
      startDownload("audio");
    });
  }

  if ($("cap")) {
    $("cap").addEventListener("click", () => {
      if (!currentMedia) return;

      copyText(
        currentMedia.caption || currentMedia.title || ""
      );
    });
  }

  /* =========================================
     FORM FIELD HELPERS
     ========================================= */

  function setFormField(form, name, value) {
    let field = form.elements.namedItem(name);

    if (field && field.value !== undefined) {
      field.value = String(value);
      return;
    }

    field = document.createElement("input");
    field.type = "hidden";
    field.name = name;
    field.value = String(value);
    form.appendChild(field);
  }

  function getFormField(form, name) {
    const field = form.elements.namedItem(name);
    return field ? Number(field.value) : 0;
  }

  function makeEditor(title) {
    const wrapper = document.createElement("section");
    wrapper.className = "wg-editor";

    const heading = document.createElement("h3");
    heading.textContent = title;

    wrapper.appendChild(heading);
    return wrapper;
  }

  function makeButton(text) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = text;
    return button;
  }

  function formatEditorTime(seconds) {
    if (!Number.isFinite(seconds)) return "0:00";

    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);

    return mins + ":" + String(secs).padStart(2, "0");
  }

  function placeEditor(form, editor, fileInput) {
    const parent = fileInput.parentElement;

    if (parent && parent !== form) {
      parent.insertAdjacentElement("afterend", editor);
    } else {
      form.insertBefore(editor, form.firstChild);
    }
  }

  function getObjectUrl(fileInput) {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return null;

    return URL.createObjectURL(file);
  }

  function rememberObjectUrl(input, url) {
    const previous = editorUrls.get(input);

    if (previous) URL.revokeObjectURL(previous);

    editorUrls.set(input, url);
  }

  /* =========================================
     VIDEO AND AUDIO VISUAL EDITOR
     ========================================= */

  function setupMediaEditor(form, type) {
    if (!form || form.dataset.wgEditorReady === "true") return;

    const fileInput = form.querySelector('input[type="file"]');
    if (!fileInput) return;

    form.dataset.wgEditorReady = "true";

    const isVideo = type === "video";

    const editor = makeEditor(
      isVideo
        ? "Video preview & trimming"
        : "Audio preview & trimming"
    );

    const media = document.createElement(
      isVideo ? "video" : "audio"
    );

    media.className = isVideo
      ? "wg-preview"
      : "wg-audio-preview";

    media.controls = true;
    media.preload = "metadata";

    if (isVideo) media.playsInline = true;

    editor.appendChild(media);

    const timeline = document.createElement("div");
    timeline.className = "wg-timeline";

    const track = document.createElement("div");
    track.className = "wg-timeline-track";

    const selected = document.createElement("div");
    selected.className = "wg-timeline-selected";

    const startRange = document.createElement("input");
    startRange.type = "range";
    startRange.min = "0";
    startRange.max = "100";
    startRange.value = "0";
    startRange.step = "0.1";
    startRange.setAttribute("aria-label", "Trim start");

    const endRange = document.createElement("input");
    endRange.type = "range";
    endRange.min = "0";
    endRange.max = "100";
    endRange.value = "100";
    endRange.step = "0.1";
    endRange.setAttribute("aria-label", "Trim end");

    timeline.append(
      track,
      selected,
      startRange,
      endRange
    );

    editor.appendChild(timeline);

    const labels = document.createElement("div");
    labels.className = "wg-time-labels";

    const startLabel = document.createElement("span");
    const endLabel = document.createElement("span");

    labels.append(startLabel, endLabel);
    editor.appendChild(labels);

    const controls = document.createElement("div");
    controls.className = "wg-editor-controls";

    const previewButton = makeButton("Preview selection");
    const stopButton = makeButton("Stop preview");

    controls.append(previewButton, stopButton);
    editor.appendChild(controls);

    const hint = document.createElement("p");
    hint.className = "wg-editor-hint";
    hint.textContent =
      "Drag the two handles to choose the section you want to keep.";

    editor.appendChild(hint);

    placeEditor(form, editor, fileInput);

    let duration = 0;
    let start = 0;
    let end = 0;

    function updateTimeline() {
      if (!duration) return;

      const left = (start / duration) * 100;
      
      const right = (end / duration) * 100;

      selected.style.left = left + "%";
      selected.style.width = (right - left) + "%";

      startLabel.textContent = "Start: " + formatEditorTime(start);
      endLabel.textContent = "End: " + formatEditorTime(end);

      setFormField(form, "start", start.toFixed(2));
      setFormField(form, "end", end.toFixed(2));
    }

    function updateFromRanges() {
      if (!duration) return;

      start = (Number(startRange.value) / 100) * duration;
      end = (Number(endRange.value) / 100) * duration;

      if (start >= end) {
        if (document.activeElement === startRange) {
          start = Math.max(0, end - 0.1);
          startRange.value = String((start / duration) * 100);
        } else {
          end = Math.min(duration, start + 0.1);
          endRange.value = String((end / duration) * 100);
        }
      }

      updateTimeline();
    }

    startRange.addEventListener("input", updateFromRanges);
    endRange.addEventListener("input", updateFromRanges);

    media.addEventListener("loadedmetadata", () => {
      duration = media.duration;

      if (!Number.isFinite(duration) || duration <= 0) {
        msg("Could not read this media duration.", true);
        return;
      }

      start = 0;
      end = duration;

      startRange.value = "0";
      endRange.value = "100";

      updateTimeline();
    });

    media.addEventListener("timeupdate", () => {
      if (media.currentTime >= end && !media.paused) {
        media.pause();
        media.currentTime = start;
      }
    });

    previewButton.addEventListener("click", async () => {
      if (!duration) {
        msg("Choose a media file first.", true);
        return;
      }

      if (end <= start) {
        msg("Choose a valid section to preview.", true);
        return;
      }

      try {
        media.currentTime = start;
        await media.play();
      } catch {
        msg("Couldn't play this preview.", true);
      }
    });

    stopButton.addEventListener("click", () => {
      media.pause();

      if (duration) {
        media.currentTime = start;
      }
    });

    fileInput.addEventListener("change", () => {
      const url = getObjectUrl(fileInput);

      media.pause();
      media.removeAttribute("src");
      media.load();

      if (!url) {
        duration = 0;
        start = 0;
        end = 0;
        startLabel.textContent = "Start: 0:00";
        endLabel.textContent = "End: 0:00";
        selected.style.width = "0%";
        return;
      }

      rememberObjectUrl(fileInput, url);
      media.src = url;
      media.load();
    });
  }

  /* =========================================
     IMAGE CROP VISUAL EDITOR
     ========================================= */

  function setupCropEditor() {
    const form = $("imageCropForm");

    if (!form || form.dataset.wgEditorReady === "true") return;

    const fileInput = form.querySelector('input[type="file"]');
    if (!fileInput) return;

    form.dataset.wgEditorReady = "true";

    const editor = makeEditor("Image crop preview");

    const stage = document.createElement("div");
    stage.className = "wg-crop-stage";

    const canvas = document.createElement("canvas");
    canvas.className = "wg-crop-canvas";

    stage.appendChild(canvas);
    editor.appendChild(stage);

    const info = document.createElement("p");
    info.className = "wg-crop-info";
    info.textContent = "Choose an image, then drag across it to select the crop area.";

    editor.appendChild(info);

    placeEditor(form, editor, fileInput);

    const context = canvas.getContext("2d");

    if (!context) {
      info.textContent = "Image preview is unavailable on this device.";
      return;
    }

    let image = null;
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let selection = null;

    function getCanvasPoint(event) {
      const rect = canvas.getBoundingClientRect();

      return {
        x: Math.max(0, Math.min(
          canvas.width,
          (event.clientX - rect.left) * canvas.width / rect.width
        )),
        y: Math.max(0, Math.min(
          canvas.height,
          (event.clientY - rect.top) * canvas.height / rect.height
        ))
      };
    }

    function drawCropPreview() {
      if (!image) return;

      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);

      if (!selection) return;

      const { x, y, width, height } = selection;

      context.save();

      context.fillStyle = "rgba(0, 0, 0, 0.48)";
      context.fillRect(0, 0, canvas.width, canvas.height);

      context.clearRect(x, y, width, height);
      context.drawImage(
        image,
        x, y, width, height,
        x, y, width, height
      );

      context.strokeStyle = "#55bd83";
      context.lineWidth = Math.max(2, canvas.width / 400);
      context.strokeRect(x, y, width, height);

      context.restore();
    }

    function updateCropFields() {
      if (!selection) return;

      const left = Math.round(selection.x);
      const top = Math.round(selection.y);
      const width = Math.round(selection.width);
      const height = Math.round(selection.height);

      setFormField(form, "left", left);
      setFormField(form, "top", top);
      setFormField(form, "width", width);
      setFormField(form, "height", height);

      info.textContent =
        "Selected area: " + width + " × " + height + " pixels";
    }

    canvas.addEventListener("pointerdown", event => {
      if (!image) return;

      event.preventDefault();
      canvas.setPointerCapture(event.pointerId);

      const point = getCanvasPoint(event);

      startX = point.x;
      startY = point.y;
      dragging = true;

      selection = {
        x: startX,
        y: startY,
        width: 1,
        height: 1
      };

      drawCropPreview();
    });

    canvas.addEventListener("pointermove", event => {
      if (!dragging || !image) return;

      const point = getCanvasPoint(event);

      selection = {
        x: Math.min(startX, point.x),
        y: Math.min(startY, point.y),
        width: Math.abs(point.x - startX),
        height: Math.abs(point.y - startY)
      };

      drawCropPreview();
      updateCropFields();
    });

    function finishCropSelection() {
      if (!dragging) return;

      dragging = false;

      if (!selection || selection.width < 2 || selection.height < 2) {
        selection = null;
        drawCropPreview();
        info.textContent = "Selection too small. Drag to choose a larger area.";
        return;
      }

      updateCropFields();
      drawCropPreview();
    }

    canvas.addEventListener("pointerup", finishCropSelection);
    canvas.addEventListener("pointercancel", finishCropSelection);

    fileInput.addEventListener("change", () => {
      const file = fileInput.files && fileInput.files[0];

      image = null;
      selection = null;

      if (!file) {
        canvas.width = 0;
        canvas.height = 0;
        info.textContent = "Choose an image to begin.";
        return;
      }

      if (!file.type.startsWith("image/")) {
        msg("Please choose an image file.", true);
        return;
      }

      const url = getObjectUrl(fileInput);

      if (!url) return;

      rememberObjectUrl(fileInput, url);

      const newImage = new Image();

      newImage.onload = () => {
        image = newImage;

        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;

        selection = {
          x: 0,
          y: 0,
          width: canvas.width,
          height: canvas.height
        };

        updateCropFields();
        drawCropPreview();
      };

      newImage.onerror = () => {
        msg("Couldn't load this image preview.", true);
      };

      newImage.src = url;
    });
  }

  /* =========================================
     FILE PROCESSING
     ========================================= */

  const processingForms = {
    imageResizeForm: {
      endpoint: "/api/image/process",
      action: "resize"
    },
    imageCompressForm: {
      endpoint: "/api/image/process",
      action: "compress"
    },
    imageConvertForm: {
      endpoint: "/api/image/process",
      action: "convert"
    },
    imageCropForm: {
      endpoint: "/api/image/process",
      action: "crop"
    },
    videoTrimForm: {
      endpoint: "/api/media/process",
      action: "video_trim"
    },
    videoResizeForm: {
      endpoint: "/api/media/process",
      action: "video_resize"
    },
    videoConvertForm: {
      endpoint: "/api/media/process",
      action: "video_convert"
    },
    audioExtractForm: {
      endpoint: "/api/media/process",
      action: "audio_extract"
    },
    audioTrimForm: {
      endpoint: "/api/media/process",
      action: "audio_trim"
    },
    audioConvertForm: {
      endpoint: "/api/media/process",
      action: "audio_convert"
    }
  };

  async function processForm(event) {
    event.preventDefault();

    const form = event.currentTarget;
    const config = processingForms[form.id];

    if (!config) return;

    const fileInput = form.querySelector('input[type="file"]');

    if (!fileInput || !fileInput.files || !fileInput.files[0]) {
      msg("Choose a file first.", true);
      return;
    }

    const submitButton = form.querySelector(
      'button[type="submit"], input[type="submit"]'
    );

    setBusy(submitButton, true, "Processing...");

    try {
      const formData = new FormData(form);
      formData.set("action", config.action);

      const response = await fetch(config.endpoint, {
        method: "POST",
        body: formData
      });

      if (!response.ok) {
        let errorMessage = "Processing failed.";

        try {
          const data = await response.json();
          errorMessage = data.error || errorMessage;
        } catch {
          // The server did not return a JSON error.
        }

        throw new Error(errorMessage);
      }

      const contentType = response.headers.get("content-type") || "";

      if (contentType.includes("application/json")) {
        const data = await response.json();

        if (data.error) throw new Error(data.error);

        throw new Error(
          data.message || "The server did not return a processed file."
        );
      }

      const blob = await response.blob();

      if (!blob.size) {
        throw new Error("The server returned an empty file.");
      }

      const disposition = response.headers.get("content-disposition") || "";
      const filenameMatch = disposition.match(/filename="?([^";]+)"?/i);

      const filename = filenameMatch
        ? filenameMatch[1]
        : "wolves-grab-processed-file";

      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = downloadUrl;
      link.download = filename;

      document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(() => URL.revokeObjectURL(downloadUrl), 30000);

      msg("Your processed file is ready.");

    } catch (error) {
      msg(error.message || "Something went wrong while processing.", true);
    } finally {
      setBusy(submitButton, false);
    }
  }

  Object.keys(processingForms).forEach(id => {
    const form = $(id);

    if (form) {
      form.addEventListener("submit", processForm);
    }
  });

  /* =========================================
     SHARE APP
     ========================================= */

  if ($("share")) {
    $("share").addEventListener("click", async () => {
      const shareData = {
        title: "Wolves Grab",
        text: "Try Wolves Grab by WolvesPowers.",
        url: window.location.origin
      };

      try {
        if (navigator.share) {
          await navigator.share(shareData);
        } else {
          await copyText(shareData.url);
        }
      } catch (error) {
        if (error.name !== "AbortError") {
          msg("Couldn't share the app.", true);
        }
      }
    });
  }

  /* =========================================
     THEME
     ========================================= */

  function applyTheme(theme) {
    document.body.classList.toggle("light", theme === "light");
    document.body.classList.toggle("light-mode", theme === "light");

    const button = $("theme");

    if (button) {
      button.textContent =
        theme === "light" ? "Dark mode" : "Light mode";
    }
  }

  let savedTheme = "dark";

  try {
    savedTheme = localStorage.getItem(THEME_KEY) || "dark";
  } catch {
    // Use the default theme.
  }

  applyTheme(savedTheme);

  if ($("theme")) {
    $("theme").addEventListener("click", () => {
      const nextTheme =
        document.body.classList.contains("light") ||
        document.body.classList.contains("light-mode")
          ? "dark"
          : "light";

      try {
        localStorage.setItem(THEME_KEY, nextTheme);
      } catch {
        // Theme still changes for this session.
      }

      applyTheme(nextTheme);
    });
  }

  /* =========================================
     PWA INSTALL
     ========================================= */

  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    installPrompt = event;

    if ($("install")) {
      $("install").hidden = false;
    }
  });

  if ($("install")) {
    $("install").addEventListener("click", async () => {
      if (!installPrompt) {
        msg("Use your browser menu to install Wolves Grab.");
        return;
      }

      installPrompt.prompt();

      try {
        await installPrompt.userChoice;
      } catch {
        // The installation prompt may have been dismissed.
      }

      installPrompt = null;
      $("install").hidden = true;
    });
  }

  window.addEventListener("appinstalled", () => {
    installPrompt = null;

    if ($("install")) {
      $("install").hidden = true;
    }

    msg("Wolves Grab was installed successfully.");
  });

  /* =========================================
     SERVICE WORKER
     ========================================= */

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js")
        .catch(error => {
          console.warn("Service worker registration failed:", error);
        });
    });
  }

  /* =========================================
     INITIALIZE VISUAL EDITORS
     ========================================= */

  addEditorStyles();

  setupMediaEditor($("videoTrimForm"), "video");
  setupMediaEditor($("audioTrimForm"), "audio");
  setupCropEditor();

  /* =========================================
     SHARE TARGET
     ========================================= */

  try {
    const params = new URLSearchParams(window.location.search);
    const sharedUrl = params.get("url") || params.get("text");

    if (sharedUrl && $("url")) {
      $("url").value = sharedUrl;

      openView("downloader");

      window.history.replaceState(
        {},
        document.title,
        window.location.pathname
      );
    }
  } catch (error) {
    console.warn("Could not read shared link:", error);
  }

  /* =========================================
     STARTUP
     ========================================= */

  renderHistory();
  openView("home");

  console.log("Wolves Grab initialized successfully.");
}

/* =========================================
   START AFTER THE PAGE IS READY
   ========================================= */

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initWolvesGrab);
} else {
  initWolvesGrab();
  }
       
