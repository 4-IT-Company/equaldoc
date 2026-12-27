import { describeItem, describeScan } from "@/lib/item-text";
import type { DocumentInspectionItem } from "@/lib/mock-data";
import { summarizeFormulaStructure } from "@/lib/formula-risk";
import type { InlineSegment } from "@/lib/inline-math";
import { groupOcrBlocks, type ReaderList } from "@/lib/reader-lists";
import {
  buildSemanticTableHtml,
  escapeHtml,
  normalizeChartTable,
} from "@/lib/semantic-html";
import {
  buildUnifiedSlideReaderModel,
  type UnifiedReaderBlock,
} from "@/lib/slide-reader";
import {
  buildMathCatSpeechPreview,
  compileLatexToMathML,
} from "@/lib/temml";
import { isFormulaIssue } from "@/types/database";
import { approvedSteps, type Walkthrough } from "@/lib/walkthrough";
import type { SlideDocument } from "@/types/worker";

export interface AccessibleHtmlBundleInput {
  courseCode?: string;
  docTitle: string;
  publishedVersion?: number;
  slides?: readonly SlideDocument[];
  items: readonly DocumentInspectionItem[];
  /** Inline SVG by item id, for sample figures that have no picture file. */
  drawings?: Readonly<Record<string, string>>;
}

interface ParsedSlideTable {
  elementId: string;
  slideIndex: number;
  slideTitle: string;
  headers: string[];
  rows: string[][];
}

function extractNativeSlideTables(
  slides: readonly SlideDocument[]
): ParsedSlideTable[] {
  const out: ParsedSlideTable[] = [];
  for (const slide of slides) {
    const slideTitle =
      slide.title_text || slide.title_candidate || `Slide ${slide.slide_index}`;
    for (const block of slide.blocks) {
      if (block.block_type !== "table") continue;
      if (block.headers && block.headers.length > 0 && block.rows) {
        out.push({
          elementId: block.element_id,
          slideIndex: slide.slide_index,
          slideTitle,
          headers: block.headers,
          rows: block.rows,
        });
      }
    }
  }
  return out;
}

/**
 * Generates a self-contained, WCAG 2.2 AA standalone HTML5 + W3C MathML
 * document ready to open directly in browsers paired with NVDA 2025.1+ / MathCAT
 * even completely offline without EqualDoc server dependencies.
 */
function renderWalkthroughHtml(walkthrough: Walkthrough | null | undefined): string {
  const steps = approvedSteps(walkthrough);
  if (steps.length === 0) return "";
  const items = steps
    .map((step) => {
      const compiled = step.latex.trim()
        ? compileLatexToMathML(step.latex, { displayMode: true, annotate: true })
        : null;
      const math = compiled?.valid
        ? compiled.mathml
        : step.latex.trim()
          ? `<code>${escapeHtml(step.latex)}</code>`
          : "";
      return `<li><p>${escapeHtml(step.reason)}</p>${math}</li>`;
    })
    .join("");
  const question = walkthrough?.question
    ? `<p><strong>Think first: ${escapeHtml(walkthrough.question)}</strong></p>`
    : "";
  return `${question}<details class="eq-latex-details eq-walkthrough"><summary>Step through this equation: ${steps.length} steps</summary><ol>${items}</ol></details>`;
}

/** Says, in text every reader gets, that no person has checked this item. */
function uncheckedNoteHtml(item: DocumentInspectionItem, subject = "The next item is"): string {
  if (item.status === "verified") return "";
  return item.status === "flagged_by_student"
    ? `<p class="eq-unchecked">Flagged by a student for review.</p>`
    : `<p class="eq-unchecked">${subject} not checked yet by a person.</p>`;
}

/** Only pictures already inside the item: a link would expire or need a connection. */
function renderPictureHtml(
  item: DocumentInspectionItem,
  drawings: AccessibleHtmlBundleInput["drawings"]
): string {
  const picture = item.cropImageBase64?.startsWith("data:image/")
    ? `<img src="${escapeHtml(item.cropImageBase64)}" alt="Figure on slide ${item.slideNumber}" />`
    : drawings?.[item.id];
  return picture ? `<div class="eq-picture">${picture}</div>` : "";
}

