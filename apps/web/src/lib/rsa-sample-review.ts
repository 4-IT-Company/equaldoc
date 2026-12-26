import type { DocumentInspectionItem } from "@/lib/mock-data";
import { isFormulaIssue } from "@/types/database";

/** The public 12-slide sample: evidence/sample-deck/build_rsa_sample.py */
export const RSA_SAMPLE = {
  title: "How RSA Keeps Messages Private",
  pptx: "rsa_sample.pptx",
  pdf: "rsa_sample.pdf",
} as const;

const FACTORING_TABLE = {
  caption: "Largest RSA challenge numbers factored",
  headers: ["Year the number was factored", "Size of the number (bits)"],
  rows: [
    ["1991", "330"],
    ["1994", "426"],
    ["1999", "512"],
    ["2005", "663"],
    ["2009", "768"],
    ["2019", "795"],
    ["2020", "829"],
  ],
};

/** Text written for each picture in the sample deck, keyed by the worker's element id. */
const REVIEWED: Record<string, Partial<DocumentInspectionItem>> = {
  "s6-pic-1": {
    latexOrText:
      "Formula: phi of n equals n times the product, over every prime p that divides n, of 1 minus 1 over p.",
  },
  "s7-pic-1": {
    latexOrText:
      "Diagram of a private message going from Bob to Alice. Alice's public key locks it and her private key unlocks it.",
    longDescription: [
      "Bob, the sender, writes the plain text HELLO ALICE.",
      "Alice's public key, which anyone may have, locks the message.",
      "The locked message is ciphertext, which nobody can read.",
      "Alice's private key, which only she has, unlocks it.",
      "Alice, the recipient, reads the plain text.",
    ],
  },
  "s8-chart-1": {
    latexOrText:
      "Bar chart. Security strength rises with key length, from 80 bits for RSA-1024 to 256 bits for RSA-15360.",
  },
  "s9-pic-1": {
    latexOrText:
      "Bar chart. The largest RSA challenge number factored grew from 330 bits in 1991 to 829 bits in 2020.",
    chartTable: FACTORING_TABLE,
    chartTableNote: null,
    longDescription: undefined,
  },
  "s11-pic-1": {
    latexOrText: "Photo of handwritten notes on lined paper. The full text is on this slide.",
    longDescription: undefined,
  },
  "s11-title": { latexOrText: "Notes: Checking the Private Key" },
  "s11-image-only": {
    latexOrText:
      "Is d = 1019 the right private key? e times d must leave remainder 1 when divided by φ(n). 79 × 1019 = 80501. 80501 = 25 × 3220 + 1. The remainder is 1, so the key works.",
    ocrText: null,
    ocrTextBlocks: undefined,
  },
};

const PICTURE_FORMULA = String.raw`\varphi(n) = n \prod_{p \mid n} \left(1 - \frac{1}{p}\right)`;

/** Left for the demo user to check: two equations and the message diagram. */
const LEFT_TO_CHECK = new Set(["s4-math-3", "s6-pic-1", "s7-pic-1"]);

export function reviewRsaSampleItems(
  items: DocumentInspectionItem[],
  options: { reviewerName: string; leaveSomeToCheck: boolean }
): DocumentInspectionItem[] {
  return items.map((item) => {
    const elementId = item.workerElementId ?? "";
    const reviewed: DocumentInspectionItem = item.suggestedDecorative
      ? {
          ...item,
          isDecorative: true,
          latexOrText: "Corner ornament (marked decorative).",
          longDescription: undefined,
        }
      : isFormulaIssue(item.issueType)
        ? elementId === "s6-pic-1"
          ? { ...item, latexOrText: PICTURE_FORMULA, temmlCompilePassed: true }
          : item
        : { ...item, ...REVIEWED[elementId] };

    return options.leaveSomeToCheck && LEFT_TO_CHECK.has(elementId)
      ? { ...reviewed, status: "pending_review" }
      : { ...reviewed, status: "verified", verifiedBy: options.reviewerName, needsManualEdit: false };
  });
}
