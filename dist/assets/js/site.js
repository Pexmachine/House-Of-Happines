const filmButton = document.querySelector(".film-start");
const film = document.querySelector(".film-player");
const bexVideo = document.querySelector(".project-collage-bex video");
const filmFrame = document.querySelector(".film-frame");
const filmStatus = document.querySelector(".film-status");
const captionButton = document.querySelector(".film-cc");
const qualityMenu = document.querySelector(".film-quality");
const qualityToggle = qualityMenu.querySelector("summary");
const playlists = {
  auto: "assets/video/master.m3u8",
  960: "assets/video/film.m3u8",
  480: "assets/video/480p/film.m3u8",
};
let quality = "auto";
let hls;
const reducedFilmMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let playerModule;
let filmStarted = false;
let filmSourceReady = false;
let automaticFilm = false;
let autoplayAttempted = false;
let resumeFilmInView = false;
let filmVisibleRatio = 0;

function loadHlsPlayer() {
  if (window.Hls) return Promise.resolve(window.Hls);
  if (playerModule) return playerModule;

  playerModule = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "assets/js/hls.min.js";
    script.onload = () => resolve(window.Hls);
    script.onerror = () => {
      script.remove();
      playerModule = undefined;
      reject(new Error("The film player could not load."));
    };
    document.head.append(script);
  });

  return playerModule;
}

function showFilmRetry(message) {
  const restoreFocus = document.activeElement === film;
  hls?.destroy();
  hls = undefined;
  filmStarted = false;
  filmSourceReady = false;
  resumeFilmInView = false;
  filmStatus.textContent = message;
  film.hidden = true;
  filmButton.hidden = false;
  if (restoreFocus) filmButton.focus({ preventScroll: true });
}

function selectHlsLevel() {
  // Level order can vary with bandwidth and codec support.
  hls.currentLevel = hls.levels.findIndex(level => level.height === Number(quality));
}

function changeQuality(next) {
  if (quality === next) return;
  quality = next;
  if (!filmSourceReady) return;
  if (hls) {
    selectHlsLevel();
    return;
  }

  // Native HLS exposes no level selector. Seek the new playlist to the same frame.
  const position = film.currentTime;
  const wasPlaying = !film.paused;
  const rate = film.playbackRate;
  film.src = playlists[quality];
  film.currentTime = position;
  film.playbackRate = rate;
  if (wasPlaying) film.play().catch(handlePlayError);
}

function handlePlayError(error) {
  if (error.name !== "AbortError" && !film.hidden) {
    filmStatus.textContent = "Press play to start the film.";
  }
}

qualityMenu.addEventListener("click", event => {
  const option = event.target.closest("[data-quality]");
  if (!option) return;
  changeQuality(option.dataset.quality);
  qualityToggle.querySelector(".quality-value").textContent = option.textContent;
  qualityMenu.querySelectorAll("[data-quality]").forEach(button => {
    button.setAttribute("aria-pressed", String(button === option));
  });
  qualityMenu.open = false;
  qualityToggle.focus({ preventScroll: true });
});

document.addEventListener("pointerdown", event => {
  if (!qualityMenu.contains(event.target)) qualityMenu.open = false;
});
qualityMenu.addEventListener("focusout", event => {
  if (event.relatedTarget && !qualityMenu.contains(event.relatedTarget)) qualityMenu.open = false;
});
qualityMenu.addEventListener("keydown", event => {
  if (event.key === "Escape" && qualityMenu.open) {
    qualityMenu.open = false;
    qualityToggle.focus({ preventScroll: true });
  }
});

const captions = film.querySelector("track").track;
captions.mode = "disabled";
captionButton.addEventListener("click", () => {
  captions.mode = captions.mode === "showing" ? "disabled" : "showing";
});
film.textTracks.addEventListener("change", () => {
  captionButton.setAttribute("aria-pressed", String(captions.mode === "showing"));
});

