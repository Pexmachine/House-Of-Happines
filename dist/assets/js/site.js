const filmButton = document.querySelector(".film-start");
const film = document.querySelector(".film-player");
const filmFrame = document.querySelector(".film-frame");
const filmStatus = document.querySelector(".film-status");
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
  filmStarted = false;
  filmSourceReady = false;
  resumeFilmInView = false;
  filmStatus.textContent = message;
  film.hidden = true;
  filmButton.hidden = false;
  if (restoreFocus) filmButton.focus({ preventScroll: true });
}

function playFilmWhenReady() {
  if (!filmSourceReady) return;
  if (automaticFilm && (!resumeFilmInView || filmVisibleRatio < .5 || reducedFilmMotion.matches)) return;

  resumeFilmInView = false;
  film.play().catch((error) => {
    if (error.name !== "AbortError" && !film.hidden) {
      filmStatus.textContent = "Press play to start the film.";
    }
  });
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
      film.src = "assets/video/film.m3u8";
      filmSourceReady = true;
      playFilmWhenReady();
      return;
    }

    const Hls = await loadHlsPlayer();

    if (Hls && Hls.isSupported()) {
      const hls = new Hls({ enableWorker: true });

      hls.on(Hls.Events.MEDIA_ATTACHED, () => {
        hls.loadSource("assets/video/film.m3u8");
      });
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        filmStatus.textContent = "";
        filmSourceReady = true;
        playFilmWhenReady();
      });
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) {
          showFilmRetry("The film could not load. Check your connection and try again.");
          hls.destroy();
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
      const separatePlayer = document.fullscreenElement === film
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
    if (entry.intersectionRatio < .55) return;

    intro.dataset.openingFallback = "opened";
    observer.disconnect();
  }, { threshold: .55 });

  intro.dataset.openingFallback = "ready";
  observer.observe(mark);
}

enableSectionMenu();
enableServicesOpeningFallback();

function enableScrollReveals() {
  if (!("IntersectionObserver" in window)) return;

  const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");
  const observer = new IntersectionObserver((entries) => {
    const arriving = entries.filter((entry) => entry.isIntersecting);

    arriving.forEach(({ target }, index) => {
      observer.unobserve(target);
      if (!motion.matches || target.matches(":focus-within")) return;

      target.style.setProperty("--reveal-delay", `${Math.min(index * 80, 160)}ms`);
      target.classList.add("is-revealing");
    });
  }, { rootMargin: "0px 0px 8px 0px" });

  document.querySelectorAll(".reveal").forEach((element) => {
    if (element.getBoundingClientRect().top >= window.innerHeight) {
      observer.observe(element);
    }
  });

  function clearReveal(event) {
    if (event.animationName === "come-into-view") {
      event.target.classList.remove("is-revealing");
    }
  }

  document.addEventListener("animationend", clearReveal);
  document.addEventListener("animationcancel", clearReveal);
  document.addEventListener("focusin", (event) => {
    const item = event.target.closest(".reveal");
    if (!item) return;

    observer.unobserve(item);
    item.classList.remove("is-revealing");
  });
}

enableScrollReveals();
