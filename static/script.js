
"use strict";

/* =========================================================
   WOLVES GRAB — COMPLETE FRONTEND
   ========================================================= */

const $ = id => document.getElementById(id);

const API = {
  info: "/api/info",
  download: "/api/download",
  media: "/api/media/process",
  image: "/api/image/process"
};

const state = {
  info: null,
  history: [],
  photos: [],
  videoUrl: null,
  audioUrl: null,
  imageUrl: null,
  crop: null
};

const msg = (text, error = false) => {
  const el = $("msg");
  if (!el) return;
  el.textContent = text;
  el.className = error ? "err" : "";
};

const fmt = seconds => {
  seconds = Number(seconds) || 0;
  return Math.floor(seconds / 60) + ":" +
    String(Math.floor(seconds % 60)).padStart(2, "0");
};

const getUrl = () => {
  const field = $("url");
  return field ? field.value.trim() : "";
};

async function apiRequest(url, options = {}) {
  const response = await fetch(url, options);
  const type = response.headers.get("content-type") || "";

  if (!response.ok) {
    let message = "Request failed.";
    try {
      const data = type.includes("json")
        ? await response.json()
        : null;
      message = data?.error || data?.message || message;
    } catch {}
    throw new Error(message);
  }

  if (type.includes("application/json")) {
    const data = await response.json();
    if (data.error) throw new Error(data.error);
    return data;
  }

  return response;
}

/* =========================================================
   NAVIGATION
   ========================================================= */

function showView(name) {
  document.querySelectorAll("[data-view]").forEach(el => {
    el.classList.toggle(
      "active",
      el.dataset.view === name
    );
  });

  document.querySelectorAll("[data-open]").forEach(el => {
    el.classList.toggle(
      "active",
      el.dataset.open === name
    );
  });

  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.querySelectorAll("[data-open]").forEach(button => {
  button.addEventListener("click", () => {
    showView(button.dataset.open);
  });
});

document.querySelectorAll("[data-nav]").forEach(button => {
  button.addEventListener("click", () => {
    showView(button.dataset.nav);
  });
});

/* =========================================================
   DOWNLOADER
   ========================================================= */

async function getInformation() {
  const url = getUrl();

  if (!url) {
    msg("Paste a media link first.", true);
    return;
  }

  msg("Getting media information...");

  if ($("result")) $("result").hidden = true;

  try {
    const data = await apiRequest(API.info, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url })
    });

    state.info = data;

    if ($("title")) {
      $("title").textContent =
        data.title || "Media information";
    }

    if ($("meta")) {
      $("meta").textContent =
        data.duration
          ? "Duration: " + fmt(data.duration)
          : "Media ready";
    }

    if ($("thumb")) {
      if (data.thumbnail) {
        $("thumb").src = data.thumbnail;
        $("thumb").hidden = false;
      } else {
        $("thumb").hidden = true;
      }
    }

    if ($("result")) $("result").hidden = false;

    if ($("qwrap")) {
      $("qwrap").hidden = !data.formats?.length;
    }

    msg("Media information loaded.");
    addHistory({
      title: data.title || url,
      url,
      date: Date.now(),
      type: "media"
    });

  } catch (error) {
    msg(error.message || "Could not load this media.", true);
  }
}

async function downloadMedia(kind) {
  const url = getUrl();

  if (!url) {
    msg("Paste a media link first.", true);
    return;
  }

  msg("Preparing your download...");

  try {
    const quality = $("quality")?.value || "best";

    const response = await apiRequest(API.download, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url,
        type: kind,
        quality
      })
    });

    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = objectUrl;
    link.download =
      response.headers.get("content-disposition")
        ?.match(/filename="?([^"]+)"?/)?.[1] ||
      (kind === "audio" ? "wolves-grab-audio" : "wolves-grab-video");

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
    msg("Download started successfully.");

  } catch (error) {
    msg(error.message || "Download failed.", true);
  }
}

$("go")?.addEventListener("click", getInformation);

$("paste")?.addEventListener("click", async () => {
  try {
    $("url").value = await navigator.clipboard.readText();
    msg("Link pasted.");
  } catch {
    msg("Clipboard access is unavailable.", true);
  }
});

$("dlv")?.addEventListener("click", () => downloadMedia("video"));
$("dla")?.addEventListener("click", () => downloadMedia("audio"));

$("url")?.addEventListener("keydown", event => {
  if (event.key === "Enter") getInformation();
});

/* =========================================================
   HISTORY / LIBRARY
   ========================================================= */