function enableFilmControls() {
  const controls = filmFrame.querySelector(".film-controls");
  const transport = controls.querySelector(".film-transport");
  const play = controls.querySelector(".film-play");
  const seek = controls.querySelector(".film-seek");
  const time = controls.querySelector(".film-time");
  const sound = controls.querySelector(".film-sound");
  const volume = controls.querySelector(".film-volume");
  const speed = controls.querySelector(".film-speed");
  const fullscreen = controls.querySelector(".film-fullscreen");
  const pip = controls.querySelector(".film-pip");
  let idleTimer;

  // Leave native captions at the bottom until the playback bar needs that space.
  function positionCaptions() {
    if (!captions.activeCues?.length || !film.clientHeight) return;
    const idle = controls.hasAttribute("data-idle");
    const line = Math.max(0, 94 - 100 * transport.offsetHeight / film.clientHeight);
    for (const cue of captions.activeCues) {
      cue.snapToLines = idle;
      cue.line = idle ? "auto" : line;
    }
  }
  captions.addEventListener("cuechange", positionCaptions);
  if ("ResizeObserver" in window) new ResizeObserver(positionCaptions).observe(film);

  // Native controls have their own private timer. Keep both rows on ours.
  function hideControls() {
    if (film.hidden || film.paused || film.ended || qualityMenu.open ||
        controls.querySelector(":focus-visible, :active")) return;
    controls.toggleAttribute("data-idle", true);
    positionCaptions();
  }

  function showControls() {
    if (controls.hasAttribute("data-idle")) {
      controls.removeAttribute("data-idle");
      positionCaptions();
    }
    clearTimeout(idleTimer);
    if (!film.paused && !film.hidden) idleTimer = setTimeout(hideControls, 2500);
  }

  filmFrame.addEventListener("pointermove", event => {
    if (event.pointerType !== "touch") showControls();
  });
  filmFrame.addEventListener("pointerleave", event => {
    if (event.pointerType === "mouse") hideControls();
  });
  controls.addEventListener("pointerup", showControls);
  controls.addEventListener("focusin", showControls);
  controls.addEventListener("focusout", showControls);
  qualityMenu.addEventListener("toggle", showControls);

  function togglePlayback() {
    if (film.paused) film.play().catch(handlePlayError);
    else film.pause();
  }

  play.addEventListener("click", togglePlayback);
  // Some mobile browsers send click as a MouseEvent without a pointer type.
  let touch = false;
  film.addEventListener("pointerdown", event => { touch = event.pointerType === "touch"; });
  film.addEventListener("click", () => {
    if (touch && !film.paused) {
      if (controls.hasAttribute("data-idle")) showControls();
      else hideControls();
    } else {
      togglePlayback();
    }
  });

  function updatePlayback() {
    play.toggleAttribute("data-playing", !film.paused);
    play.setAttribute("aria-label", film.paused ? "Play" : "Pause");
    showControls();
  }
  for (const event of ["play", "playing", "pause", "ended", "seeked"]) {
    film.addEventListener(event, updatePlayback);
  }

  function formatTime(seconds) {
    return Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0");
  }

  function updateTime() {
    const duration = Number.isFinite(film.duration) ? film.duration : 0;
    seek.disabled = !duration;
    seek.max = duration;
    seek.value = film.currentTime;
    const elapsed = formatTime(film.currentTime);
    time.textContent = duration ? elapsed + " / " + formatTime(duration) : elapsed;
    seek.setAttribute("aria-valuetext", time.textContent);
  }
  film.addEventListener("durationchange", updateTime);
  film.addEventListener("timeupdate", updateTime);
  seek.addEventListener("input", () => { film.currentTime = seek.valueAsNumber; });
  speed.addEventListener("change", () => { film.playbackRate = Number(speed.value); });
  film.addEventListener("ratechange", () => { speed.value = film.playbackRate; });

  function updateSound() {
    const muted = film.muted || film.volume === 0;
    sound.toggleAttribute("data-muted", muted);
    sound.setAttribute("aria-label", muted ? "Unmute" : "Mute");
    volume.value = muted ? 0 : film.volume;
  }
  sound.addEventListener("click", () => {
    film.muted = !film.muted && film.volume > 0;
    if (!film.volume) film.volume = 1;
  });
  volume.addEventListener("input", () => {
    film.volume = volume.valueAsNumber;
    film.muted = !film.volume;
  });
  film.addEventListener("volumechange", updateSound);

  fullscreen.hidden = !document.fullscreenEnabled && !film.webkitEnterFullscreen;
  fullscreen.addEventListener("click", async () => {
    try {
      if (document.fullscreenElement === filmFrame) await document.exitFullscreen();
      else if (document.fullscreenEnabled) await filmFrame.requestFullscreen();
      else film.webkitEnterFullscreen();
    } catch {
      showControls();
    }
  });
  document.addEventListener("fullscreenchange", () => {
    fullscreen.setAttribute("aria-label", document.fullscreenElement === filmFrame
      ? "Exit fullscreen" : "Enter fullscreen");
    showControls();
  });
  pip.hidden = !document.pictureInPictureEnabled;
  pip.addEventListener("click", async () => {
    try {
      if (document.pictureInPictureElement === film) await document.exitPictureInPicture();
      else await film.requestPictureInPicture();
    } catch {
      showControls();
    }
  });

  film.addEventListener("focus", showControls);
  film.addEventListener("keydown", event => {
    if (event.metaKey || event.altKey || event.ctrlKey) return;
    switch (event.key.toLowerCase()) {
      case " ": case "enter": togglePlayback(); break;
      case "m": sound.click(); break;
      case "f": if (!fullscreen.hidden) fullscreen.click(); break;
      case "arrowleft": film.currentTime = Math.max(0, film.currentTime - 5); break;
      case "arrowright": film.currentTime += 5; break;
      default: return;
    }
    event.preventDefault();
    showControls();
  });

  updateSound();
  film.tabIndex = 0;
  film.controls = false;
}

