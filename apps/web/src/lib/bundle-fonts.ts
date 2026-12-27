import { readFile } from "node:fs/promises";
import path from "node:path";

const FONTS = [
  { family: "Atkinson Hyperlegible", file: "atkinson-hyperlegible" },
  { family: "OpenDyslexic", file: "opendyslexic" },
];

/** The Reading view fonts as @font-face rules, so a downloaded lesson works offline. */
export async function loadBundleFontCss(): Promise<string> {
  try {
    const rules = await Promise.all(
      FONTS.flatMap(({ family, file }) =>
        [400, 700].map(async (weight) => {
          const font = await readFile(
            path.join(process.cwd(), "src/fonts", `${file}-${weight}.woff2`)
          );
          return `@font-face { font-family: "${family}"; font-weight: ${weight}; src: url(data:font/woff2;base64,${font.toString("base64")}) format("woff2"); }`;
        })
      )
    );
    return rules.join("\n");
  } catch (error) {
    console.error("Reading view fonts are missing from this build", error);
    return "";
  }
}
