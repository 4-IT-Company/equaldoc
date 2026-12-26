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

const DECORATIVE: Partial<DocumentInspectionItem> = {
  isDecorative: true,
  latexOrText: "Corner ornament (marked decorative).",
  longDescription: undefined,
};

/** Text written for each picture in the RSA deck, keyed by the worker's element id. */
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

/** The easy, no-maths sample: evidence/sample-deck/build_smart_city_sample.py */
export const SMART_CITY_SAMPLE = {
  title: "Smart Cities: Technology That Helps People",
  pptx: "smart_city_sample.pptx",
} as const;

const SMART_CITY_REVIEWED: Record<string, Partial<DocumentInspectionItem>> = {
  "s3-chart-1": {
    latexOrText:
      "Bar chart. The share of people living in cities and towns rises from 30% in 1950 to 55% in 2018, and is projected to reach 68% in 2050.",
  },
  "s4-pic-1": {
    latexOrText:
      "Bar chart. The number of people living in cities and towns grows from 0.75 billion in 1950 to 4.2 billion in 2018, and is projected to reach 6.7 billion in 2050.",
    chartTable: {
      caption: "People living in cities and towns",
      headers: ["Year", "People (billions)"],
      rows: [
        ["1950", "0.75"],
        ["2018", "4.2"],
        ["2050 (projected)", "6.7"],
      ],
    },
    chartTableNote: null,
    longDescription: undefined,
  },
  "s6-pic-1": {
    latexOrText: "Diagram of a flood warning in five steps, from a river sensor to people reaching a safe place.",
    longDescription: [
      "A sensor measures the river.",
      "The control room sees the river rising.",
      "A person decides whether to warn.",
      "The warning goes to phones and speakers.",
      "People move to a safe place in time.",
    ],
  },
  "s8-pic-1": {
    latexOrText:
      "Drawing of a person with a cane at a crossing. They hold a card up to a reader on the traffic light pole, and the green walking figure is lit.",
    longDescription: undefined,
  },
  "s11-pic-1": {
    latexOrText: "Photo of handwritten notes on lined paper. The full text is on this slide.",
    longDescription: undefined,
  },
  "s11-title": { latexOrText: "Notes: Is Our Street Easy for Everyone?" },
  "s11-image-only": {
    latexOrText:
      "Class walk: is our street easy for everyone? 1. The bus stop has no spoken announcements. 2. The crossing has no sound signal. 3. The library has a ramp. Good! First step: ask the people who use the street.",
    ocrText: null,
    ocrTextBlocks: undefined,
  },
};

export function reviewSmartCityItems(
  items: DocumentInspectionItem[],
  reviewerName: string
): DocumentInspectionItem[] {
  return items.map((item) => ({
    ...item,
    ...(item.suggestedDecorative
      ? DECORATIVE
      : SMART_CITY_REVIEWED[item.workerElementId ?? ""]),
    status: "verified",
    verifiedBy: reviewerName,
    needsManualEdit: false,
  }));
}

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
      ? { ...item, ...DECORATIVE }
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