enableFilmControls();

function playFilmWhenReady() {
  if (!filmSourceReady) return;
  if (automaticFilm && (!resumeFilmInView || filmVisibleRatio < .5 || reducedFilmMotion.matches)) return;

  resumeFilmInView = false;
  film.play().catch(handlePlayError);
}

async function startFilm(automatic = false) {
  if (filmStarted) return;

  filmStarted = true;
  autoplayAttempted = true;
  automaticFilm = automatic;
  resumeFilmInView = automatic;
  const shouldMoveFocus = document.activeElement === filmButton;
  film.muted = automatic;
  filmButton.hidden = true;
  film.hidden = false;
  if (shouldMoveFocus) film.focus({ preventScroll: true });
  filmStatus.textContent = "Getting the film ready…";

  try {
    if (film.canPlayType("application/vnd.apple.mpegurl")) {
      film.addEventListener("error", () => {
        showFilmRetry("The film could not load. Check your connection and try again.");
      }, { once: true });
      film.preload = "metadata";
      film.src = playlists[quality];
      filmSourceReady = true;
      playFilmWhenReady();
      return;
    }

    const Hls = await loadHlsPlayer();

    if (Hls && Hls.isSupported()) {
      hls = new Hls({ enableWorker: true });

      hls.on(Hls.Events.MEDIA_ATTACHED, () => {
        hls.loadSource(playlists.auto);
      });
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (quality !== "auto") selectHlsLevel();
        filmStatus.textContent = "";
        filmSourceReady = true;
        playFilmWhenReady();
      });
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) {
          showFilmRetry("The film could not load. Check your connection and try again.");
        }
      });
      hls.attachMedia(film);
      return;
    }

    showFilmRetry("Your browser cannot play this film format.");
  } catch {
    showFilmRetry("The film could not load. Try again when you’re back online.");
  }
}

filmButton.addEventListener("click", () => startFilm());
film.addEventListener("playing", () => { filmStatus.textContent = ""; });
film.addEventListener("play", () => bexVideo.pause());
document.querySelector(".film-youtube").addEventListener("click", () => film.pause());
bexVideo.addEventListener("play", () => {
  resumeFilmInView = false;
  film.pause();
});

function pauseAutomaticFilm() {
  if (!automaticFilm || film.paused) return;

  // Only resume a film that was playing when the page paused it.
  resumeFilmInView = true;
  film.pause();
}

function enableFilmAutoplay() {
  if (!("IntersectionObserver" in window)) return;

  const initialSection = document.getElementById(window.location.hash.slice(1));
  // A direct section link can scroll past the hero during the initial page load.
  let waitingForSection = initialSection && !initialSection.contains(filmFrame);

  const observer = new IntersectionObserver(([entry]) => {
    filmVisibleRatio = entry.intersectionRatio;
    if (waitingForSection) {
      if (filmVisibleRatio < .5) waitingForSection = false;
      return;
    }
    if (reducedFilmMotion.matches) return;

    if (filmVisibleRatio >= .5) {
      if (!autoplayAttempted) startFilm(true);
      else if (automaticFilm && resumeFilmInView) playFilmWhenReady();
    } else if (!entry.isIntersecting) {
      const separatePlayer = document.fullscreenElement === filmFrame
        || document.fullscreenElement === film
        || document.pictureInPictureElement === film
        || film.webkitDisplayingFullscreen
        || film.webkitPresentationMode === "picture-in-picture";
      if (!separatePlayer) pauseAutomaticFilm();
    }
  }, { threshold: [0, .5] });
  observer.observe(filmFrame);

  reducedFilmMotion.addEventListener?.("change", (event) => {
    if (event.matches) pauseAutomaticFilm();
  });
}

