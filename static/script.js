
"use strict";

/* =========================================
   WOLVES GRAB - MAIN JAVASCRIPT
   ========================================= */

const $ = id => document.getElementById(id);

const HISTORY_KEY = "wg-history";
const THEME_KEY = "wg-theme";

let currentMedia = null;
let installPrompt = null;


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

  window.scrollTo({ top: 0, behavior: "smooth" });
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
    return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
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

  localStorage.setItem(
    HISTORY_KEY,
    JSON.stringify(history.slice(0, 30))
  );

  renderHistory();
}

function renderHistory() {
  const list = $("hlist");
  const empty = $("empty-library");

  if (!list) return;

  const history = getHistory();

  list.replaceChildren();

  if (empty) empty.hidden = history.length > 0;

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
      $("url").value = item.url || "";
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
      msg("Clipboard access unavailable. Paste the link manually.", true);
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
    button.dataset.originalText = button.textContent;
    button.textContent = label || "Working...";
    button.disabled = true;
  } else {
    button.textContent =
      button.dataset.originalText || button.textContent;
    button.disabled = false;
  }
}

async function lookupMedia() {
  const url = $("url").value.trim();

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
  $("result").hidden = true;

  try {
    const response = await fetch(
      "/api/info?url=" + encodeURIComponent(url)
    );

    const data = await response.json();

    if (!response.ok || data.error) {
      throw new Error(data.error || "Couldn't find this media.");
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
  $("result").hidden = false;

  const thumb = $("thumb");

  if (data.thumbnail) {
    thumb.src = data.thumbnail;
    thumb.hidden = false;
  } else {
    thumb.hidden = true;
  }

  $("title").textContent = data.title || "Untitled video";

  const details = [];

  if (data.uploader) details.push(data.uploader);

  if (data.duration) {
    details.push(formatDuration(data.duration));
  }

  $("meta").textContent = details.join(" • ");

  $("qwrap").hidden = false;

  const quality = $("quality");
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

  $("dlv").hidden = false;
  $("dla").hidden = false;
  $("cap").hidden = false;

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
  $("result").hidden = false;

  $("title").textContent = data.title || "Photos";
  $("meta").textContent =
    (data.photos || []).length + " photos found";

  $("thumb").hidden = true;
  $("qwrap").hidden = true;

  $("dlv").hidden = true;
  $("dla").hidden = true;
  $("cap").hidden = false;

  const inner = $("result").querySelector(".inner");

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
      "/api/photo?inline=1&src=" + encodeURIComponent(photo);

    const download = document.createElement("a");
    download.textContent = "Download photo";
    download.href =
      "/api/photo?src=" + encodeURIComponent(photo);
    download.download = "wolves-grab-photo-" + (index + 1) + ".jpg";

    card.append(image, download);
    gallery.appendChild(card);
  });

  const allButton = document.createElement("button");
  allButton.type = "button";
  allButton.className = "primary";
  allButton.textContent = "Download all photos";

  allButton.addEventListener("click", async () => {
    for (let i = 0; i < data.photos.length; i++) {
      const link = document.createElement("a");
      link.href =
        "/api/photo?src=" + encodeURIComponent(data.photos[i]);
      link.download = "wolves-grab-photo-" + (i + 1) + ".jpg";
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

  const quality = $("quality").value;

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

    copyText(currentMedia.caption || currentMedia.title || "");
  });
}


/* =========================================
   FILE PROCESSING HELPERS
   ========================================= */

async function processForm(form, endpoint, action, filename) {
  const fileInput = form.querySelector('input[type="file"]');

  if (!fileInput || !fileInput.files.length) {
    msg("Choose a file first.", true);
    return;
  }

  const file = fileInput.files[0];

  const limit = endpoint.includes("/image/") ? 20 : 100;

  if (file.size > limit * 1024 * 1024) {
    msg("File is too large. Maximum size: " + limit + " MB.", true);
    return;
  }

  const button = form.querySelector('button[type="submit"]');

  const formData = new FormData(form);
  formData.set("action", action);

  setBusy(button, true, "Processing...");

  msg("Processing your file. Please wait.");

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      body: formData
    });

    const contentType = response.headers.get("content-type") || "";

    if (!response.ok || contentType.includes("application/json")) {
      let error = "Processing failed.";

      try {
        const result = await response.json();
        error = result.error || error;
      } catch {}

      throw new Error(error);
    }

    const blob = await response.blob();

    if (!blob.size) {
      throw new Error("The server returned an empty file.");
    }

    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = objectUrl;
    link.download = filename;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(objectUrl), 30000);

    msg("Your processed file is ready.");

  } catch (error) {
    msg(error.message || "Processing failed.", true);
  } finally {
    setBusy(button, false);
  }
}


