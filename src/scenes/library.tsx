import React, { CSSProperties, useEffect, useRef, useState } from "react";
import { motion, useInView } from "framer-motion";
import useMediaQuery from "@/hooks/useMediaQuery";
import Radio, { RADIO_WIDTH } from "@/scenes/Radio";
import "./library.css";
import { books, coverSrc, hash, CLOTH, inkFor, colorCache, loadSpineColor, loadAllSpineColors, thickness, spineImage, heightFactor, type Book } from "./books";

const useSpineColor = (src: string | undefined, fallback: string, override?: string) => {
  const [color, setColor] = useState(override ?? (src && colorCache.get(src)) ?? fallback);
  useEffect(() => {
    if (override || !src) return;
    let live = true;
    loadSpineColor(src).then((c) => { if (live && c) setColor(c); });
    return () => { live = false; };
  }, [src, override]);
  return color;
};

const SHELF_EXTRA = (books.length - 1) * 2 + 4; // `.books` gaps plus its left padding

const CH = 0.6 * 1.04; // JetBrains Mono advance per glyph, plus letter-spacing
const MIN_FS = 7;
/** Compact shelves (a grid block) let spine type go smaller, so the books shrink in proportion. */
const MIN_FS_COMPACT = 4;
const SPINE_PAD = 30 + 6; // spine padding plus slack
const textUnits = (b: Book) =>
  (b.title ?? "").length * CH + (b.author ?? "").length * 0.82 * CH;

// the row's perspective and how far past its own depth an open book comes
// forward; both are handed to the CSS as custom properties
const PERSPECTIVE = 1100;
const PULL = 24;

/** Height a spine set in type needs to fit its text at the smallest type size. */
const textNeed = (b: Book, minFs: number, pad: number) =>
  textUnits(b) * minFs + pad + (b.author ? 8 : 0);

/** Pixel dimensions of one book at the given shelf scale. */
const measure = (book: Book, scale: number, rowBase: number, minFs: number) => {
  const h = hash(book.isbn);
  // every book stands at the shared row height times its own height class
  // (tall, regular, short, tiny), plus a few px of per-book variation
  const H = Math.round(rowBase * heightFactor(book) + (h % 10) * scale);
  const W = Math.round(H * 0.64);
  // a spine image keeps its own proportions, so its thickness follows its height
  const img = spineImage(book);
  if (img) return { D: Math.round(H * img.aspect), H, W, fs: minFs };
  const D = Math.round(thickness(book) * scale);
  const room = H - SPINE_PAD - (book.author ? 8 : 0);
  const fs = Math.max(minFs, Math.min(5.5 + D * 0.11, 11, room / textUnits(book)));
  return { D, H, W, fs };
};
type Geometry = ReturnType<typeof measure>;

interface BookProps {
  book: Book;
  geo: Geometry;
  /** sideways shift of the turned block, in px, that places the cover */
  openX: number;
  open: boolean;
  onToggle: () => void;
}

const BookSpine: React.FC<BookProps> = ({ book, geo, openX, open, onToggle }) => {
  const src = coverSrc(book);
  const img = spineImage(book);
  const h = hash(book.isbn);
  const fallback = CLOTH[h % CLOTH.length];
  // the book's other faces take their colour from the spine image when there is one
  const spine = useSpineColor(img?.src ?? src, fallback, book.spine?.color);
  const ink = book.spine?.textColor ?? inkFor(spine);
  const fav = book.shelf === "favourites";
  const { D, H, W, fs } = geo;

  const style = {
    "--h": `${H}px`,
    "--w": `${W}px`,
    "--d": `${D}px`,
    "--fs": `${fs}px`,
    "--open-x": `${openX}px`,
    "--spine": spine,
    "--spine-ink": ink,
  } as CSSProperties;

  return (
    // a div rather than <button>: Chrome flattens 3D transforms inside buttons
    <div
      role="button"
      tabIndex={0}
      className={`book${open ? " open" : ""}`}
      style={style}
      onClick={onToggle}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onToggle(); }
      }}
      aria-pressed={open}
      aria-label={`${book.title ?? book.isbn}${book.author ? ` by ${book.author}` : ""}`}
    >
      {/* body slides the book off the shelf; block then turns it to face the viewer */}
      <div className="book-body">
        <div className="book-block">
          {img ? (
            <div className="face spine photo">
              <img className={img.sideways ? "sideways" : undefined} src={img.src} alt="" draggable={false} />
            </div>
          ) : (
            <div className="face spine">
              <span className="spine-title">{book.title}</span>
              <span className="spine-author">{book.author}</span>
            </div>
          )}
          <div className="face cover">
            {src ? (
              <img src={src} alt="" loading="lazy" draggable={false} />
            ) : (
              <div className="cover-blank">
                <b>{book.title}</b>
                <i>{book.author}</i>
              </div>
            )}
          </div>
          <div className="face back" />
          <div className="face top" />
          {fav && <div className="ribbon">fav</div>}
        </div>
      </div>
    </div>
  );
};