function loadHistory() {
  try {
    state.history = JSON.parse(
      localStorage.getItem("wolvesGrabHistory") || "[]"
    );
  } catch {
    state.history = [];
  }

  renderHistory();
}

function addHistory(item) {
  state.history.unshift(item);
  state.history = state.history.slice(0, 50);

  try {
    localStorage.setItem(
      "wolvesGrabHistory",
      JSON.stringify(state.history)
    );
  } catch {}

  renderHistory();
}

function renderHistory() {
  const list = $("hlist");
  if (!list) return;

  list.innerHTML = "";

  if (!state.history.length) {
    list.textContent = "Your recent activity will appear here.";
    return;
  }

  state.history.forEach(item => {
    const row = document.createElement("div");
    row.className = "history-item";

    const title = document.createElement("span");
    title.textContent = item.title || "Media";

    const date = document.createElement("small");
    date.textContent = new Date(item.date).toLocaleString();

    row.append(title, date);
    list.appendChild(row);
  });
}

$("hclear")?.addEventListener("click", () => {
  state.history = [];
  localStorage.removeItem("wolvesGrabHistory");
  renderHistory();
});

/* =========================================================
   FORM PROCESSING
   ========================================================= */

async function processForm(form, endpoint, action) {
  const button = form.querySelector('[type="submit"]');
  const originalText = button?.textContent;

  try {
    if (button) {
      button.disabled = true;
      button.textContent = "Processing...";
    }

    const formData = new FormData(form);
    formData.set("action", action);

    const response = await fetch(endpoint, {
      method: "POST",
      body: formData
    });

    if (!response.ok) {
      let error = "Processing failed.";
      try {
        const data = await response.json();
        error = data.error || error;
      } catch {}
      throw new Error(error);
    }

    const blob = await response.blob();

    if (!blob.size) {
      throw new Error("The server returned an empty file.");
    }

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download =
      response.headers.get("content-disposition")
        ?.match(/filename="?([^"]+)"?/)?.[1] ||
      "wolves-grab-output";

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 60000);

    addHistory({
      title: action.replaceAll("_", " "),
      date: Date.now(),
      type: action
    });

    showFormMessage(form, "Your file is ready.");

  } catch (error) {
    showFormMessage(form, error.message, true);
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = originalText;
    }
  }
}

function showFormMessage(form, text, error = false) {
  let output = form.querySelector(".form-message");

  if (!output) {
    output = document.createElement("p");
    output.className = "form-message";
    form.appendChild(output);
  }

  output.textContent = text;
  output.classList.toggle("err", error);
}

const mediaActions = {
  videoTrimForm: "video_trim",
  videoResizeForm: "video_resize",
  videoConvertForm: "video_convert",
  audioExtractForm: "audio_extract",
  audioTrimForm: "audio_trim",
  audioConvertForm: "audio_convert"
};

const imageActions = {
  imageResizeForm: "resize",
  imageCompressForm: "compress",
  imageConvertForm: "convert",
  imageCropForm: "crop"
};

Object.entries(mediaActions).forEach(([id, action]) => {
  const form = $(id);
  form?.addEventListener("submit", event => {
    event.preventDefault();
    processForm(form, API.media, action);
  });
});

Object.entries(imageActions).forEach(([id, action]) => {
  const form = $(id);
  form?.addEventListener("submit", event => {
    event.preventDefault();
    processForm(form, API.image, action);
  });
});

/* =========================================================
   VISUAL EDITOR STYLES
   ========================================================= */

const editorStyle = document.createElement("style");

editorStyle.textContent = `
.wg-editor {
  margin: 16px 0;
  padding: 14px;
  border-radius: 14px;
  background: var(--card, #f3f5f3);
  border: 1px solid var(--border, #d5ded8);
}
.wg-editor video,
.wg-editor audio {
  width: 100%;
  display: block;
  border-radius: 10px;
}
.wg-editor canvas {
  display: block;
  width: 100%;
  max-width: 100%;
  border-radius: 10px;
  touch-action: none;
}
.wg-timeline {
  position: relative;
  height: 38px;
  margin: 15px 0;
}
.wg-timeline input[type=range] {
  position: absolute;
  left: 0;
  top: 8px;
  width: 100%;
  pointer-events: none;
  appearance: none;
  background: transparent;
}
.wg-timeline input[type=range]::-webkit-slider-thumb {
  pointer-events: auto;
  appearance: none;
  width: 18px;
  height: 27px;
  border-radius: 6px;
  background: #23664b;
  border: 2px solid white;
}
.wg-timeline input[type=range]::-moz-range-thumb {
  pointer-events: auto;
  width: 16px;
  height: 25px;
  border-radius: 6px;
  background: #23664b;
  border: 2px solid white;
}
.wg-time-labels {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
}
.wg-crop-tools {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
}
.wg-crop-tools button,
.wg-editor button {
  padding: 9px 13px;
  border-radius: 8px;
  border: 0;
  cursor: pointer;
}
.wg-editor .wg-preview-label {
  font-size: 13px;
  opacity: .75;
  margin-bottom: 8px;
}
.wg-wave {
  width: 100%;
  height: 75px;
  margin-top: 12px;
}
`;

