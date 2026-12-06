
const $ = id => document.getElementById(id);

const msg = (t, e) => {
  $("msg").textContent = t;
  $("msg").className = e ? "err" : "";
  if (!e) $("report").hidden = true;
};

const fmt = s =>
  s ? Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0") : "";

const getUrl = () =>
  ($("url").value.match(/https?:\/\/\S+/) || [""])[0];

const OFFLINE = "You're offline. Connect to the internet to find a video or photo.";
const KEY = "wg-history";

let current = null;
let captionText = "";

const WAKE = [
  "The server is starting up. The first request can take up to a minute.",
  "Still starting. Thank you for your patience.",
  "Almost ready. Your request is being processed.",
  "The server is warming up. Your result will load shortly."
];

/* NAVIGATION */

function openView(name) {
  const valid = ["home", "downloader", "studio", "images", "library"];

  if (!valid.includes(name)) name = "home";

  document.querySelectorAll(".page").forEach(page => {
    page.classList.remove("active");
  });

  const target = $("view-" + name);
  if (target) target.classList.add("active");

  document.querySelectorAll(".nav-item").forEach(button => {
    const active = button.dataset.view === name;
    button.classList.toggle("active", active);
    button.setAttribute("aria-current", active ? "page" : "false");
  });

  if (name === "library") renderH();

  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.querySelectorAll(".nav-item").forEach(button => {
  button.addEventListener("click", () => {
    openView(button.dataset.view);
  });
});

document.querySelectorAll("[data-open]").forEach(button => {
  button.addEventListener("click", () => {
    openView(button.dataset.open);
  });
});

/* ERROR REPORTING */

function fail(text, url) {
  msg(text, true);

  const body =
    "Link: " + (url || "") +
    "\nProblem: " + text +
    "\nBrowser: " + navigator.userAgent;

  $("report").href =
    "mailto:wolvespowers@gmail.com?subject=" +
    encodeURIComponent("Wolves Grab problem") +
    "&body=" + encodeURIComponent(body);

  $("report").hidden = false;
}

/* LOCAL HISTORY */

const loadH = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || [];
  } catch (e) {
    return [];
  }
};

const saveH = list => {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch (e) {}
};

function renderH() {
  const list = loadH();

  $("history").style.display = list.length ? "block" : "none";
  $("empty-library").hidden = list.length > 0;

  const ul = $("hlist");
  ul.innerHTML = "";

  list.forEach(item => {
    const li = document.createElement("li");

    const title = document.createElement("span");
    title.className = "t";
    title.textContent = item.title || item.url;

    const button = document.createElement("button");
    button.textContent = "Open";

    button.onclick = () => {
      $("url").value = item.url;
      openView("downloader");
      $("go").click();
    };

    li.append(title, button);
    ul.append(li);
  });
}

function addHistory() {
  if (!current || current.url !== getUrl()) return;

  const list = loadH().filter(item => item.url !== current.url);

  list.unshift({
    title: current.title,
    url: current.url
  });

  saveH(list.slice(0, 10));
  renderH();
}

/* CAPTION COPYING */

async function copyCaption() {
  try {
    await navigator.clipboard.writeText(captionText);
    msg("Caption copied.");
  } catch (e) {
    msg("Couldn't copy automatically. Press and hold the caption to copy it.", true);
  }
}

/* PHOTO RESULTS */

function showPhotos(data, url) {
  current = {
    title: data.title || "Photos",
    url: url
  };

  captionText = data.caption || "";

  document.querySelector("#result .inner").style.display = "none";

  const previous = $("photos");
  if (previous) previous.remove();

  const box = document.createElement("div");
  box.id = "photos";

  const count = document.createElement("p");
  count.className = "pcount";
  count.textContent =
    data.photos.length +
    (data.photos.length === 1 ? " photo found" : " photos found");

  const grid = document.createElement("div");
  grid.className = "pgrid";

  const links = [];

  data.photos.forEach((src, index) => {
    const query =
      "src=" + encodeURIComponent(src) +
      "&name=photo-" + (index + 1);

    const figure = document.createElement("figure");

    const img = document.createElement("img");
    img.loading = "lazy";
    img.alt = "Photo " + (index + 1);
    img.src = "/api/photo?inline=1&" + query;

    const link = document.createElement("a");
    link.href = "/api/photo?" + query;
    link.textContent = "Save";
    link.setAttribute("download", "");
    link.addEventListener("click", () => addHistory());

    figure.append(img, link);
    grid.append(figure);
    links.push(link);
  });

  box.append(count, grid);

  if (data.photos.length > 1) {
    const all = document.createElement("button");
    all.id = "pall";
    all.textContent = "Save all photos";

    all.onclick = () => {
      links.forEach((link, index) => {
        setTimeout(() => link.click(), index * 700);
      });
    };

    box.append(all);
  }

  if (captionText) {
    const copy = document.createElement("button");
    copy.className = "alt";
    copy.textContent = "Copy caption";
    copy.onclick = copyCaption;
    box.append(copy);
  }

  $("result").append(box);
  $("result").style.display = "block";
  msg("");
}

/* VIDEO RESULTS */

function showVideo(data, url) {
  const oldPhotos = $("photos");
  if (oldPhotos) oldPhotos.remove();

  document.querySelector("#result .inner").style.display = "";

  current = {
    title: data.title,
    url: url
  };

  const heights = data.heights || [];
  const quality = $("quality");

  quality.innerHTML = "";

  if (heights.length > 1) {
    [["best", "Best available"]]
      .concat(heights.map(height => [String(height), height + "p"]))
      .forEach(option => {
        const element = document.createElement("option");
        element.value = option[0];
        element.textContent = option[1];
        quality.append(element);
      });

    $("qwrap").hidden = false;
  } else {
    $("qwrap").hidden = true;
  }

  captionText = data.caption || "";
  $("cap").hidden = !captionText;

  $("thumb").src = data.thumbnail || "";
  $("thumb").style.display = data.thumbnail ? "block" : "none";

  $("title").textContent = data.title || "Untitled";

  $("meta").textContent = [
    data.uploader,
    fmt(data.duration)
  ].filter(Boolean).join(" • ");

  $("result").style.display = "block";
  msg("");
}

