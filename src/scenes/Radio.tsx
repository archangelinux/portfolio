import React, { useEffect, useRef, useState } from "react";
import data from "@/data/records.json";
import "./radio.css";

/**
 * A cream plastic radio that stands on the shelf beside the books, drawn as a
 * box in perspective (front, top and one side) the way the books are. It plays
 * the Spotify albums, playlists or tracks listed in src/data/records.json.
 *
 * The face follows a tabletop radio: a screen over a perforated speaker grille
 * on the left, and a brushed-metal control panel on the right holding the
 * tuning dial and five metal push buttons: previous playlist, restart song,
 * play / pause, next song, next playlist. The dial tunes between playlists
 * too: it can be dragged round in either direction, one playlist per notch,
 * clicked for the next one, or turned with the arrow keys. The ring around it
 * lights while music plays.
 *
 * The screen is the radio's own display (the current song and its cover, the
 * playlist, progress). The player reports only the song's id, so its title and
 * cover are looked up from Spotify's oEmbed endpoint. Spotify's
 * player does the playing: it is loaded through Spotify's iFrame API, kept out
 * of sight, and driven by the buttons, so its own controls and prompts never
 * show. The API has no "next song" command, so that button seeks to the end of
 * the song and lets the player move on. If the API can't be loaded, the screen
 * shows the plain Spotify embed and playback is started from there.
 */
interface RecordItem {
  url: string;
  title?: string;
  cover?: string;
}

/* the part of Spotify's iFrame API this component uses
   (https://developer.spotify.com/documentation/embeds/references/iframe-api) */
interface SpotifyController {
  loadUri(uri: string): void;
  play(): void;
  togglePlay(): void;
  /** play the current song again from its start */
  playFromStart(): void;
  seek(seconds: number): void;
  destroy(): void;
  addListener(
    event: "playback_update",
    cb: (e: { data: { isPaused: boolean; position: number; duration: number; playingURI?: string } }) => void,
  ): void;
}
interface SpotifyApi {
  createController(
    el: HTMLElement,
    options: { uri: string; width: string | number; height: string | number; theme?: "dark" },
    onReady: (controller: SpotifyController) => void,
  ): void;
}
declare global {
  interface Window {
    onSpotifyIframeApiReady?: (api: SpotifyApi) => void;
  }
}

const parse = (url: string) => url.match(/open\.spotify\.com\/(album|playlist|track)\/([A-Za-z0-9]+)/);
const uriOf = (url: string) => {
  const m = parse(url)!;
  return `spotify:${m[1]}:${m[2]}`;
};
const embedSrc = (url: string) => {
  const m = parse(url)!;
  return `https://open.spotify.com/embed/${m[1]}/${m[2]}?theme=0`;
};

const records = (data.records as unknown as RecordItem[]).filter((r) => parse(r.url));
// the playlist the radio is tuned to when the page opens: records.json's `default`, or the first
const START = Math.max(0, records.findIndex((r) => r.url === data.default));

/* Spotify's script calls window.onSpotifyIframeApiReady once it has loaded */
let apiLoad: Promise<SpotifyApi> | null = null;
const loadSpotifyApi = () =>
  (apiLoad ??= new Promise<SpotifyApi>((resolve, reject) => {
    window.onSpotifyIframeApiReady = resolve;
    const script = document.createElement("script");
    script.src = "https://open.spotify.com/embed/iframe-api/v1";
    script.async = true;
    script.onerror = () => {
      apiLoad = null;
      reject(new Error("Spotify's iFrame API did not load"));
    };
    document.head.appendChild(script);
  }));

/* title and cover of a song, from Spotify's oEmbed endpoint (public, no login);
   each song is looked up once */
interface Song {
  title: string;
  cover?: string;
}
const songLoads = new Map<string, Promise<Song | null>>();
const loadSong = (uri: string) => {
  let p = songLoads.get(uri);
  if (!p) {
    const url = `https://open.spotify.com/track/${uri.split(":")[2]}`;
    p = fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => (d?.title ? { title: d.title as string, cover: d.thumbnail_url as string | undefined } : null))
      .catch(() => null);
    songLoads.set(uri, p);
  }
  return p;
};

const Icon: React.FC<{ d: string }> = ({ d }) => (
  <svg viewBox="0 0 12 12" aria-hidden>
    <path d={d} />
  </svg>
);
const ICONS = {
  prevList: "M6 2v8L1 6zM11 2v8L6 6z",
  nextList: "M1 2v8l5-4zM6 2v8l5-4z",
  restart: "M2 2h1.6v8H2zM10 2v8L4.2 6z",
  nextSong: "M8.4 2H10v8H8.4zM2 2v8l5.8-4z",
  play: "M3.2 1.8v8.4L10 6z",
  pause: "M2.6 2h2.4v8H2.6zM7 2h2.4v8H7z",
};

