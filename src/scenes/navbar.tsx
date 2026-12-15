import React from "react";
import { motion } from "framer-motion";
import { useLocation, useNavigate } from "react-router-dom";
import {
  FaGithub,
  FaLinkedinIn,
  FaXTwitter,
  FaRegEnvelope,
} from "react-icons/fa6";
import Signature from "@/scenes/Signature";

/* every item is its own page: "me" is the home page (the hero) and "writing"
   has its own route; each is highlighted when on it */
export type SectionId = "me" | "writing";

const NAV_ITEMS: { id: SectionId; label: string }[] = [
  { id: "me", label: "me" },
  { id: "writing", label: "writing" },
];

/* the width from which a page shows the desktop nav; below it, the mobile
   header. A page picks the first width at which the fixed nav clears its text. */
export type NavFrom = "md" | "postnav" | "lg";
const DESKTOP_FLEX: Record<NavFrom, string> = {
  md: "hidden md:flex",
  postnav: "hidden postnav:flex",
  lg: "hidden lg:flex",
};
const MOBILE_ONLY: Record<NavFrom, string> = {
  md: "md:hidden",
  postnav: "postnav:hidden",
  lg: "lg:hidden",
};

const PAGE_ROUTES: Partial<Record<SectionId, string>> = { me: "/", writing: "/writing" };

const CONTACT_ITEMS = [
  {
    icon: <FaRegEnvelope className="w-[15px] h-[15px]" />,
    label: "a498wang@uwaterloo.ca",
    href: "mailto:a498wang@uwaterloo.ca",
    aria: "Email",
  },
  {
    icon: <FaGithub className="w-[15px] h-[15px]" />,
    label: "/archangelinux",
    href: "https://github.com/archangelinux",
    aria: "GitHub",
  },
  {
    icon: <FaLinkedinIn className="w-[15px] h-[15px]" />,
    label: "/angelinabai",
    href: "https://www.linkedin.com/in/angelinabai/",
    aria: "LinkedIn",
  },
  {
    icon: <FaXTwitter className="w-[15px] h-[15px]" />,
    label: "/angie_bw",
    href: "https://x.com/angie_bw",
    aria: "X",
  },
];

export const scrollToSection = (id: SectionId) => {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
};

/** Section pills scroll when already on the home page; from another route
 *  they navigate home and let App scroll once it mounts. Page pills route. */
const useNavTo = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return (id: SectionId) => {
    const route = PAGE_ROUTES[id];
    if (route) {
      if (pathname !== route) navigate(route);
      else window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (pathname === "/") scrollToSection(id);
    else navigate("/", { state: { scrollTo: id } });
  };
};

/* Left menu — each pill grows from the screen edge and hugs its own label,
   so the right edge is jagged; current = darker, hover = fainter */
export const SideNav: React.FC<{ active: SectionId; from?: NavFrom }> = ({ active, from = "md" }) => {
  const scrollTo = useNavTo();
  return (
  <nav className={`${DESKTOP_FLEX[from]} fixed top-[34px] left-0 z-50 flex-col items-start gap-[5px]`}>
    {NAV_ITEMS.map((item, i) => (
      <motion.button
        key={item.id}
        initial={{ x: -110, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{
          delay: 0.2 + i * 0.14,
          duration: 0.9,
          ease: [0.16, 1, 0.3, 1],
        }}
        onClick={() => scrollTo(item.id)}
        className={`text-[12px] leading-none tracking-tight h-[18px] my-[2px] pl-11 pr-2.5 rounded-r-full transition-colors duration-300 ${
          active === item.id
            ? "bg-pill text-ink"
            : "bg-transparent text-ink hover:bg-pill-faint"
        }`}
      >
        {item.label}
      </motion.button>
    ))}
  </nav>
  );
};

/* Right contact rail — labels pull out smoothly from behind the icons on hover */
export const ContactRail: React.FC<{ from?: NavFrom }> = ({ from = "md" }) => (
  <div className={`${DESKTOP_FLEX[from]} fixed top-[34px] right-12 z-50 flex-col items-end gap-[5px]`}>
    {CONTACT_ITEMS.map((item, i) => (
      <motion.a
        key={item.aria}
        initial={{ x: 90, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{
          delay: 0.3 + i * 0.12,
          duration: 0.9,
          ease: [0.16, 1, 0.3, 1],
        }}
        href={item.href}
        target={item.href.startsWith("mailto") ? undefined : "_blank"}
        rel="noopener noreferrer"
        aria-label={item.aria}
        className="group flex items-center justify-end h-[22px] text-ink"
      >
        <span className="shrink-0 opacity-80 group-hover:opacity-100 transition-opacity duration-300">
          {item.icon}
        </span>
        <span className="inline-block overflow-hidden max-w-0 group-hover:max-w-[240px] opacity-0 group-hover:opacity-100 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]">
          <span className="inline-block pl-2 text-[12px] whitespace-nowrap translate-x-2 group-hover:translate-x-0 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]">
            {item.label}
          </span>
        </span>
      </motion.a>
    ))}
  </div>
);

/* Mobile header — stacked pills top-left, icons + name top-right */
export const MobileHeader: React.FC<{ active: SectionId; from?: NavFrom }> = ({ active, from = "md" }) => {
  const scrollTo = useNavTo();
  return (
  <header className={`${MOBILE_ONLY[from]} fixed top-0 left-0 right-0 z-50 bg-white border-b border-ink/[0.06] flex items-start justify-between pt-7 pb-5`}>
    <nav className="flex flex-col items-start gap-[7px]">
      {NAV_ITEMS.map((item) => (
        <button
          key={item.id}
          onClick={() => scrollTo(item.id)}
          className={`text-[12px] leading-none h-[18px] pl-6 pr-2.5 rounded-r-full transition-colors duration-300 ${
            active === item.id ? "bg-pill text-ink" : "bg-transparent text-ink"
          }`}
        >
          {item.label}
        </button>
      ))}
    </nav>
    <div className="flex flex-col items-end gap-3 pr-6">
      <div className="flex items-center gap-4">
        {CONTACT_ITEMS.map((item) => (
          <a
            key={item.aria}
            href={item.href}
            target={item.href.startsWith("mailto") ? undefined : "_blank"}
            rel="noopener noreferrer"
            aria-label={item.aria}
            className="text-ink opacity-80 active:opacity-100"
          >
            {item.icon}
          </a>
        ))}
      </div>
      <h1 className="leading-none">
        <Signature className="block h-[50px] w-auto" weight={4.5} />
      </h1>
    </div>
  </header>
  );
};