function renderFormulaBundleHtml(
  latex: string,
  headingId: string,
  walkthrough?: Walkthrough | null
): string {
  const compiled = compileLatexToMathML(latex, {
    displayMode: true,
    annotate: true,
  });
  const spokenPreview = buildMathCatSpeechPreview(latex);
  const structureId = summarizeFormulaStructure(latex);
  return `<figure class="equadoc-math-block" aria-labelledby="${headingId}">
    <div class="eq-math-render">${compiled.mathml || `<code>${escapeHtml(latex)}</code>`}</div>
    <figcaption class="eq-spoken">
      <p aria-hidden="true"><strong>Spoken Readout Preview:</strong> &ldquo;${escapeHtml(spokenPreview)}&rdquo;</p>
      <p class="eq-structure"><strong>Structure:</strong> ${escapeHtml(structureId)}</p>
    </figcaption>
  </figure>
  ${renderWalkthroughHtml(walkthrough)}
  <details class="eq-latex-details">
    <summary>LaTeX Source</summary>
    <pre><code>${escapeHtml(latex)}</code></pre>
  </details>`;
}

/** Text with inline formulas as MathML in their place in the sentence. */
function renderSegmentsHtml(segments: readonly InlineSegment[]): string {
  return segments
    .map((seg) => {
      if (seg.type === "text") return escapeHtml(seg.text);
      const compiled = compileLatexToMathML(seg.latex, {
        displayMode: false,
        annotate: true,
      });
      return compiled.mathml
        ? `<span class="eq-math-inline">${compiled.mathml}</span>`
        : `<code>${escapeHtml(seg.latex)}</code>`;
    })
    .join("");
}

/**
 * Lists keep native list semantics. role="list" restores them in Safari, which drops them
 * when CSS removes the marker; the bullet itself is a CSS shape, so it is never spoken.
 */
function renderListsHtml(lists: readonly ReaderList[]): string {
  return lists
    .map((list) => {
      const items = list.items
        .map(
          (item) =>
            `<li>${renderSegmentsHtml(item.segments)}${renderListsHtml(item.children)}</li>`
        )
        .join("\n");
      return list.ordered
        ? `<ol class="eq-list" type="${list.marker}" start="${list.start}">${items}</ol>`
        : `<ul class="eq-list" role="list">${items}</ul>`;
    })
    .join("\n");
}

function renderUnifiedBlockHtml(
  block: UnifiedReaderBlock,
  slideNumber: number,
  slideTitle: string,
  headingId: string,
  drawings: AccessibleHtmlBundleInput["drawings"]
): string {
  switch (block.kind) {
    case "subheading":
      return `<h3 class="eq-subheading">${escapeHtml(block.text)}</h3>`;
    case "paragraph":
      return `<p class="eq-para">${renderSegmentsHtml(block.segments)}</p>`;
    case "list":
      return renderListsHtml(block.lists);
    case "table": {
      const html = buildSemanticTableHtml({
        caption: `Slide ${slideNumber}: ${slideTitle}`,
        headers: block.headers,
        rows: block.rows,
      });
      return `<div class="eq-table-wrap eq-table-card" tabindex="0" role="region" aria-label="${escapeHtml(`Structured data table from Slide ${slideNumber}: ${slideTitle}`)}">${html}</div>`;
    }
    case "formula_item":
      return `${uncheckedNoteHtml(block.item)}${renderFormulaBundleHtml(block.item.latexOrText, headingId, block.item.walkthrough)}`;
    case "clean_math":
      return renderFormulaBundleHtml(block.latex, headingId);
    case "visual_item": {
      const item = block.item;
      const normalizedTable = normalizeChartTable(item.chartTable);
      const tableHtml = normalizedTable
        ? `<div class="eq-table-wrap" tabindex="0" role="region" aria-label="${escapeHtml(`Data table for Slide ${slideNumber}: ${normalizedTable.caption}`)}">${buildSemanticTableHtml(normalizedTable)}</div>`
        : "";
      const longDescHtml =
        item.longDescription && item.longDescription.length > 0
          ? `<details class="eq-latex-details eq-long-desc"><summary>Detailed Visual Breakdown</summary><ul>${item.longDescription
              .map((pt) => `<li>${escapeHtml(pt)}</li>`)
              .join("")}</ul></details>`
          : "";
      return `${uncheckedNoteHtml(item)}<figure class="eq-figure">
        ${renderPictureHtml(item, drawings)}
        ${item.contextCaption ? `<p class="eq-context">${escapeHtml(item.contextCaption)}</p>` : ""}
        <figcaption class="eq-alt-caption"><strong>Figure description:</strong> ${escapeHtml(describeItem(item))}${longDescHtml}</figcaption>
        ${tableHtml}
      </figure>`;
    }
    case "clean_figure":
      return `<figure class="eq-figure">
        <figcaption class="eq-alt-caption"><strong>Figure description:</strong> ${escapeHtml(block.altText)}</figcaption>
      </figure>`;
    case "image_only_item": {
      const item = block.item;
      const ocrHtml =
        item.ocrTextBlocks && item.ocrTextBlocks.length > 0
          ? `<div class="eq-ocr-wrap">${groupOcrBlocks(item.ocrTextBlocks)
              .map((group) => {
                if (group.type === "list") {
                  return `<ul class="eq-list" role="list">${group.items
                    .map(({ block: li }) => `<li>${escapeHtml(li.text)}</li>`)
                    .join("\n")}</ul>`;
                }
                const ocr = group.block;
                if (ocr.type === "formula") {
                  return renderFormulaBundleHtml(ocr.text, headingId);
                }
                if (ocr.type === "heading") {
                  return `<h3 class="eq-subheading">${escapeHtml(ocr.text)}</h3>`;
                }
                return `<p class="eq-para">${escapeHtml(ocr.text)}</p>`;
              })
              .join("\n")}</div>`
          : "";
      if (block.pictureShown && ocrHtml) return `${uncheckedNoteHtml(item)}${ocrHtml}`;
      return `${uncheckedNoteHtml(item)}${ocrHtml}<figure class="eq-figure">${block.pictureShown ? "" : renderPictureHtml(item, drawings)}<figcaption class="eq-alt-caption"><strong>Slide image description:</strong> ${escapeHtml(describeScan(item))}</figcaption></figure>`;
    }
  }
}