/** degrees of dial travel per playlist */
const STEP = 30;

/** the radio's width in px at full size; radio.css sets the same value */
export const RADIO_WIDTH = 480;

/**
 * `scale` shrinks the whole radio in proportion (a phone's column is narrower than it).
 * `view` is where it is seen from: "left" (beside the shelf, so its left side
 * shows) or "front" (under the books, straight ahead, so only its top shows).
 */
const Radio: React.FC<{ scale?: number; view?: "left" | "front" }> = ({ scale = 1, view = "left" }) => {
  const [index, setIndex] = useState(START);
  // the dial keeps turning the same way, so it counts turns instead of following the index
  const [turns, setTurns] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  // how far through the current song the player is, 0 to 1
  const [progress, setProgress] = useState(0);
  const durationRef = useRef(0); // of the current song, in ms
  // the song the player is on, once it has said so and its title has arrived
  const [songUri, setSongUri] = useState<string | null>(null);
  const [song, setSong] = useState<Song | null>(null);
  const retryTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    setSong(null);
    if (!songUri) return;
    let live = true;
    loadSong(songUri).then((s) => live && setSong(s));
    return () => {
      live = false;
    };
  }, [songUri]);
  const hostRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<SpotifyController | null>(null);
  // the latest index and playing state, for handlers that fire several times
  // between renders (a dial drag)
  const indexRef = useRef(START);
  const playingRef = useRef(false);
  const loadTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // while the dial is dragged: how far it is turned past its current notch
  const [dragOffset, setDragOffset] = useState<number | null>(null);
  const dragRef = useRef<{ last: number; total: number; applied: number } | null>(null);
  const current = records[index];
  const many = records.length > 1;

  useEffect(() => {
    const host = hostRef.current;
    if (!host || records.length === 0) return;
    let live = true;
    // Spotify replaces this element with its iframe, so it is made by hand
    // and kept out of React's tree
    const target = document.createElement("div");
    host.appendChild(target);
    loadSpotifyApi()
      .then((api) => {
        if (!live) return;
        api.createController(target, { uri: uriOf(records[START].url), width: "100%", height: 80, theme: "dark" }, (c) => {
          if (!live) return c.destroy();
          controllerRef.current = c;
          c.addListener("playback_update", (e) => {
            playingRef.current = !e.data.isPaused;
            setPlaying(!e.data.isPaused);
            durationRef.current = e.data.duration;
            setSongUri(e.data.playingURI?.startsWith("spotify:track:") ? e.data.playingURI : null);
            setProgress(e.data.duration ? Math.min(1, e.data.position / e.data.duration) : 0);
          });
        });
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
      clearTimeout(loadTimer.current);
      clearTimeout(retryTimer.current);
      controllerRef.current?.destroy();
      controllerRef.current = null;
      host.replaceChildren();
    };
  }, []);

  const tune = (step: number) => {
    if (!many || !step) return;
    const n = records.length;
    const next = (((indexRef.current + step) % n) + n) % n;
    indexRef.current = next;
    setIndex(next);
    setTurns((t) => t + step);
    setProgress(0);
    setSongUri(null);
    // a dial dragged past several notches loads only the one it stops on
    clearTimeout(loadTimer.current);
    loadTimer.current = setTimeout(() => {
      const c = controllerRef.current;
      if (!c) return;
      c.loadUri(uriOf(records[next].url));
      // a radio that was playing keeps playing on the next playlist
      if (playingRef.current) c.play();
    }, 250);
  };

  /* The player sometimes ignores the first play command after a page or
     playlist load, so a press that hasn't started playback shortly afterwards
     is sent again as an explicit play (which can't pause it by mistake). */
  const playPause = () => {
    const c = controllerRef.current;
    if (!c) return;
    clearTimeout(retryTimer.current);
    const wasPlaying = playingRef.current;
    c.togglePlay();
    if (wasPlaying) return;
    let tries = 0;
    const retry = () => {
      if (playingRef.current || controllerRef.current !== c || ++tries > 3) return;
      c.play();
      retryTimer.current = setTimeout(retry, 900);
    };
    retryTimer.current = setTimeout(retry, 900);
  };

  const nextSong = () => {
    const c = controllerRef.current;
    if (!c || !durationRef.current) return;
    c.seek(Math.max(0, durationRef.current / 1000 - 0.5));
    if (!playingRef.current) c.play();
  };

  /* dragging the dial: the pointer's angle around the dial's centre turns it,
     and each STEP of travel tunes one playlist on or back */
  const angleAt = (e: React.PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return (Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180) / Math.PI;
  };
  const onDialDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!many) return;
    // keep receiving the drag when the pointer leaves the dial
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* a pointer that can't be captured still drags while over the dial */
    }
    dragRef.current = { last: angleAt(e), total: 0, applied: 0 };
    setDragOffset(0);
  };
  const onDialMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const angle = angleAt(e);
    // the shorter way round, so crossing ±180° doesn't jump
    d.total += ((angle - d.last + 540) % 360) - 180;
    d.last = angle;
    const steps = Math.round(d.total / STEP);
    if (steps !== d.applied) {
      tune(steps - d.applied);
      d.applied = steps;
    }
    setDragOffset(d.total - steps * STEP);
  };
  const onDialUp = () => {
    const d = dragRef.current;
    if (!d) return;
    dragRef.current = null;
    setDragOffset(null);
    if (Math.abs(d.total) < 4) tune(1); // a click, not a drag
  };
  const onDialKey = (e: React.KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    tune(step);
  };

  return (
    <div
      className="radio"
      data-view={view}
      role="group"
      aria-label="Radio playing my Spotify playlists"
      style={scale < 1 ? { zoom: scale } : undefined}
    >
      <div className="radio-cab">
        <span className="radio-top" aria-hidden />
        <span className="radio-side" aria-hidden />
        <div className="radio-body">
          <div className="radio-screen">
            {!current ? (
              <a href={data.profile} target="_blank" rel="noopener noreferrer" className="radio-idle">
                <span className="radio-idle-kicker">on air</span>
                <span className="radio-idle-title">my spotify ↗</span>
              </a>
            ) : failed ? (
              <iframe
                key={current.url}
                title={`Spotify player: ${current.title ?? "record"}`}
                src={embedSrc(current.url)}
                width="100%"
                height="80"
                allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                loading="lazy"
              />
            ) : (
              <>
                {/* Spotify's player: present and playing, but not shown */}
                <div ref={hostRef} className="radio-host" aria-hidden />
                <div className="radio-display">
                  {(song?.cover ?? current.cover) && <img src={song?.cover ?? current.cover} alt="" />}
                  <div className="radio-display-text">
                    <span className="radio-display-kicker">
                      {index + 1} / {records.length} · {current.title ?? "untitled"}
                    </span>
                    <span className="radio-display-title">
                      {song?.title ?? (playing ? "…" : "press play")}
                    </span>
                    <a href={current.url} target="_blank" rel="noopener noreferrer" className="radio-display-link">
                      open in spotify ↗
                    </a>
                  </div>
                  <span className="radio-display-bar" style={{ transform: `scaleX(${progress})` }} />
                </div>
              </>
            )}
          </div>

          <div className="radio-grille" aria-hidden />

          <div className="radio-panel">
            <div className="radio-ring" data-on={playing}>
              <button
                type="button"
                className="radio-dial"
                aria-label={`Tuning dial: ${current?.title ?? "no playlist"}. Drag, click or use the arrow keys to change playlist`}
                disabled={!many}
                data-dragging={dragOffset !== null}
                onPointerDown={onDialDown}
                onPointerMove={onDialMove}
                onPointerUp={onDialUp}
                onPointerCancel={onDialUp}
                onKeyDown={onDialKey}
                // pointer clicks are handled on pointer-up; this is Enter / Space
                onClick={(e) => e.detail === 0 && tune(1)}
                style={{ transform: `rotate(${turns * STEP + (dragOffset ?? 0)}deg)` }}
              />
            </div>
            <div className="radio-controls">
              <button type="button" className="radio-btn" aria-label="Previous playlist" disabled={!many} onClick={() => tune(-1)}>
                <Icon d={ICONS.prevList} />
              </button>
              <button type="button" className="radio-btn" aria-label="Restart song" disabled={!current || failed} onClick={() => controllerRef.current?.playFromStart()}>
                <Icon d={ICONS.restart} />
              </button>
              <button
                type="button"
                className="radio-btn radio-btn-play"
                aria-label={playing ? "Pause" : "Play"}
                aria-pressed={playing}
                disabled={!current || failed}
                onClick={playPause}
              >
                <Icon d={playing ? ICONS.pause : ICONS.play} />
              </button>
              <button type="button" className="radio-btn" aria-label="Next song" disabled={!current || failed} onClick={nextSong}>
                <Icon d={ICONS.nextSong} />
              </button>
              <button type="button" className="radio-btn" aria-label="Next playlist" disabled={!many} onClick={() => tune(1)}>
                <Icon d={ICONS.nextList} />
              </button>
            </div>
          </div>
        </div>
      </div>
      <div className="radio-legs" aria-hidden>
        <span /><span />
      </div>
    </div>
  );
};

export default Radio;