/* =========================================
   IMAGE TOOL FORMS
   ========================================= */

const imageForms = [
  ["imageResizeForm", "resize", "wolves-grab-resized.png"],
  ["imageCompressForm", "compress", "wolves-grab-compressed.jpg"],
  ["imageConvertForm", "convert", "wolves-grab-converted"],
  ["imageCropForm", "crop", "wolves-grab-cropped.png"]
];

imageForms.forEach(([id, action, filename]) => {
  const form = $(id);

  if (!form) return;

  form.addEventListener("submit", event => {
    event.preventDefault();

    let outputName = filename;

    if (action === "convert") {
      const format = $("imageFormat").value.toLowerCase();
      outputName = "wolves-grab-converted." +
        (format === "jpeg" ? "jpg" : format);
    }

    processForm(
      form,
      "/api/image/process",
      action,
      outputName
    );
  });
});


/* =========================================
   MEDIA STUDIO FORMS
   ========================================= */

const mediaForms = [
  ["videoTrimForm", "video_trim", "wolves-grab-trimmed.mp4"],
  ["videoResizeForm", "video_resize", "wolves-grab-resized.mp4"],
  ["videoConvertForm", "video_convert", "wolves-grab-converted"],
  ["audioExtractForm", "audio_extract", "wolves-grab-audio.mp3"],
  ["audioTrimForm", "audio_trim", "wolves-grab-trimmed.mp3"],
  ["audioConvertForm", "audio_convert", "wolves-grab-converted"]
];

mediaForms.forEach(([id, action, filename]) => {
  const form = $(id);

  if (!form) return;

  form.addEventListener("submit", event => {
    event.preventDefault();

    let outputName = filename;

    if (action === "video_convert") {
      outputName += "." + $("videoFormat").value;
    }

    if (action === "audio_convert") {
      outputName += "." + $("audioFormat").value;
    }

    processForm(
      form,
      "/api/media/process",
      action,
      outputName
    );
  });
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
        msg("Sharing wasn't available.", true);
      }
    }
  });
}


/* =========================================
   DARK AND LIGHT THEME
   ========================================= */

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;

  localStorage.setItem(THEME_KEY, theme);

  if ($("themeLabel")) {
    $("themeLabel").textContent =
      theme === "dark" ? "Light mode" : "Dark mode";
  }
}

const savedTheme = localStorage.getItem(THEME_KEY) || "light";
applyTheme(savedTheme);

if ($("theme")) {
  $("theme").addEventListener("click", () => {
    const current =
      document.documentElement.dataset.theme || "light";

    applyTheme(current === "dark" ? "light" : "dark");
  });
}


/* =========================================
   PWA INSTALLATION
   ========================================= */

window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  installPrompt = event;

  if ($("install")) $("install").hidden = false;
});

if ($("install")) {
  $("install").addEventListener("click", async () => {
    if (!installPrompt) {
      msg("Use your browser menu to install Wolves Grab.");
      return;
    }

    installPrompt.prompt();

    await installPrompt.userChoice;

    installPrompt = null;
    $("install").hidden = true;
  });
}

window.addEventListener("appinstalled", () => {
  msg("Wolves Grab has been installed.");
});


/* =========================================
   SERVICE WORKER
   ========================================= */

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js")
      .catch(() => {
        console.log("Service worker registration failed.");
      });
  });
}


/* =========================================
   SHARE TARGET
   ========================================= */

const sharedParams = new URLSearchParams(window.location.search);

const sharedUrl =
  sharedParams.get("url") ||
  sharedParams.get("text") ||
  "";

if (sharedUrl && $("url")) {
  $("url").value = sharedUrl;

  const cleanUrl = window.location.pathname;
  window.history.replaceState({}, "", cleanUrl);

  openView("downloader");
}


/* =========================================
   STARTUP
   ========================================= */

renderHistory();
openView("home");
    
