"use strict";

const config = window.ORIIA_CONFIG;
const previewMedia = matchMedia("(any-hover: hover) and (prefers-reduced-motion: no-preference) and (min-width: 721px)");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const videoIdPattern = /^[A-Za-z0-9_-]{11}$/;
const previewStartSeconds = 10;

function make(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content) node.textContent = content;
  return node;
}

function parseUrl(value) {
  try {
    return new URL(String(value ?? "").trim());
  } catch {
    return null;
  }
}

function externalLink(url, className) {
  const link = make("a", className);
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

function readYouTubeVideo(value) {
  const url = parseUrl(value);
  if (!url || !["https:", "http:"].includes(url.protocol)) return null;
  const path = url.pathname.split("/").filter(Boolean);
  let id = "";
  let portrait = false;
  if (url.hostname === "youtu.be" && path.length === 1) {
    id = path[0];
  } else if (["youtube.com", "www.youtube.com", "m.youtube.com", "www.youtube-nocookie.com"].includes(url.hostname)) {
    if (url.pathname === "/watch") id = url.searchParams.get("v") ?? "";
    if (path.length === 2 && ["shorts", "embed"].includes(path[0])) {
      id = path[1];
      portrait = path[0] === "shorts";
    }
  }
  if (!videoIdPattern.test(id)) return null;
  const pathToVideo = portrait ? "/shorts/" : "/watch?v=";
  return { id, portrait, url: "https://www.youtube.com" + pathToVideo + id };
}

function youtubeSettingsUrl(value, fallback) {
  const url = parseUrl(value);
  const allowedHost = url && ["youtube.com", "www.youtube.com", "m.youtube.com"].includes(url.hostname);
  return allowedHost && url.protocol === "https:" ? url.href : fallback;
}

function applySettings(settings = {}) {
  const channels = {
    main: youtubeSettingsUrl(settings["메인 채널"], config.mainChannel),
    study: youtubeSettingsUrl(settings["스터디 채널"], config.studyChannel),
  };
  const emailPattern = /^[^\s@:?&#]+@[^\s@:?&#]+\.[^\s@:?&#]+$/;
  const emailSetting = Object.hasOwn(settings, "메일") ? settings["메일"] : config.email;
  const address = String(emailSetting ?? "").trim();
  const email = emailPattern.test(address) ? address : "";

  document.querySelectorAll("[data-channel]").forEach(link => {
    link.href = channels[link.dataset.channel];
  });
  document.querySelectorAll("[data-email]").forEach(button => {
    button.dataset.email = email;
    button.disabled = !email;
  });
}

function setupEmailCopy() {
  const toast = document.getElementById("email-toast");
  const dialog = document.getElementById("email-dialog");
  const address = document.getElementById("email-address");
  let toastTimer;

  document.querySelectorAll("[data-email]").forEach(button => {
    button.addEventListener("click", async () => {
      const email = button.dataset.email;
      if (!email) return;

      clearTimeout(toastTimer);
      toast.textContent = "";
      try {
        await navigator.clipboard.writeText(email);
        toast.textContent = "이메일 주소가 복사되었습니다.";
        toastTimer = setTimeout(() => { toast.textContent = ""; }, 3000);
      } catch {
        address.value = email;
        if (!dialog.open) dialog.showModal();
        address.focus();
        address.select();
      }
    });
  });
}

function thumbnail(id, title) {
  const img = make("img");
  const base = "https://i.ytimg.com/vi/" + id + "/";
  img.alt = title;
  img.loading = "lazy";
  img.decoding = "async";
  img.setAttribute("data-loading", "");
  function finishLoading() {
    img.removeAttribute("data-loading");
    img.removeEventListener("load", finishLoading);
    img.removeEventListener("error", finishLoading);
  }
  function useFallback() {
    img.removeEventListener("error", useFallback);
    img.removeEventListener("load", checkSize);
    img.addEventListener("load", finishLoading, { once: true });
    img.addEventListener("error", finishLoading, { once: true });
    img.src = base + "hqdefault.jpg";
  }
  function checkSize() {
    if (img.naturalWidth <= 120) {
      useFallback();
    } else {
      finishLoading();
    }
  }
  img.addEventListener("error", useFallback);
  img.addEventListener("load", checkSize, { once: true });
  img.src = base + "maxresdefault.jpg";
  return img;
}

function rowsFor(payload, tab) {
  const rows = Array.isArray(payload[tab]) ? payload[tab] : [];
  const items = rows.filter(row => row && typeof row === "object" && String(row["제목"] ?? "").trim())
    .map((row, index) => ({
      row,
      title: String(row["제목"]).trim(),
      order: row["순서"] && Number.isFinite(Number(row["순서"])) ? Number(row["순서"]) : index + 1,
      upcoming: tab === "YUL" && /^coming soon$/i.test(String(row["상태"] ?? "").trim()),
      video: readYouTubeVideo(row["유튜브 링크"]),
    }))
    .filter(item => item.video || item.upcoming);
  return tab === "Study" ? items.reverse() : items.sort((a, b) => a.order - b.order);
}

function setStatus(section, message = "") {
  const status = document.getElementById(section + "-status");
  status.removeAttribute("data-loading");
  status.textContent = message;
  status.hidden = !message;
}

function renderTracks(items) {
  const list = document.getElementById("tracks");
  const playable = [];
  const rows = items.map(item => {
    const row = make("li", item.upcoming ? "track is-upcoming" : "track");
    const number = make("div", "track-number");
    number.append(make("span", "label", "Track"), make("span", "", String(item.order).padStart(2, "0")));
    const art = make("div", "track-thumb");
    const body = make("div", "track-body");
    body.append(make("h3", "", item.title));
    const quote = String(item.row["대사"] ?? "").trim();
    const description = String(item.row["설명"] ?? "").trim();
    if (quote || description) {
      const note = make("div", "track-note");
      if (quote) note.append(make("p", "", "“" + quote + "”"));
      if (description) note.append(make("p", "", description));
      body.append(note);
    }
    row.append(number, art, body);
    if (item.upcoming) {
      art.append(make("span", "", "Soon"));
      row.append(make("span", "pill track-soon", "Coming soon"));
    } else {
      art.append(thumbnail(item.video.id, item.title));
      const link = externalLink(item.video.url, "pill track-link");
      link.textContent = "Watch MV →";
      link.setAttribute("aria-label", item.title + " 뮤직비디오를 YouTube에서 보기");
      row.append(link);
      playable.push({ row, title: item.title, id: item.video.id, order: item.order });
    }
    return row;
  });
  list.replaceChildren(...rows);
  setStatus("featured", rows.length ? "" : "표시할 영상이 없습니다.");
  if (playable.length) setupPreview(playable);
}

function setupPreview(tracks) {
  const featured = document.getElementById("featured");
  const status = document.getElementById("preview-status");
  const statusTitle = document.getElementById("preview-title");
  const retry = document.getElementById("preview-retry");
  const loader = document.getElementById("preview-loader");
  const sound = document.getElementById("preview-sound");
  const soundLabel = document.getElementById("preview-sound-label");
  const layer = featured.querySelector(".featured-video");
  const cover = featured.querySelector(".featured-cover");
  const coverImage = cover?.querySelector("img");
  // 지금 커버에 깔린 곡의 영상 ID. 같은 곡이면 확대 애니메이션을 처음부터 다시 하지 않습니다.
  let coverId = "";
  // 영상이 빨리 준비돼도 썸네일 확대를 최소 이 시간만큼 보여 준 뒤 영상을 드러냅니다.
  const minCoverMs = 1000;
  let loadStartedAt = 0;
  let revealTimer;
  const embed = document.getElementById("preview-embed");
  const closeMiniPlayer = document.getElementById("mini-player-close");
  const canEmbed = /^https?:$/.test(location.protocol);
  // 섹션에 들어올 때 기본으로 재생할 곡(月下 · Wolha)
  const defaultTrack = tracks.find(track => /wolha|월하|月下/iu.test(track.title))
    ?? tracks.find(track => track.order === 1)
    ?? tracks[0];
  let selected = defaultTrack;
  let visible = false;
  let player;
  let ready = false;
  let apiScript;
  let loadedId = "";
  let soundEnabled = false;
  // 선택한 곡이 실제로 재생 중인지 여부. 광고·로딩 중에는 false라서 소리를 내지 않습니다.
  let videoPlaying = false;
  let previewState = "idle";
  let previewMessage = "";
  let pendingSelection;
  let previewTimeout;

  function canPreparePreview() {
    return canEmbed && previewMedia.matches && !document.hidden;
  }

  // YUL 섹션이 화면에 보일 때만 재생합니다.
  // 섹션 밖에서 계속 듣는 미니 플레이어는 쓰지 않고, 전체 감상은 YouTube 채널로 유도합니다.
  function shouldPlay() {
    return canPreparePreview() && visible;
  }

  // Sound on은 방문자의 선택만 기억하고, 실제 소리는 곡이 재생 중일 때만 켭니다.
  // 곡보다 먼저 나오는 광고 소리가 들리지 않게 하기 위함입니다.
  function applySound() {
    if (!player) return;
    if (soundEnabled && videoPlaying) {
      player.unMute();
    } else {
      player.mute();
    }
  }

  // 영상을 불러오는 동안 선택한 곡의 썸네일을 배경에 깔고 천천히 확대합니다.
  // 영상이 재생되면 그 위로 영상이 서서히 나타나고, 미리보기가 멈추면 기본 배경으로 돌아갑니다.
  function updateCover(state) {
    if (!cover || !coverImage) return;
    const active = state === "loading" || state === "timeout" || state === "playing";
    cover.classList.toggle("is-visible", active);
    if (!active) {
      coverId = "";
      cover.classList.remove("is-zooming");
      return;
    }
    if (coverId === selected.id) return;
    const source = selected.row.querySelector(".track-thumb img");
    if (!source) return;
    coverId = selected.id;
    coverImage.src = source.currentSrc || source.src;
    // hqdefault(480×360)는 위아래 검은 띠가 있어 CSS에서 더 확대해 잘라 냅니다.
    coverImage.classList.toggle("is-letterboxed", source.naturalWidth > 0 && source.naturalWidth <= 480);
    // 곡이 바뀌면 확대 애니메이션을 처음부터 다시 시작합니다.
    cover.classList.remove("is-zooming");
    void cover.offsetWidth;
    cover.classList.add("is-zooming");
  }

  function setPreviewState(state, message) {
    previewState = state;
    previewMessage = message || "";
    layer.classList.toggle("is-playing", state === "playing");
    updateCover(state);
    // 커버가 확대되는 것 자체가 로딩 표시라서, 커버가 있으면 가운데 로딩 링은 숨깁니다.
    loader.hidden = state !== "loading" || coverId !== "";
    retry.hidden = state !== "blocked" && state !== "timeout";
    statusTitle.lang = message ? "ko" : "en";
    const label = state === "playing" ? "Now playing" : "Preview";
    let text = message || label + " — " + selected.title;
    // 기다리는 동안 Sound on을 눌렀다면 소리가 언제 나오는지 알려 줍니다.
    if (soundEnabled && (state === "loading" || state === "timeout")) {
      text += " 영상이 시작되면 소리가 나옵니다.";
    }
    statusTitle.textContent = text;
  }

  function startPlayback() {
    clearTimeout(previewTimeout);
    clearTimeout(revealTimer);
    loadStartedAt = performance.now();
    videoPlaying = false;
    setPreviewState("loading", selected.title + " 영상 불러오는 중");
    previewTimeout = setTimeout(() => {
      // 광고가 먼저 재생되면 영상 시작이 늦어지므로 오류가 아닌 안내로 표시합니다.
      setPreviewState("timeout", "YouTube에서 영상을 불러오고 있습니다. 광고가 먼저 재생되면 시간이 더 소요됩니다.");
    }, 20000);
    if (!ready) return;

    applySound();
    if (loadedId !== selected.id) {
      loadedId = selected.id;
      player.loadVideoById({ videoId: selected.id, startSeconds: previewStartSeconds });
    } else {
      player.playVideo();
    }
  }

  // 뒤에서 미리 재생하던 영상을 화면에 드러냅니다.
  // 기다리는 동안 지나간 앞부분을 보여 주도록, 기다렸다면 시작 위치로 되돌립니다.
  function revealVideo(target, rewind) {
    if (!shouldPlay() || loadedId !== selected.id) return;
    if (rewind) {
      const duration = target.getDuration();
      target.seekTo(duration > 0 && duration <= previewStartSeconds ? 0 : previewStartSeconds, true);
    }
    // 곡이 화면에 나타나는 시점에 Sound on이면 이제 소리를 켭니다.
    videoPlaying = true;
    applySound();
    setPreviewState("playing");
  }

  function syncPlayer() {
    status.hidden = !previewMedia.matches;
    const playingAllowed = shouldPlay();
    const miniPlayerVisible = ready && playingAllowed && soundEnabled && !visible;
    featured.classList.toggle("has-mini-player", miniPlayerVisible);
    layer.classList.toggle("is-mini-player", miniPlayerVisible);
    layer.inert = !miniPlayerVisible;
    closeMiniPlayer.parentElement.hidden = !miniPlayerVisible;
    sound.disabled = !ready || !playingAllowed || !visible;
    if (!playingAllowed) {
      clearTimeout(previewTimeout);
      clearTimeout(revealTimer);
      if (canPreparePreview()) preparePlayer();
      if (canEmbed) {
        setPreviewState("idle");
      } else {
        setPreviewState("error", "파일로 열면 YouTube 배경 미리보기를 사용할 수 없습니다. 웹 주소(HTTP 또는 HTTPS)로 열어주세요.");
      }
      if (ready) {
        player.pauseVideo();
        videoPlaying = false;
        applySound();
      }
      return;
    }
    if (!ready) {
      startPlayback();
      preparePlayer();
      return;
    }

    const waiting = previewState === "loading" || previewState === "timeout";
    const playerState = player.getPlayerState();
    const inProgress = playerState === YT.PlayerState.PLAYING || playerState === YT.PlayerState.BUFFERING;
    if (loadedId === selected.id && !videoPlaying && waiting && inProgress) {
      // 같은 곡을 이미 불러오는 중(광고 포함)이면 다시 시작하지 않고 문구만 갱신합니다.
      setPreviewState(previewState, previewMessage);
    } else if (loadedId !== selected.id || !videoPlaying) {
      startPlayback();
    } else {
      clearTimeout(previewTimeout);
      applySound();
      setPreviewState("playing");
    }
  }

  function preparePlayer() {
    if (player || apiScript) return;
    if (typeof window.YT?.Player === "function") {
      createPlayer();
      return;
    }

    const script = make("script");
    apiScript = script;
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => {
      if (apiScript !== script) return;
      apiScript = undefined;
      script.remove();
      if (!shouldPlay()) return;
      clearTimeout(previewTimeout);
      setPreviewState("timeout", "YouTube 플레이어를 불러오지 못했습니다.");
    };
    window.onYouTubeIframeAPIReady = () => {
      if (apiScript !== script) return;
      apiScript = undefined;
      if (canPreparePreview()) createPlayer();
    };
    document.head.append(script);
  }

  // 영상에 YouTube 자막(CC)이 있으면 배경 미리보기에서는 끕니다.
  // cc_load_policy=0만으로는 꺼지지 않아, 재생이 시작될 때마다 자막 모듈을 내립니다.
  // (영상 화면에 직접 새겨진 글자는 끌 수 없습니다.)
  function hideCaptions(target) {
    try {
      target.setOption("captions", "track", {});
      target.unloadModule("captions");
    } catch {
      // 자막이 없는 영상이거나 API가 지원하지 않으면 그대로 둡니다.
    }
  }

  function createPlayer() {
    loadedId = selected.id;
    const url = new URL("https://www.youtube-nocookie.com/embed/" + loadedId);
    url.search = new URLSearchParams({
      enablejsapi: 1, origin: location.origin, controls: 0, playsinline: 1,
      rel: 0, disablekb: 1, fs: 0, start: previewStartSeconds, cc_load_policy: 0,
    });
    const iframe = make("iframe");
    iframe.id = "preview-player";
    iframe.title = "YUL muted background video";
    iframe.tabIndex = -1;
    iframe.allow = "autoplay; encrypted-media";
    iframe.referrerPolicy = "strict-origin-when-cross-origin";
    iframe.src = url.href;
    embed.replaceChildren(iframe);
    player = new YT.Player(iframe, {
      events: {
        onReady() {
          ready = true;
          syncPlayer();
        },
        onStateChange({ target, data }) {
          if (!shouldPlay()) {
            if (data === YT.PlayerState.PLAYING) target.pauseVideo();
            return;
          }
          const playingId = readYouTubeVideo(target.getVideoUrl())?.id;
          if (loadedId !== selected.id || (playingId && playingId !== loadedId)) return;
          if (data === YT.PlayerState.PLAYING) {
            clearTimeout(previewTimeout);
            hideCaptions(target);
            // 이미 화면에 드러난 뒤의 PLAYING(되감기 직후 등)은 다시 처리하지 않습니다.
            if (videoPlaying) return;
            const wait = minCoverMs - (performance.now() - loadStartedAt);
            clearTimeout(revealTimer);
            if (wait > 0) {
              // 영상은 뒤에서 소리 없이 재생해 두고, 썸네일을 최소 1초 보여 준 뒤 드러냅니다.
              revealTimer = setTimeout(() => revealVideo(target, true), wait);
            } else {
              revealVideo(target, false);
            }
          }
          if (data === YT.PlayerState.ENDED) {
            const duration = target.getDuration();
            target.seekTo(duration > 0 && duration <= previewStartSeconds ? 0 : previewStartSeconds, true);
            target.playVideo();
          }
        },
        onError({ data }) {
          if (!shouldPlay()) return;
          clearTimeout(previewTimeout);
          const errors = {
            100: "이 영상은 YouTube에서 찾을 수 없거나 비공개 상태입니다.",
            101: "이 영상은 YouTube 외부에서 재생할 수 없습니다.",
            150: "이 영상은 YouTube 외부에서 재생할 수 없습니다.",
            153: "YouTube가 이 페이지의 재생 출처를 확인하지 못했습니다.",
          };
          setPreviewState("error", (errors[data] || "YouTube 미리보기를 재생하지 못했습니다.") + " (" + data + ")");
        },
        onAutoplayBlocked() {
          if (!shouldPlay()) return;
          clearTimeout(previewTimeout);
          setPreviewState("blocked", "브라우저에서 자동재생이 차단됐습니다.");
        },
      },
    });
  }

  function select(track) {
    if (selected !== track) {
      selected.row.classList.remove("is-active");
      selected = track;
      selected.row.classList.add("is-active");
    }
    syncPlayer();
  }

  for (const track of tracks) {
    track.row.addEventListener("pointerenter", event => {
      if (!previewMedia.matches || event.pointerType === "touch") return;
      clearTimeout(pendingSelection);
      pendingSelection = setTimeout(() => {
        if (visible) select(track);
      }, 150);
    });
    track.row.addEventListener("pointerleave", () => clearTimeout(pendingSelection));
    track.row.addEventListener("focusin", () => {
      clearTimeout(pendingSelection);
      if (previewMedia.matches) select(track);
    });
  }

  retry.addEventListener("click", () => {
    if (!shouldPlay()) return;
    if (!ready) {
      apiScript?.remove();
      apiScript = undefined;
      player?.destroy();
      player = undefined;
    }
    startPlayback();
    preparePlayer();
  });
  function setSound(enabled) {
    soundEnabled = enabled;
    sound.setAttribute("aria-pressed", String(soundEnabled));
    soundLabel.textContent = soundEnabled ? "Sound on" : "Sound off";
    applySound();
    syncPlayer();
  }
  sound.addEventListener("click", () => {
    if (!sound.disabled) setSound(!soundEnabled);
  });
  closeMiniPlayer.addEventListener("click", () => setSound(false));
  selected.row.classList.add("is-active");
  syncPlayer();
  const observer = new IntersectionObserver(([entry]) => {
    const entering = entry.isIntersecting && !visible;
    visible = entry.isIntersecting;
    // 섹션에 새로 들어오면 月下부터 다시 재생합니다.
    if (entering) {
      clearTimeout(pendingSelection);
      select(defaultTrack);
      return;
    }
    syncPlayer();
  });
  observer.observe(featured);

  window.addEventListener("scroll", () => clearTimeout(pendingSelection), { passive: true });
  previewMedia.addEventListener("change", syncPlayer);
  document.addEventListener("visibilitychange", syncPlayer);
}

function renderWorks(items) {
  const grid = document.getElementById("work-grid");
  const actions = document.querySelector(".works-actions");
  const toggle = actions.querySelector("button");
  const mobile = matchMedia("(max-width: 720px)");
  const featured = items.filter(item => /^y$/i.test(String(item.row["처음 표시"] ?? "").trim()));
  const desktopInitial = new Set(featured.slice(0, 3));
  const featuredItems = new Set(featured);
  const mobileInitial = new Set([...featured, ...items.filter(item => !featuredItems.has(item))].slice(0, 4));
  const cards = items.map(item => {
    const container = make("li");
    const link = externalLink(item.video.url, "work-card");
    const cell = make("div", "work-cell");
    const thumb = make("div", item.video.portrait ? "work-thumb is-portrait" : "work-thumb");
    const play = make("span", "work-play");
    play.setAttribute("aria-hidden", "true");
    const playIcon = make("img", "icon");
    playIcon.src = "./assets/play.svg";
    playIcon.alt = "";
    play.append(playIcon);
    thumb.append(thumbnail(item.video.id, item.title), play);
    cell.append(thumb);
    const category = String(item.row["분류"] ?? "").trim();
    link.append(cell);
    link.setAttribute("aria-label", item.title + " · YouTube");
    if (category) link.append(make("span", "label work-category", category));
    link.append(make("span", "work-title", item.title));
    container.append(link);
    return { container, item };
  });
  grid.replaceChildren(...cards.map(card => card.container));
  setStatus("works", cards.length ? "" : "표시할 영상이 없습니다.");
  let expanded = false;
  function update() {
    const initial = mobile.matches ? mobileInitial : desktopInitial;
    cards.forEach(card => { card.container.hidden = !expanded && !initial.has(card.item); });
    actions.hidden = cards.length === initial.size;
    toggle.setAttribute("aria-expanded", String(expanded));
    toggle.querySelector("span").textContent = expanded ? "Show less" : "View all works";
  }
  update();
  toggle.addEventListener("click", () => {
    expanded = !expanded;
    update();
  });
  mobile.addEventListener("change", update);
}

function renderStudy(items) {
  const track = document.getElementById("study-track");
  const controls = document.querySelector(".slider-controls");
  const prev = controls.querySelector(".prev");
  const next = controls.querySelector(".next");
  const cards = items.map(item => {
    const container = make("li");
    const link = externalLink("https://www.youtube.com/shorts/" + item.video.id, "study-card");
    link.setAttribute("aria-label", item.title + " · YouTube Shorts");
    const thumb = make("div", "study-thumb");
    thumb.append(thumbnail(item.video.id, item.title));
    link.append(thumb, make("span", "study-title", item.title));
    container.append(link);
    return container;
  });
  track.replaceChildren(...cards);
  setStatus("study", cards.length ? "" : "표시할 영상이 없습니다.");
  if (!cards.length) return;
  function updateButtons() {
    const end = track.scrollWidth - track.clientWidth;
    controls.hidden = end <= 1;
    prev.disabled = track.scrollLeft <= 1;
    next.disabled = track.scrollLeft >= end - 1;
  }
  function move(direction) {
    const step = cards.length > 1 ? cards[1].offsetLeft - cards[0].offsetLeft : 0;
    track.scrollBy({ left: step * direction * 2, behavior: reducedMotion.matches ? "auto" : "smooth" });
  }
  prev.addEventListener("click", () => move(-1));
  next.addEventListener("click", () => move(1));
  track.addEventListener("scroll", updateButtons, { passive: true });
  new ResizeObserver(updateButtons).observe(track);
  updateButtons();
}

function setupCoverHeadlineWave() {
  const heading = document.getElementById("cover-title");
  if (!heading || reducedMotion.matches) return;

  const lines = Array.from(heading.children);
  heading.setAttribute("aria-label", lines.map(line => line.textContent).join(" "));
  let delay = 450;

  for (const line of lines) {
    const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    while (walker.nextNode()) textNodes.push(walker.currentNode);

    for (const textNode of textNodes) {
      const fragment = document.createDocumentFragment();
      for (const token of textNode.data.match(/\S+|\s+/gu) ?? []) {
        if (!token.trim()) {
          fragment.append(token);
          continue;
        }

        const word = make("span", "cover-wave-word");
        for (const character of token) {
          const letter = make("span", "cover-wave-letter", character);
          letter.style.setProperty("--wave-delay", delay + "ms");
          delay += 22;
          word.append(letter);
        }
        fragment.append(word);
      }
      textNode.replaceWith(fragment);
    }

    line.setAttribute("aria-hidden", "true");
  }
}

function setupScrollReveals() {
  if (typeof IntersectionObserver !== "function" || reducedMotion.matches) return () => {};

  const targets = [
    ".cover-title", ".intro", ".cover-foot-row", ".featured-heading", ".track",
    ".section-heading", ".work-card", ".works-actions", ".slider-controls", ".study-card",
    ".footer-brand", ".footer-links", ".copyright",
  ].join(", ");
  const observer = new IntersectionObserver((entries) => {
    let index = 0;
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;

      const element = entry.target;
      element.style.setProperty("--reveal-delay", Math.min(index, 4) * 45 + "ms");
      element.classList.add("is-revealed");
      observer.unobserve(element);
      index++;
    }
  }, { threshold: 0.08, rootMargin: "0px 0px -20px 0px" });

  return () => {
    for (const element of document.querySelectorAll(targets)) {
      if (element.classList.contains("scroll-reveal")) continue;
      element.classList.add("scroll-reveal");
      observer.observe(element);
    }
  };
}

async function loadPortfolio() {
  const sections = [
    ["featured", "YUL", "tracks", renderTracks],
    ["works", "Other Works", "work-grid", renderWorks],
    ["study", "Study", "study-track", renderStudy],
  ];
  try {
    if (!config.appsScriptUrl) throw new Error("Apps Script URL has not been configured.");
    const response = await fetch(config.appsScriptUrl, { cache: "no-store", signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error("Unable to fetch the video catalog.");
    const payload = await response.json();
    if (!payload || typeof payload !== "object" || !sections.some(([, tab]) => Array.isArray(payload[tab]))) {
      throw new Error("The video catalog has an invalid format.");
    }
    if (payload["설정"] && typeof payload["설정"] === "object") applySettings(payload["설정"]);
    for (const [id, tab, , render] of sections) {
      if (Array.isArray(payload[tab])) {
        render(rowsFor(payload, tab));
      } else {
        setStatus(id, "영상을 불러오지 못했습니다.");
      }
    }
  } catch {
    sections.forEach(([id]) => setStatus(id, "영상을 불러오지 못했습니다."));
  } finally {
    sections.forEach(([, , id]) => document.getElementById(id).removeAttribute("aria-busy"));
    observeScrollReveals();
  }
}

applySettings();
setupEmailCopy();
setupCoverHeadlineWave();
const header = document.querySelector(".site-header");
const updateHeader = () => header.classList.toggle("is-scrolled", window.scrollY > 12);
window.addEventListener("scroll", updateHeader, { passive: true });
updateHeader();
document.getElementById("year").textContent = String(new Date().getFullYear());
const observeScrollReveals = setupScrollReveals();
observeScrollReveals();
loadPortfolio();