enableFilmAutoplay();

// On small screens the fixed shortcut yields to the booking link in the footer.
if ("IntersectionObserver" in window) {
  const shortcut = document.querySelector(".booking-shortcut");
  const bookingObserver = new IntersectionObserver(([entry]) => {
    shortcut.toggleAttribute("data-contact-visible", entry.intersectionRatio >= .5);
  }, { rootMargin: "-80px 0px 0px", threshold: .5 });
  bookingObserver.observe(document.querySelector(".button-contact"));
}

function enableSectionMenu() {
  const menu = document.querySelector("#site-menu");
  const toggle = document.querySelector(".menu-button");
  const nativePopover = typeof menu.hidePopover === "function";

  function setFallbackMenu(open) {
    menu.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
  }

  if (nativePopover) {
    toggle.setAttribute("aria-expanded", "false");
    menu.addEventListener("toggle", (event) => {
      toggle.setAttribute("aria-expanded", String(event.newState === "open"));
    });
  } else {
    toggle.closest(".site-header").dataset.menuFallback = "";
    setFallbackMenu(false);
    toggle.addEventListener("click", () => setFallbackMenu(menu.hidden));

    document.addEventListener("click", (event) => {
      if (!menu.contains(event.target) && !toggle.contains(event.target)) {
        setFallbackMenu(false);
      }
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !menu.hidden) {
        setFallbackMenu(false);
        toggle.focus();
      }
    });
  }

  menu.addEventListener("click", (event) => {
    const link = event.target.closest("a[href^='#']");
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    if (nativePopover) menu.hidePopover();
    else setFallbackMenu(false);

    const section = document.getElementById(link.hash.slice(1));
    const heading = section?.querySelector("h2");
    requestAnimationFrame(() => heading?.focus({ preventScroll: true }));
  });
}

function enableServicesOpeningFallback() {
  const timeline = "(animation-timeline: view()) and (animation-range: entry)";
  if (CSS.supports(timeline) || !("IntersectionObserver" in window)) return;
  if (!window.matchMedia("(prefers-reduced-motion: no-preference)").matches) return;

  const intro = document.querySelector(".services-intro");
  const mark = intro.querySelector(".services-mark");
  const observer = new IntersectionObserver(([entry]) => {
    if (entry.intersectionRatio < .2) return;

    intro.dataset.openingFallback = "opened";
    observer.disconnect();
  }, { threshold: .2 });

  intro.dataset.openingFallback = "ready";
  observer.observe(mark);
}

enableSectionMenu();
enableServicesOpeningFallback();

function enableScrollReveals() {
  if (!("IntersectionObserver" in window)) return;

  const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");
  const observer = new IntersectionObserver((entries) => {
    let order = 0;
    entries.forEach(({ target, isIntersecting }) => {
      if (!isIntersecting) return;
      // Keep observing the portfolio so its reveals replay on return visits.
      if (!target.closest(".work")) observer.unobserve(target);
      if (!motion.matches || target.matches(":focus-within")) return;

      target.style.setProperty("--reveal-delay", `${Math.min(order++ * 80, 160)}ms`);
      target.classList.add("is-revealing");
    });
  });

  document.querySelectorAll(".reveal").forEach((element) => {
    if (element.closest(".work") || element.getBoundingClientRect().top >= window.innerHeight) {
      observer.observe(element);
    }
  });

  function clearReveal(event) {
    if (event.animationName === "come-into-view" || event.animationName === "work-arrival") {
      event.target.classList.remove("is-revealing");
    }
  }

  document.addEventListener("animationend", clearReveal);
  document.addEventListener("animationcancel", clearReveal);
  document.addEventListener("focusin", (event) => {
    const item = event.target.closest(".reveal");
    if (!item) return;

    if (!item.closest(".work")) observer.unobserve(item);
    item.classList.remove("is-revealing");
  });
}

enableScrollReveals();