/**
 * `compact`: a small shelf for a grid block, label above the books (desktop projects).
 * `bare`: no label or note (the home page's slide-in shelf).
 * `maxScale`: cap the book size (the small phone footer shelf).
 * Otherwise the original footer shelf: books standing on the footer rule, note after them.
 */
const Library: React.FC<{ compact?: boolean; bare?: boolean; maxScale?: number }> = ({ compact = false, bare = false, maxScale }) => {
  const isMobile = !useMediaQuery("(min-width: 850px)");
  const [openIsbn, setOpenIsbn] = useState<string | null>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const inView = useInView(rowRef, { once: true, margin: "-40px" });
  // hold the shelf back until every spine has its colour, so the books don't
  // recolour one by one as their covers arrive (capped so a slow image can't
  // hide the shelf for long)
  const [colorsReady, setColorsReady] = useState(false);
  useEffect(() => {
    let live = true;
    const done = () => live && setColorsReady(true);
    const t = setTimeout(done, 2500);
    loadAllSpineColors().then(done);
    return () => { live = false; clearTimeout(t); };
  }, []);
  const show = inView && colorsReady;

  useEffect(() => {
    if (!openIsbn) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenIsbn(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openIsbn]);

  // the row's width and where it sits in the viewport: the shelf shrinks to fit
  // the column on narrow screens, and open covers are kept on screen
  const [rowBox, setRowBox] = useState<{ width: number; scroll: number } | null>(null);
  const measureRow = () => {
    const el = rowRef.current;
    if (!el) return;
    setRowBox({ width: el.clientWidth, scroll: el.scrollLeft });
  };
  useEffect(() => {
    const el = rowRef.current;
    if (!el) return;
    const ro = new ResizeObserver(measureRow);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const rowWidth = rowBox?.width;
  const baseScale = maxScale ?? (isMobile ? 0.42 : 0.52);
  // a capped footer shelf shrinks its spine type too, so the books keep their
  // proportions (book height is set by the type, thickness by the scale)
  const minFs = compact ? MIN_FS_COMPACT : MIN_FS * Math.min(1, (maxScale ?? 0.52) / 0.52);
  const pad = SPINE_PAD * (compact ? 0.6 : 1);
  // the row height at which a regular book stands: tall enough for the longest
  // typeset spine to fit its text (a spine image carries its own text)
  const layout = (scale: number) => {
    const rowBase = Math.max(
      280 * scale,
      ...books.filter((b) => !spineImage(b)).map((b) => textNeed(b, minFs, pad) / heightFactor(b))
    );
    return books.map((b) => measure(b, scale, rowBase, minFs));
  };
  const width = (gs: Geometry[]) => gs.reduce((sum, g) => sum + g.D, 0);
  // 8px of slack covers per-book rounding of the thicknesses
  // The footer shelf. On a wide screen it never shrinks: its row scrolls
  // sideways when the books and the radio are wider than the column. On a phone
  // the radio is scaled down to the column's width and the books sit on top of
  // it, shrunk in proportion to fit along its top. There the radio is seen from
  // straight ahead, like the books above it, so only its top shows.
  const scrolls = !compact && !bare;
  const stacked = scrolls && isMobile;
  const radioScale = stacked && rowWidth ? Math.min(1, rowWidth / RADIO_WIDTH) : 1;
  // stacked books stop short of the radio's ends, where its top narrows towards the back
  const avail = !rowWidth
    ? Infinity
    : stacked
      ? RADIO_WIDTH * radioScale - SHELF_EXTRA - 8 - 44 * radioScale
      : scrolls
        ? Infinity
        : rowWidth - SHELF_EXTRA - 8;
  let geos = layout(baseScale);
  if (width(geos) > avail) {
    // A shelf too wide for its row first thins the typeset spines, down to 60%
    // of full thickness. Spine images can't thin without distorting, so any
    // remaining excess shrinks every book uniformly.
    // (Books stacked on the radio skip the thinning and only shrink uniformly,
    // so they keep their proportions.)
    if (!stacked) {
      const imgWidth = geos.reduce((sum, g, i) => sum + (spineImage(books[i]) ? g.D : 0), 0);
      const textWidth = width(geos) - imgWidth;
      const thin = textWidth > 0 ? Math.max(0.6, Math.min(1, (avail - imgWidth) / textWidth)) : 1;
      geos = layout(baseScale * thin);
    }
    const k = Math.min(1, avail / width(geos));
    if (k < 1) geos = geos.map((g) => ({ D: Math.round(g.D * k), H: Math.round(g.H * k), W: Math.round(g.W * k), fs: g.fs * k }));
  }
  // Where each open cover goes. Turned in place, a cover's left edge lands on
  // its spine's centre, so by default it is shifted back to sit centred over
  // the spine. But the open book is also nearer the viewer than the shelf, and
  // perspective magnifies it away from the row's centre line, so a cover near
  // either end of the shelf can project past the row's edge, where a scrolling
  // row clips it. The target is therefore clamped in projected space to the
  // visible part of the row, with a small margin.
  let x = 4; // `.books` left padding
  const openXs = geos.map(({ D, W }) => {
    const left = x;
    x += D + 2; // spine plus the flex gap
    let target = left + D / 2 - W / 2;
    if (rowBox) {
      const cx = rowBox.width / 2; // perspective-origin is the row's centre
      const s = PERSPECTIVE / (PERSPECTIVE - (W + PULL + D / 2)); // magnification at the cover
      const margin = 8;
      const lo = rowBox.scroll + cx + (margin - cx) / s;
      const hi = rowBox.scroll + cx + (rowBox.width - margin - cx) / s - W;
      target = Math.max(lo, Math.min(hi, target));
    }
    return target - left - D / 2;
  });

  return (
    // the fade lives on the row, outside the preserve-3d `.books` context: any
    // opacity below 1 on that element flattens the books to 2D while it runs
    <motion.div
      ref={rowRef}
      initial={{ opacity: 0 }}
      animate={{ opacity: show ? 1 : 0 }}
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
      className={`library-row flex ${compact ? "flex-col gap-3" : scrolls ? (stacked ? "library-scroll flex-col items-start" : "library-scroll items-end gap-5 pr-6") : "flex-col-reverse md:flex-row md:items-end gap-6 md:gap-5"}`}
      style={{ "--perspective": `${PERSPECTIVE}px`, "--pull": `${PULL}px` } as CSSProperties}
    >
      {compact && !bare && (
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: show ? 1 : 0 }}
        transition={{ duration: 0.6, delay: 0.2 }}
        className="text-[12px] leading-[1.55] text-mute"
      >
        <span className="font-semibold text-ink">on my shelf</span>
        <br />
        a few favourite reads over the years
      </motion.p>
      )}
      <motion.div
        initial={{ y: 16 }}
        animate={{ y: show ? 0 : 16 }}
        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        className="books"
        // stacked: the books stand a little back from the front edge of the radio's top
        style={stacked ? { marginBottom: Math.round(9 * radioScale), alignSelf: "center" } : undefined}
      >
        {books.map((b, i) => (
          <BookSpine
            key={b.isbn}
            book={b}
            geo={geos[i]}
            openX={openXs[i]}
            open={openIsbn === b.isbn}
            onToggle={() => {
              // re-measure on open: a row that slid in (the home drawer) was
              // measured off screen, which would clamp covers to the far left
              measureRow();
              setOpenIsbn((cur) => (cur === b.isbn ? null : b.isbn));
            }}
          />
        ))}
      </motion.div>

      {/* the radio stands on the shelf line beside the books */}
      {!compact && !bare && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: show ? 1 : 0 }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className={`shrink-0 ${stacked ? "" : "ml-2 md:ml-9"}`}
        >
          <Radio scale={radioScale} view={stacked ? "front" : "left"} />
        </motion.div>
      )}
    </motion.div>
  );
};

export default Library;