export function buildAccessibleHtmlBundle(
  params: AccessibleHtmlBundleInput
): string {
  const readerModel = buildUnifiedSlideReaderModel({
    docId: "export-bundle",
    slides: params.slides ?? [],
    items: params.items,
  });
  const versionLabel = params.publishedVersion
    ? `Edition v${params.publishedVersion}`
    : "Accessible Edition";

  let tocHtml = "";
  let bodySectionsHtml = "";

  if (readerModel.mode === "full_slides") {
    const slidesList = readerModel.slides;
    tocHtml =
      slidesList.length > 0
        ? `<nav aria-label="Slide outline" class="eq-toc"><h2>Slide Outline (${slidesList.length} ${slidesList.length === 1 ? "slide" : "slides"})</h2><ol>${slidesList
            .map(
              (s) =>
                `<li><a href="#slide-${s.slideNumber}">Slide ${s.slideNumber}: ${escapeHtml(s.title)}</a></li>`
            )
            .join("")}</ol></nav>`
        : "";

    bodySectionsHtml = slidesList
      .map((slide) => {
        const headingId = `heading-slide-${slide.slideNumber}`;
        const sectionId = `slide-${slide.slideNumber}`;
        const blocksHtml =
          slide.blocks.length > 0
            ? slide.blocks
                .map((b) =>
                  renderUnifiedBlockHtml(b, slide.slideNumber, slide.title, headingId, params.drawings)
                )
                .join("\n")
            : `<p class="eq-para eq-muted">Heading-only or divider slide.</p>`;
        const notesHtml = slide.speakerNotes
          ? `<details class="eq-notes"><summary>Speaker Notes (Slide ${slide.slideNumber})</summary><p>${escapeHtml(slide.speakerNotes)}</p></details>`
          : "";
        return `<section id="${sectionId}" aria-labelledby="${headingId}" class="eq-card">
  <div class="eq-meta" aria-hidden="true"><span class="eq-badge">Slide ${slide.slideNumber}</span></div>
  <h2 id="${headingId}">Slide ${slide.slideNumber}: ${escapeHtml(slide.title)}</h2>
  ${slide.titleItem ? uncheckedNoteHtml(slide.titleItem, "This heading is") : ""}
  ${blocksHtml}
  ${notesHtml}
</section>`;
      })
      .join("\n");
  } else {
    // Stored order is not slide order, so sort to match the on-screen reader.
    const activeItems = params.items
      .filter((i) => !i.isDecorative)
      .sort((a, b) => a.slideNumber - b.slideNumber);
    const nativeTables = extractNativeSlideTables(params.slides ?? []).sort(
      (a, b) => a.slideIndex - b.slideIndex
    );

    const tocEntries: { href: string; label: string }[] = activeItems.map(
      (item, idx) => ({
        href: `#slide-item-${idx + 1}`,
        label: `Slide ${item.slideNumber}: ${item.slideTitle}`,
      })
    );
    nativeTables.forEach((tbl, idx) => {
      tocEntries.push({
        href: `#slide-table-${idx + 1}`,
        label: `Slide ${tbl.slideIndex}: ${tbl.slideTitle} (Table)`,
      });
    });

    tocHtml =
      tocEntries.length > 0
        ? `<nav aria-label="Slide outline" class="eq-toc"><h2>Slide Outline (${tocEntries.length} ${tocEntries.length === 1 ? "section" : "sections"})</h2><ol>${tocEntries
            .map(
              (entry) =>
                `<li><a href="${escapeHtml(entry.href)}">${escapeHtml(entry.label)}</a></li>`
            )
            .join("")}</ol></nav>`
        : "";

    const itemSections = activeItems
      .map((item, idx) => {
        const headingId = `heading-item-${idx + 1}`;
        const sectionId = `slide-item-${idx + 1}`;
        const heading = `<h2 id="${headingId}">Slide ${item.slideNumber}: ${escapeHtml(item.slideTitle)}</h2>`;

        if (isFormulaIssue(item.issueType)) {
          return `<section id="${sectionId}" aria-labelledby="${headingId}" class="eq-card">
  <div class="eq-meta" aria-hidden="true"><span class="eq-badge">Slide ${item.slideNumber}</span></div>
  ${heading}
  ${uncheckedNoteHtml(item)}
  ${item.contextCaption ? `<p class="eq-context">${escapeHtml(item.contextCaption)}</p>` : ""}
  ${renderFormulaBundleHtml(item.latexOrText, headingId, item.walkthrough)}
</section>`;
        }

        if (item.issueType === "missing_title") {
          return `<section id="${sectionId}" aria-labelledby="${headingId}" class="eq-card">
  <div class="eq-meta" aria-hidden="true"><span class="eq-badge">Slide ${item.slideNumber}</span></div>
  ${heading}
  ${uncheckedNoteHtml(item)}
  <p class="eq-landmark">${escapeHtml(item.latexOrText)}</p>
</section>`;
        }

        const normalizedTable = normalizeChartTable(item.chartTable);
        const tableHtml = normalizedTable
          ? `<div class="eq-table-wrap" tabindex="0" role="region" aria-label="${escapeHtml(`Data table for Slide ${item.slideNumber}: ${normalizedTable.caption}`)}">${buildSemanticTableHtml(normalizedTable)}</div>`
          : "";

        return `<section id="${sectionId}" aria-labelledby="${headingId}" class="eq-card">
  <div class="eq-meta" aria-hidden="true"><span class="eq-badge">Slide ${item.slideNumber}</span></div>
  ${heading}
  ${uncheckedNoteHtml(item)}
  <figure class="eq-figure">
    ${renderPictureHtml(item, params.drawings)}
    ${item.contextCaption ? `<p class="eq-context">${escapeHtml(item.contextCaption)}</p>` : ""}
    <figcaption class="eq-alt-caption"><strong>Figure description:</strong> ${escapeHtml(describeItem(item))}</figcaption>
    ${tableHtml}
  </figure>
</section>`;
      })
      .join("\n");

    const tableSections = nativeTables
      .map((tbl, idx) => {
        const headingId = `heading-table-${idx + 1}`;
        const sectionId = `slide-table-${idx + 1}`;
        const html = buildSemanticTableHtml({
          caption: `Slide ${tbl.slideIndex}: ${tbl.slideTitle}`,
          headers: tbl.headers,
          rows: tbl.rows,
        });
        return `<section id="${sectionId}" aria-labelledby="${headingId}" class="eq-card">
  <div class="eq-meta" aria-hidden="true"><span class="eq-badge">Slide ${tbl.slideIndex}</span><span class="eq-tag">Table</span></div>
  <h2 id="${headingId}">Slide ${tbl.slideIndex}: ${escapeHtml(tbl.slideTitle)}</h2>
  <div class="eq-table-wrap" tabindex="0" role="region" aria-labelledby="${headingId}">${html}</div>
</section>`;
      })
      .join("\n");

    bodySectionsHtml = `${itemSections}\n${tableSections}`;
  }

  const metaParts = [
    params.courseCode ? escapeHtml(params.courseCode) : null,
    escapeHtml(versionLabel),
  ].filter(Boolean);
  // Standards badge is visual-only: screen-reader users heard "WCAG" read as content.
  const standardsBadge = `<span aria-hidden="true"> &bull; Accessible version</span>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>${escapeHtml(params.docTitle)} — EqualDoc Accessible Edition</title>
  <style>
    :root {
      color-scheme: light;
      --eq-bg: #F7F5F0;
      --eq-card: #FFFFFF;
      --eq-inset: #FAF9F5;
      --eq-ink: #16181A;
      --eq-muted: #495057;
      --eq-border: #D4D1C9;
      --eq-teal: #0B5D6B;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 1.5rem 1rem 3rem;
      background: var(--eq-bg);
      color: var(--eq-ink);
      font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      line-height: 1.65;
      overflow-wrap: anywhere;
    }
    .equadoc-data-table th, .equadoc-data-table td { overflow-wrap: normal; }
    .skip-link {
      position: absolute;
      left: 1rem;
      top: -4rem;
      background: var(--eq-teal);
      color: #FFFFFF;
      padding: 0.625rem 1rem;
      border-radius: 8px;
      font-weight: 700;
      text-decoration: none;
      z-index: 100;
    }
    .skip-link:focus { top: 1rem; }
    :focus-visible { outline: 3px solid var(--eq-teal); outline-offset: 2px; }
    .eq-shell { max-width: 56rem; margin: 0 auto; }
    .eq-header, .eq-toc, .eq-card {
      background: var(--eq-card);
      border: 1px solid var(--eq-border);
      border-radius: 14px;
      padding: 1.25rem 1.5rem;
      margin-bottom: 1.25rem;
    }
    .eq-header h1 { margin: 0.35rem 0 0; font-size: clamp(1.375rem, 1.1rem + 1vw, 1.85rem); line-height: 1.25; }
    .eq-header-meta { margin: 0; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.8125rem; color: var(--eq-teal); font-weight: 700; }
    .eq-toc h2 { margin: 0 0 0.75rem; font-size: 0.9375rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--eq-muted); }
    .eq-toc ol { margin: 0; padding-left: 1.25rem; display: grid; gap: 0.35rem; }
    .eq-toc a { color: var(--eq-teal); font-weight: 600; text-decoration-thickness: 1.5px; }
    .eq-meta { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin-bottom: 0.5rem; }
    .eq-badge { background: var(--eq-ink); color: #FFFFFF; padding: 0.15rem 0.55rem; border-radius: 6px; font-family: ui-monospace, monospace; font-size: 0.75rem; font-weight: 700; }
    .eq-tag { background: var(--eq-inset); border: 1px solid var(--eq-border); color: var(--eq-muted); padding: 0.15rem 0.55rem; border-radius: 6px; font-family: ui-monospace, monospace; font-size: 0.75rem; font-weight: 600; }
    .eq-card h2 { margin: 0.25rem 0 0.5rem; font-size: 1.25rem; }
    .eq-subheading { margin: 1rem 0 0.35rem; font-size: 1.05rem; color: var(--eq-ink); }
    .eq-para { margin: 0.5rem 0 0; white-space: pre-line; }
    .eq-math-inline { padding-inline: 0.14em; }
    .eq-muted { color: var(--eq-muted); }
    .eq-list { margin: 0.6rem 0 0; padding-left: 1.6rem; }
    .eq-list li { margin: 0.35rem 0; padding-left: 0.2rem; }
    .eq-list .eq-list { margin-top: 0.35rem; }
    ul.eq-list { list-style: none; }
    ul.eq-list > li { position: relative; }
    ul.eq-list > li::before { content: ""; position: absolute; left: -1rem; top: 0.65em; width: 0.4rem; height: 0.4rem; border: 1.5px solid var(--eq-teal); border-radius: 50%; background: var(--eq-teal); }
    ul.eq-list ul.eq-list > li::before { background: transparent; }
    .eq-notes { margin-top: 0.9rem; background: var(--eq-inset); border: 1px solid var(--eq-border); border-radius: 10px; padding: 0.65rem 0.9rem; font-size: 0.9rem; }
    .eq-notes summary { cursor: pointer; font-weight: 600; color: var(--eq-teal); }
    .eq-notes p { margin: 0.45rem 0 0; white-space: pre-line; }
    .eq-long-desc { margin-top: 0.5rem; }
    .eq-long-desc ul { margin: 0.4rem 0 0; padding-left: 1.25rem; }
    .eq-table-card { margin-top: 0.75rem; border: 1px solid var(--eq-border); border-radius: 10px; }
    .eq-unchecked { margin: 0.6rem 0 0; font-weight: 700; color: #92400E; }
    .eq-context { margin: 0 0 0.75rem; color: var(--eq-muted); }
    .eq-figure > .eq-context { margin: 0; padding: 0.75rem 1rem 0; }
    .equadoc-math-block, .eq-figure {
      margin: 0.75rem 0;
      border: 1px solid var(--eq-border);
      border-radius: 10px;
      background: var(--eq-inset);
      overflow: hidden;
    }
    .eq-picture { padding: 1rem; text-align: center; background: #FFFFFF; border-bottom: 1px solid var(--eq-border); }
    .eq-picture img, .eq-picture svg { width: auto; max-width: 100%; max-height: 24rem; }
    .eq-picture svg { width: 26rem; }
    .eq-math-render { padding: 1.25rem 1rem; text-align: center; background: #FFFFFF; border-bottom: 1px solid var(--eq-border); overflow-x: auto; font-size: 1.15rem; }
    .eq-spoken, .eq-alt-caption { margin: 0; padding: 0.875rem 1rem; font-size: 0.95rem; }
    .eq-spoken p { margin: 0; }
    .eq-structure { margin-top: 0.5rem !important; padding-top: 0.5rem; border-top: 1px solid var(--eq-border); color: var(--eq-ink); }
    .eq-latex-details { margin-top: 0.65rem; font-size: 0.875rem; }
    .eq-latex-details summary { cursor: pointer; font-weight: 600; color: var(--eq-teal); }
    .eq-latex-details pre { background: var(--eq-inset); border: 1px solid var(--eq-border); border-radius: 8px; padding: 0.75rem; overflow-x: auto; }
    .eq-table-wrap { overflow-x: auto; border-top: 1px solid var(--eq-border); background: #FFFFFF; }
    .equadoc-data-table { width: 100%; border-collapse: collapse; text-align: left; font-size: 0.9rem; font-variant-numeric: tabular-nums; }
    .equadoc-data-table caption { padding: 0.65rem 1rem; font-weight: 700; text-align: left; background: var(--eq-inset); border-bottom: 1px solid var(--eq-border); }
    .equadoc-data-table th, .equadoc-data-table td { padding: 0.6rem 1rem; border-bottom: 1px solid var(--eq-border); }
    .equadoc-data-table th { background: var(--eq-inset); font-weight: 700; }
    @media (prefers-contrast: more) {
      :root { --eq-bg: #FFFFFF; --eq-ink: #000000; --eq-muted: #000000; --eq-border: #16181A; }
    }
    @media (forced-colors: active) {
      .eq-badge, .eq-tag { border: 1px solid CanvasText; }
      :focus-visible { outline-color: Highlight; }
    }
    @media print {
      body { background: #FFFFFF; color: #000000; padding: 0; }
      .skip-link, .eq-latex-details:not(.eq-walkthrough) { display: none; }
      .eq-card { break-inside: avoid; border-color: #999999; }
    }
  </style>
</head>
<body>
  <a href="#main-content" class="skip-link">Skip to lecture content</a>
  <div class="eq-shell">
    <header class="eq-header">
      <p class="eq-header-meta">${metaParts.join(" &bull; ")}${standardsBadge}</p>
      <h1>${escapeHtml(params.docTitle)}</h1>
    </header>
    ${tocHtml}
    <main id="main-content" tabindex="-1">
      ${bodySectionsHtml}
    </main>
  </div>
</body>
</html>`;
}