document.head.appendChild(editorStyle);

/* =========================================================
   VISUAL VIDEO AND AUDIO TIMELINES
   ========================================================= */

function createTimeline(form, type) {
  const fileInput = form.querySelector('input[type="file"]');
  if (!fileInput) return;

  const editor = document.createElement("section");
  editor.className = "wg-editor";

  const label = document.createElement("div");
  label.className = "wg-preview-label";
  label.textContent =
    type === "video"
      ? "VIDEO PREVIEW"
      : "AUDIO PREVIEW";

  const player = document.createElement(
    type === "video" ? "video" : "audio"
  );

  player.controls = true;
  player.preload = "metadata";

  const timeline = document.createElement("div");
  timeline.className = "wg-timeline";

  const start = document.createElement("input");
  const end = document.createElement("input");

  [start, end].forEach(input => {
    input.type = "range";
    input.min = "0";
    input.max = "1000";
    input.value = input === start ? "0" : "1000";
  });

  timeline.append(start, end);

  const labels = document.createElement("div");
  labels.className = "wg-time-labels";

  const startLabel = document.createElement("span");
  const endLabel = document.createElement("span");

  startLabel.textContent = "Start: 0:00";
  endLabel.textContent = "End: 0:00";

  labels.append(startLabel, endLabel);

  const wave = document.createElement("canvas");
  wave.className = "wg-wave";

  if (type === "audio") {
    editor.append(label, player, wave, timeline, labels);
  } else {
    editor.append(label, player, timeline, labels);
  }

  fileInput.insertAdjacentElement("afterend", editor);

  let duration = 0;
  let objectUrl = null;

  function updateFields() {
    const from = duration * Number(start.value) / 1000;
    const to = duration * Number(end.value) / 1000;

    startLabel.textContent = "Start: " + fmt(from);
    endLabel.textContent = "End: " + fmt(to);

    setFormValue(form, ["start", "start_time", "trim_start"], from);
    setFormValue(form, ["end", "end_time", "trim_end"], to);
  }

  start.addEventListener("input", () => {
    if (Number(start.value) > Number(end.value)) {
      start.value = end.value;
    }
    updateFields();
  });

  end.addEventListener("input", () => {
    if (Number(end.value) < Number(start.value)) {
      end.value = start.value;
    }
    updateFields();
  });

  player.addEventListener("loadedmetadata", () => {
    duration = player.duration || 0;
    updateFields();
  });

  player.addEventListener("timeupdate", () => {
    if (!duration) return;

    const current = player.currentTime;
    const from = duration * Number(start.value) / 1000;
    const to = duration * Number(end.value) / 1000;

    if (current >= to && to > from) {
      player.pause();
      player.currentTime = from;
    }
  });

  fileInput.addEventListener("change", () => {
    const file = fileInput.files?.[0];
    if (!file) return;

    if (objectUrl) URL.revokeObjectURL(objectUrl);

    objectUrl = URL.createObjectURL(file);
    player.src = objectUrl;

    start.value = "0";
    end.value = "1000";

    if (type === "audio") {
      drawWaveform(file, wave);
    }
  });
}

/* =========================================================
   FORM FIELD SYNCHRONIZATION
   ========================================================= */

function setFormValue(form, names, value) {
  const fields = [...form.querySelectorAll("input,select")];

  const found = fields.find(field =>
    names.some(name =>
      field.name?.toLowerCase() === name ||
      field.id?.toLowerCase() === name
    )
  );

  if (found) {
    found.value = String(value);
    found.dispatchEvent(new Event("input", { bubbles: true }));
    found.dispatchEvent(new Event("change", { bubbles: true }));
    return;
  }

  let hidden = form.querySelector(
    `input[type="hidden"][name="${names[0]}"]`
  );

  if (!hidden) {
    hidden = document.createElement("input");
    hidden.type = "hidden";
    hidden.name = names[0];
    form.appendChild(hidden);
  }

  hidden.value = String(value);
}

