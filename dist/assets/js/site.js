const filmButton = document.querySelector(".film-start");
const film = document.querySelector(".film-player");
const filmPoster = document.querySelector(".film-poster");
const filmStatus = document.querySelector(".film-status");
let playerModule;

function loadHlsPlayer() {
  if (window.Hls) return Promise.resolve(window.Hls);
  if (playerModule) return playerModule;

  playerModule = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "assets/js/hls.min.js";
    script.onload = () => resolve(window.Hls);
    script.onerror = () => reject(new Error("The film player could not load."));
    document.head.append(script);
  });

  return playerModule;
}

function showFilmRetry(message) {
  filmStatus.textContent = message;
  film.hidden = true;
  filmButton.hidden = false;
}

async function startFilm() {
  const shouldMoveFocus = document.activeElement === filmButton;
  filmButton.hidden = true;
  film.hidden = false;
  film.controls = true;
  if (shouldMoveFocus) film.focus({ preventScroll: true });
  filmStatus.textContent = "Getting the film ready…";

  try {
    if (film.canPlayType("application/vnd.apple.mpegurl")) {
      film.src = "assets/video/film.m3u8";
      film.addEventListener("loadedmetadata", () => {
        filmStatus.textContent = "";
        film.play().catch(() => {
          filmStatus.textContent = "Press play to start the film.";
        });
      }, { once: true });
      film.addEventListener("error", () => {
        showFilmRetry("The film could not load. Check your connection and try again.");
      }, { once: true });
      film.load();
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
        film.play().catch(() => {
          filmStatus.textContent = "Press play to start the film.";
        });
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
    filmPoster.hidden = false;
  } catch {
    showFilmRetry("The film could not load. Try again when you’re back online.");
    filmPoster.hidden = false;
  }
}

filmButton.addEventListener("click", startFilm);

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
