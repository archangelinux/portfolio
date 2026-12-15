import React from "react";
import logoW from "@/assets/logo_w.svg";

/**
 * © over the SE Webring link. On desktop it is fixed bottom-left on every
 * page, lined up with the side nav's labels; on phones it sits at the end of
 * the page. `padded` adds the side gutter when it isn't inside a padded column.
 * `fixedFrom` is the width from which it is fixed: a page picks the first width
 * at which the fixed footer clears its text.
 */
const FIXED: Record<"md" | "postfoot" | "idxfoot", string> = {
  md: "md:p-0 md:fixed md:bottom-4 md:left-11 md:z-30",
  postfoot: "postfoot:p-0 postfoot:fixed postfoot:bottom-4 postfoot:left-11 postfoot:z-30",
  idxfoot: "idxfoot:p-0 idxfoot:fixed idxfoot:bottom-4 idxfoot:left-11 idxfoot:z-30",
};

const SiteFooter: React.FC<{ padded?: boolean; fixedFrom?: keyof typeof FIXED }> = ({
  padded = false,
  fixedFrom = "md",
}) => (
  <footer
    className={`flex flex-col items-start gap-1.5 text-[11px] text-mute pt-16 pb-6 ${
      padded ? "px-6" : ""
    } ${FIXED[fixedFrom]}`}
  >
    <span>© 2026 Angelina Wang</span>
    <a
      href="https://se-webring.xyz/"
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 hover:text-ink transition-colors"
    >
      <img src={logoW} alt="SE Webring" className="w-3.5 h-3.5 opacity-80" />
      SE Webring
    </a>
  </footer>
);

export default SiteFooter;
