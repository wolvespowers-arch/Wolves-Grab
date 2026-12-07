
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
      const right = (end
