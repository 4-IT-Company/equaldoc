import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const axePath = require.resolve("axe-core/axe.min.js");
const axeSource = fs.readFileSync(axePath, "utf-8");

const BASE_URL = (process.env.AUDIT_BASE_URL || "http://127.0.0.1:3000").replace(
  /\/+$/,
  ""
);
const DEBUG_PORT = Number(process.env.AUDIT_CDP_PORT || 9229);

function findBrowserBinary() {
  const candidates = [
    process.env.CHROME_PATH,
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(
    "No headless Chromium/Chrome/Edge executable found. Set CHROME_PATH env var."
  );
}

async function waitForJsonEndpoint(url, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for CDP endpoint at ${url}`);
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.readyPromise = new Promise((resolve, reject) => {
      this.ws.addEventListener("open", () => resolve());
      this.ws.addEventListener("error", (err) => reject(err));
    });
    this.ws.addEventListener("message", (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || "CDP error"));
        else resolve(msg.result);
      }
    });
  }

  async connect() {
    await this.readyPromise;
    await this.send("Page.enable");
    await this.send("Runtime.enable");
    await this.send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evalAsync(expression) {
    const res = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(
        res.exceptionDetails.text ||
          res.exceptionDetails.exception?.description ||
          "Runtime evaluation exception"
      );
    }
    return res.result?.value;
  }

  async goto(url, waitMs = 1400) {
    await this.send("Page.navigate", { url });
    for (let i = 0; i < 40; i++) {
      const state = await this.evalAsync("document.readyState").catch(
        () => "loading"
      );
      if (state === "complete") break;
      await new Promise((r) => setTimeout(r, 200));
    }
    await new Promise((r) => setTimeout(r, waitMs));
    for (let i = 0; i < 15; i++) {
      const settled = await this.evalAsync(`
        (() => {
          const animated = Array.from(document.querySelectorAll("[data-eq-stage], [data-eq-enter]"));
          return animated.every((el) => parseFloat(getComputedStyle(el).opacity || "1") >= 0.99);
        })()
      `).catch(() => true);
      if (settled) break;
      await new Promise((r) => setTimeout(r, 200));
    }
  }

  async runAxe(routeLabel) {
    await this.evalAsync(`
      if (!window.axe) {
        ${axeSource};
      }
      true;
    `);
    const result = await this.evalAsync(`
      (async () => {
        const res = await window.axe.run(document, {
          runOnly: {
            type: "tag",
            values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]
          }
        });
        return {
          url: window.location.pathname,
          title: document.title,
          passes: res.passes.length,
          incomplete: res.incomplete.length,
          violations: res.violations.map((v) => ({
            id: v.id,
            impact: v.impact,
            description: v.description,
            helpUrl: v.helpUrl,
            nodes: v.nodes.slice(0, 5).map((n) => ({
              target: n.target,
              failureSummary: n.failureSummary
            }))
          }))
        };
      })()
    `);

    const criticalOrSerious = (result.violations || []).filter(
      (v) => v.impact === "critical" || v.impact === "serious"
    );
    return {
      routeLabel,
      ...result,
      criticalOrSeriousCount: criticalOrSerious.length,
      totalViolations: (result.violations || []).length,
    };
  }

  close() {
    this.ws.close();
  }
}

async function main() {
  const healthRes = await fetch(`${BASE_URL}/api/health`).catch(() => null);
  if (!healthRes || !healthRes.ok) {
    throw new Error(
      `EqualDoc server is not reachable at ${BASE_URL}. Start Next.js first.`
    );
  }

  const browserBin = findBrowserBinary();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "equadoc-axe-"));
  const proc = spawn(
    browserBin,
    [
      "--headless=new",
      `--remote-debugging-port=${DEBUG_PORT}`,
      `--user-data-dir=${userDataDir}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-gpu",
      "--window-size=1440,900",
      "about:blank",
    ],
    { stdio: "ignore" }
  );

  let client;
  try {
    const targets = await waitForJsonEndpoint(
      `http://127.0.0.1:${DEBUG_PORT}/json/list`
    );
    const pageTarget =
      targets.find((t) => t.type === "page") || targets[0];
    if (!pageTarget?.webSocketDebuggerUrl) {
      throw new Error("Could not find CDP page WebSocket URL.");
    }

    client = new CdpClient(pageTarget.webSocketDebuggerUrl);
    await client.connect();

    const reports = [];

    // 1. Public & Showcase Routes
    await client.goto(`${BASE_URL}/`);
    reports.push(await client.runAxe("Landing Page (/)"));

    await client.goto(`${BASE_URL}/login`);
    reports.push(await client.runAxe("Auth Sign-In (/login)"));

    await client.goto(`${BASE_URL}/courses/calc-2/read/bab-4-integral`);
    reports.push(
      await client.runAxe("Accessible Reader Default (/courses/calc-2/read/...)")
    );

    // Same lesson in the most demanding Reading view, with its menu open
    await client.evalAsync(`
      window.localStorage.setItem("equaldoc_reading_view", JSON.stringify({
        size: "200", contrast: "dark", font: "atkinson", spacing: "wide"
      }));
    `);
    await client.goto(`${BASE_URL}/courses/calc-2/read/bab-4-integral`);
    const darkApplied = await client.evalAsync(`
      (() => {
        document.querySelector('[data-tour="reader-display-controls"]').open = true;
        return Boolean(document.querySelector('[data-contrast="dark"][data-size="200"]'));
      })()
    `);
    if (!darkApplied) throw new Error("Reading view settings were not applied.");
    await new Promise((r) => setTimeout(r, 400));
    reports.push(
      await client.runAxe(
        "Accessible Reader White on Black, 200% (/courses/calc-2/read/...)"
      )
    );
    await client.evalAsync(`window.localStorage.removeItem("equaldoc_reading_view")`);

    // Sign in via 1-Click Demo Lecturer so /courses, overview, review, flags, members render authenticated UI
    await client.goto(`${BASE_URL}/login`);
    const loginOk = await client.evalAsync(`
      (async () => {
        const res = await fetch("/api/auth/demo-login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: "lecturer" })
        });
        return res.ok;
      })()
    `);
    if (!loginOk) {
      throw new Error("Demo lecturer login failed during accessibility audit.");
    }

    // Silence auto-tour modal backdrop during static page DOM audit so underlying page controls are audited cleanly
    await client.evalAsync(`
      window.localStorage.setItem(
        "equadoc_tour_progress_v2",
        JSON.stringify({ introSeenByUser: { "demo-lecturer": true }, completedPages: {} })
      );
    `);

    await client.goto(`${BASE_URL}/courses`);
    reports.push(await client.runAxe("Courses Dashboard (/courses)"));

    await client.goto(
      `${BASE_URL}/courses/calc-2/documents/bab-4-integral`
    );
    reports.push(
      await client.runAxe(
        "Document Overview & Diagnostics (/courses/calc-2/documents/...)"
      )
    );

    await client.goto(
      `${BASE_URL}/courses/calc-2/documents/bab-4-integral/review`
    );
    reports.push(
      await client.runAxe(
        "Side-by-Side Review P1-01/P1-02 (/courses/calc-2/documents/.../review)"
      )
    );

    await client.goto(`${BASE_URL}/courses/calc-2/flags`);
    reports.push(await client.runAxe("Student Flags Queue (/courses/calc-2/flags)"));

    await client.goto(`${BASE_URL}/courses/calc-2/members`);
    reports.push(await client.runAxe("Members & Access (/courses/calc-2/members)"));

    const evidenceDir = path.resolve(
      process.cwd(),
      "..",
      "..",
      "evidence",
      "a11y-audit"
    );
    fs.mkdirSync(evidenceDir, { recursive: true });

    const totalCriticalSerious = reports.reduce(
      (sum, r) => sum + r.criticalOrSeriousCount,
      0
    );
    const totalViolations = reports.reduce(
      (sum, r) => sum + r.totalViolations,
      0
    );

    const jsonOutput = {
      generatedAt: new Date().toISOString(),
      standard: "WCAG 2.2 Level AA (axe-core tags: wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa)",
      baseUrl: BASE_URL,
      routesAudited: reports.length,
      totalCriticalSerious,
      totalViolations,
      reports,
    };

    fs.writeFileSync(
      path.join(evidenceDir, "axe_audit_results.json"),
      JSON.stringify(jsonOutput, null, 2),
      "utf-8"
    );

    const mdLines = [
      "# EqualDoc Automated Accessibility Audit Report (`axe-core`)",
      "",
      `- **Generated:** ${jsonOutput.generatedAt}`,
      `- **Standard:** WCAG 2.0 / 2.1 / 2.2 Level A & AA`,
      `- **Routes Audited:** ${reports.length}`,
      `- **Critical + Serious Violations:** **${totalCriticalSerious}**`,
      `- **All Violations (Including Minor/Moderate):** ${totalViolations}`,
      "",
      "| Route / Screen | Path | Passed Rules | Critical/Serious | All Violations |",
      "| :--- | :--- | ---: | ---: | ---: |",
      ...reports.map(
        (r) =>
          `| ${r.routeLabel} | \`${r.url}\` | ${r.passes} | **${r.criticalOrSeriousCount}** | ${r.totalViolations} |`
      ),
      "",
    ];

    const withIssues = reports.filter((r) => r.violations.length > 0);
    if (withIssues.length > 0) {
      mdLines.push("## Detailed Findings", "");
      for (const r of withIssues) {
        mdLines.push(`### ${r.routeLabel}`);
        for (const v of r.violations) {
          mdLines.push(
            `- **[\`${v.impact}\`] ${v.id}**: ${v.description} ([docs](${v.helpUrl}))`
          );
          for (const n of v.nodes) {
            mdLines.push(`  - Target: \`${n.target.join(" ")}\``);
          }
        }
        mdLines.push("");
      }
    } else {
      mdLines.push(
        "## Result",
        "",
        "All audited routes achieved **0 WCAG 2.2 AA violations** under automated `axe-core` inspection.",
        ""
      );
    }

    fs.writeFileSync(
      path.join(evidenceDir, "AXE_AUDIT_REPORT.md"),
      mdLines.join("\n"),
      "utf-8"
    );

    console.log(
      JSON.stringify(
        {
          ok: totalCriticalSerious === 0,
          routesAudited: reports.length,
          totalCriticalSerious,
          totalViolations,
          summary: reports.map((r) => ({
            routeLabel: r.routeLabel,
            url: r.url,
            passes: r.passes,
            criticalOrSeriousCount: r.criticalOrSeriousCount,
            totalViolations: r.totalViolations,
          })),
        },
        null,
        2
      )
    );

    if (totalCriticalSerious > 0) {
      process.exitCode = 1;
    }
  } finally {
    client?.close();
    proc.kill("SIGKILL");
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      // ignore Windows locked temp cleanup race
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