/* FIND VIDEO OR PHOTO */

$("go").onclick = async () => {
  const url = getUrl();

  if (!url) {
    msg("Paste a video or photo link first.", true);
    return;
  }

  if (!navigator.onLine) {
    msg(OFFLINE, true);
    return;
  }

  $("result").style.display = "none";
  $("go").disabled = true;

  msg("Looking it up...");

  let wakeIndex = 0;

  const wake = setInterval(() => {
    msg(WAKE[wakeIndex % WAKE.length]);
    wakeIndex++;
  }, 6000);

  try {
    const response = await fetch("/api/info?url=" + encodeURIComponent(url));

    clearInterval(wake);

    const data = await response.json();

    if (!response.ok) {
      fail(data.error || "Could not find this media.", url);
      return;
    }

    if (data.kind === "photos") {
      showPhotos(data, url);
    } else {
      showVideo(data, url);
    }

  } catch (error) {
    clearInterval(wake);

    if (navigator.onLine) {
      fail("Could not reach the server. Try again.", url);
    } else {
      msg(OFFLINE, true);
    }

  } finally {
    clearInterval(wake);
    $("go").disabled = false;
  }
};

/* DOWNLOADS */

const download = kind => {
  if (!navigator.onLine) {
    msg(OFFLINE, true);
    return;
  }

  addHistory();

  msg("Preparing your file. This can take a moment...");

  const quality =
    kind === "video" && !$("qwrap").hidden
      ? $("quality").value
      : "best";

  window.location =
    "/api/download?kind=" + kind +
    "&quality=" + encodeURIComponent(quality) +
    "&url=" + encodeURIComponent(getUrl());

  setTimeout(() => msg(""), 6000);
};

$("dlv").onclick = () => download("video");
$("dla").onclick = () => download("audio");
$("cap").onclick = copyCaption;

$("hclear").onclick = () => {
  saveH([]);
  renderH();
};

/* INPUT */

$("url").addEventListener("keydown", event => {
  if (event.key === "Enter") $("go").click();
});

window.addEventListener("offline", () => msg(OFFLINE, true));
window.addEventListener("online", () => msg(""));

$("paste").onclick = async () => {
  try {
    const text = await navigator.clipboard.readText();

    if (!/https?:\/\//.test(text)) {
      msg("No link found in your clipboard. Copy a video or photo link first.", true);
      return;
    }

    $("url").value = text;
    $("go").click();

  } catch (error) {
    msg("Couldn't read the clipboard. Long-press the box and tap Paste.", true);
    $("url").focus();
  }
};

/* SHARING */

async function copyAppLink() {
  try {
    await navigator.clipboard.writeText(location.origin);
    msg("Link copied. Paste it in WhatsApp or anywhere.");
  } catch (error) {
    msg("Copy this link: " + location.origin);
  }
}

$("share").onclick = async () => {
  const data = {
    title: "Wolves Grab",
    text: "Free video and photo downloader for TikTok and Instagram. Try it:",
    url: location.origin
  };

  if (navigator.share) {
    try {
      await navigator.share(data);
    } catch (error) {
      if (!error || error.name !== "AbortError") copyAppLink();
    }
  } else {
    copyAppLink();
  }
};

/* SHARED LINKS */

function handleShare() {
  const params = new URLSearchParams(location.search);

  const raw = [
    params.get("url"),
    params.get("text"),
    params.get("title")
  ].filter(Boolean).join(" ");

  const match = raw.match(/https?:\/\/\S+/);

  if (!match) return;

  $("url").value = match[0];
  history.replaceState(null, "", location.pathname);

  if (navigator.onLine) {
    openView("downloader");
    $("go").click();
  }
}

/* INSTALLATION */

let installEvt = null;

const installBtn = $("install");

const isInstalled = () =>
  matchMedia("(display-mode: standalone)").matches ||
  navigator.standalone;

if (!isInstalled()) installBtn.hidden = false;

window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  installEvt = event;
});

installBtn.onclick = async () => {
  if (installEvt) {
    installEvt.prompt();
    await installEvt.userChoice;
    installEvt = null;
  } else {
    msg("To install: tap the ⋮ menu in Chrome, then tap Add to Home screen.");
  }
};

window.addEventListener("appinstalled", () => {
  installBtn.hidden = true;
  msg("Installed! Open Wolves Grab from your home screen.");
});

/* THEME */

const root = document.documentElement;

const savedTheme = () => {
  try {
    return localStorage.getItem("wg-theme");
  } catch (error) {
    return null;
  }
};

function applyTheme(theme) {
  root.setAttribute("data-theme", theme);

  $("themeLabel").textContent =
    theme === "dark" ? "Light" : "Dark";

  const meta = document.querySelector('meta[name="theme-color"]');

  if (meta) {
    meta.setAttribute(
      "content",
      theme === "dark" ? "#0e1b19" : "#143530"
    );
  }
}

applyTheme(
  savedTheme() ||
  (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
);

$("theme").onclick = () => {
  const next =
    root.getAttribute("data-theme") === "dark"
      ? "light"
      : "dark";

  try {
    localStorage.setItem("wg-theme", next);
  } catch (error) {}

  applyTheme(next);
};

/* STARTUP */

renderH();
handleShare();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}