/* =========================================================
   AUDIO WAVEFORM
   ========================================================= */

async function drawWaveform(file, canvas) {
  const context = canvas.getContext("2d");
  const width = Math.max(300, canvas.clientWidth * 2);
  const height = 150;

  canvas.width = width;
  canvas.height = height;

  context.clearRect(0, 0, width, height);

  try {
    const AudioContext =
      window.AudioContext || window.webkitAudioContext;

    const audioContext = new AudioContext();
    const buffer = await audioContext.decodeAudioData(
      await file.arrayBuffer()
    );

    const samples = buffer.getChannelData(0);
    const step = Math.ceil(samples.length / width);

    for (let x = 0; x < width; x++) {
      let min = 1;
      let max = -1;

      for (
        let i = x * step;
        i < Math.min((x + 1) * step, samples.length);
        i++
      ) {
        min = Math.min(min, samples[i]);
        max = Math.max(max, samples[i]);
      }

      const top = (1 + min) * height / 2;
      const bottom = (1 + max) * height / 2;

      context.fillStyle = "#28734f";
      context.fillRect(x, top, 1, Math.max(1, bottom - top));
    }

    await audioContext.close();

  } catch {
    context.fillStyle = "#28734f";

    for (let x = 0; x < width; x += 4) {
      const h = 10 + Math.random() * 100;
      context.fillRect(x, (height - h) / 2, 2, h);
    }
  }
}

/* =========================================================
   VISUAL IMAGE CROP
   ========================================================= */

function createCropEditor(form) {
  const fileInput = form.querySelector('input[type="file"]');
  if (!fileInput) return;

  const editor = document.createElement("section");
  editor.className = "wg-editor";

  const label = document.createElement("div");
  label.className = "wg-preview-label";
  label.textContent = "IMAGE CROP PREVIEW — DRAG TO SELECT";

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");

  const tools = document.createElement("div");
  tools.className = "wg-crop-tools";

  const reset = document.createElement("button");
  reset.type = "button";
  reset.textContent = "Reset selection";

  tools.append(reset);
  editor.append(label, canvas, tools);

  fileInput.insertAdjacentElement("afterend", editor);

  const image = new Image();

  let imageWidth = 0;
  let imageHeight = 0;
  let scale = 1;
  let selection = null;
  let dragging = false;
  let pointerStart = null;

  function draw() {
    if (!imageWidth || !imageHeight) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

    if (!selection) return;

    const { x, y, width, height } = selection;

    ctx.fillStyle = "rgba(0,0,0,.5)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.clearRect(x, y, width, height);
    ctx.drawImage(
      image,
      x / scale,
      y / scale,
      width / scale,
      height / scale,
      x,
      y,
      width,
      height
    );

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, width, height);
  }

  function updateCropFields() {
    if (!selection) return;

    const x = Math.round(selection.x / scale);
    const y = Math.round(selection.y / scale);
    const width = Math.round(selection.width / scale);
    const height = Math.round(selection.height / scale);

    setFormValue(form, ["x", "left", "crop_x"], x);
    setFormValue(form, ["y", "top", "crop_y"], y);
    setFormValue(form, ["width", "crop_width"], width);
    setFormValue(form, ["height", "crop_height"], height);
  }

  function pointerPosition(event) {
    const rect = canvas.getBoundingClientRect();

    return {
      x: (event.clientX - rect.left) * canvas.width / rect.width,
      y: (event.clientY - rect.top) * canvas.height / rect.height
    };
  }

  canvas.addEventListener("pointerdown", event => {
    if (!imageWidth) return;

    dragging = true;
    pointerStart = pointerPosition(event);

    selection = {
      x: pointerStart.x,
      y: pointerStart.y,
      width: 0,
      height: 0
    };

    canvas.setPointerCapture(event.pointerId);
    draw();
  });

  canvas.addEventListener("pointermove", event => {
    if (!dragging || !pointerStart) return;

    const current = pointerPosition(event);

    selection = {
      x: Math.min(pointerStart.x, current.x),
      y: Math.min(pointerStart.y, current.y),
      width: Math.abs(current.x - pointerStart.x),
      height: Math.abs(current.y - pointerStart.y)
    };

    draw();
  });

  canvas.addEventListener("pointerup", () => {
    if (!dragging) return;

    dragging = false;

    if (
      selection &&
      selection.width > 2 &&
      selection.height > 2
    ) {
      updateCropFields();
}
