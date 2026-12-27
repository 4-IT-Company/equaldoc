import localFont from "next/font/local";

// Not preloaded: the browser fetches a font only once a reader picks it.
const atkinson = localFont({
  src: [
    { path: "../../fonts/atkinson-hyperlegible-400.woff2", weight: "400" },
    { path: "../../fonts/atkinson-hyperlegible-700.woff2", weight: "700" },
  ],
  variable: "--font-atkinson",
  display: "swap",
  preload: false,
});

const openDyslexic = localFont({
  src: [
    { path: "../../fonts/opendyslexic-400.woff2", weight: "400" },
    { path: "../../fonts/opendyslexic-700.woff2", weight: "700" },
  ],
  variable: "--font-opendyslexic",
  display: "swap",
  preload: false,
});

export const readingViewFontClass = `${atkinson.variable} ${openDyslexic.variable}`;
