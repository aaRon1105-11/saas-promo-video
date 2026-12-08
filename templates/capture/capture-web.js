/**
 * Frame-exact Playwright + CDP virtual-time capture for web, mobile-web, and WebView apps.
 *
 * Usage:
 *   node capture-web.js [outDir]
 *
 * Virtual time advances strictly by 1000 / fps ms per frame, so heavy pages, WebGL canvases,
 * and CSS/JS animations capture with zero dropped frames regardless of real-time render speed.
 * Every tap/drag is written to <outDir>/events.json in CSS px for Remotion cursor/touch sync.
 */

const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const { chromium } = require("playwright");

/* ---------- Config (edit per project) ---------- */
const CONFIG = {
  url: "https://example.com",
  clipName: "demo",
  outDir: path.resolve(process.argv[2] || "raw"),
  viewport: { width: 412, height: 892 },
  scale: 3, // 412x892 @ 3x => 1236x2676 source pixels (sharp up to ~1.7x on 702px stage)
  fps: 60,
  headless: true,
  /**
   * Declarative timeline steps for the clip:
   * - { type: "wait", frames: 60 }
   * - { type: "scroll", toY: 360, frames: 90 }
   * - { type: "tap", selector: "a", label: "More info" }
   * - { type: "tapXY", x: 206, y: 420, label: "Primary CTA" }
   * - { type: "drag", fromX: 290, fromY: 420, toX: 120, toY: 420, frames: 70, label: "Swipe" }
   */
  steps: [
    { type: "wait", frames: 45 },
    { type: "scroll", toY: 160, frames: 60 },
    { type: "wait", frames: 24 },
    { type: "tap", selector: "a", label: "Learn more" },
    { type: "wait", frames: 45 },
  ],
};

const minJerk = (t) => {
  const x = Math.max(0, Math.min(1, t));
  return x * x * x * (10 - 15 * x + 6 * x * x);
};

async function createSession() {
  const browser = await chromium.launch({ headless: CONFIG.headless });
  const context = await browser.newContext({
    viewport: CONFIG.viewport,
    deviceScaleFactor: CONFIG.scale,
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  const cdp = await context.newCDPSession(page);

  // NOTE: Never call page.evaluate() once CDP virtual time is paused — Playwright's internal
  // wrapper hangs or crashes the target tab ("Target crashed") when timers are frozen.
  // Always evaluate expressions via raw cdp.send("Runtime.evaluate", ...).
  async function js(fn, arg) {
    const expr = `(${fn})(${arg === undefined ? "" : JSON.stringify(arg)})`;
    const res = await cdp.send("Runtime.evaluate", {
      expression: expr,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error("Runtime.evaluate failed: " + (res.exceptionDetails.exception?.description || res.exceptionDetails.text));
    }
    return res.result.value;
  }

  async function vtPause() {
    await cdp.send("Emulation.setVirtualTimePolicy", { policy: "pause" });
  }

  function vtAdvance() {
    return new Promise((resolve) => {
      cdp.once("Emulation.virtualTimeBudgetExpired", resolve);
      cdp.send("Emulation.setVirtualTimePolicy", {
        policy: "advance",
        budget: 1000 / CONFIG.fps,
      });
    });
  }

  return { browser, page, cdp, errors, js, vtPause, vtAdvance };
}

class ClipRecorder {
  constructor(name, outDir, session) {
    this.name = name;
    this.outDir = outDir;
    this.session = session;
    this.frame = 0;
    this.ev = [];
    this.lastBuf = null;

    const outMp4 = path.join(outDir, `${name}.mp4`);
    this.ff = spawn("ffmpeg", [
      "-y",
      "-loglevel",
      "error",
      "-f",
      "image2pipe",
      "-c:v",
      "png",
      "-framerate",
      String(CONFIG.fps),
      "-i",
      "-",
      // Odd pixel dimensions (e.g. 1179px) fail yuv420p H.264 encoding; pad to even width/height.
      "-vf",
      "pad=ceil(iw/2)*2:ceil(ih/2)*2",
      "-c:v",
      "libx264",
      "-preset",
      "medium",
      "-crf",
      "14",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      outMp4,
    ]);
    this.done = new Promise((resolve) => this.ff.on("close", resolve));
  }

  async writeFrame(buf) {
    if (!this.ff.stdin.write(buf)) {
      await new Promise((resolve) => this.ff.stdin.once("drain", resolve));
    }
    this.frame++;
  }

  async shot() {
    if (this.frame % 30 === 0) {
      console.log(`[${this.name}] frame ${this.frame}`);
    }
    try {
      const sy = (await this.session.js(() => window.scrollY || 0)) || 0;
      const { data } = await this.session.cdp.send("Page.captureScreenshot", {
        format: "png",
        clip: {
          x: 0,
          y: sy,
          width: CONFIG.viewport.width,
          height: CONFIG.viewport.height,
          scale: CONFIG.scale,
        },
      });
      const buf = Buffer.from(data, "base64");
      this.lastBuf = buf;
      await this.writeFrame(buf);
    } catch (err) {
      // During client-side or full-page navigations, Page.captureScreenshot can briefly fail.
      // Repeat the previous valid frame so timing and audio/event sync stay exact.
      if (!this.lastBuf) throw err;
      console.warn(`[${this.name}] frame ${this.frame} capture failed (${err.message}); repeating previous frame`);
      await this.writeFrame(this.lastBuf);
    }
  }

  async run(frames, perFrame) {
    for (let i = 0; i < frames; i++) {
      if (perFrame) await perFrame(i);
      await this.session.vtAdvance();
      await this.shot();
    }
  }

  async tapXY(x, y, label) {
    this.ev.push({ frame: this.frame, x: Math.round(x), y: Math.round(y), label });
    await this.session.cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y }],
    });
    await this.run(6);
    await this.session.cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  }

  async tapSelector(selector, label) {
    const box = await this.session.js((sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, selector);
    if (!box) throw new Error(`Element not found for selector: ${selector}`);
    await this.tapXY(box.x, box.y, label || selector);
  }

  async scrollToY(toY, frames) {
    const fromY = (await this.session.js(() => window.scrollY || 0)) || 0;
    await this.run(frames, async (i) => {
      const y = fromY + (toY - fromY) * minJerk((i + 1) / frames);
      await this.session.js((pos) => window.scrollTo(0, pos), y);
    });
  }

  async drag(fromX, fromY, toX, toY, frames, label) {
    this.ev.push({
      frame: this.frame,
      x: Math.round(fromX),
      y: Math.round(fromY),
      label: label || "drag",
      to: { frame: this.frame + frames, x: Math.round(toX), y: Math.round(toY) },
    });
    await this.session.cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: fromX, y: fromY }],
    });
    await this.run(frames, async (i) => {
      const p = minJerk((i + 1) / frames);
      await this.session.cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: fromX + (toX - fromX) * p, y: fromY + (toY - fromY) * p }],
      });
    });
    await this.session.cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  }

  async end() {
    this.ff.stdin.end();
    await this.done;
    const evPath = path.join(this.outDir, "events.json");
    const existing = fs.existsSync(evPath) ? JSON.parse(fs.readFileSync(evPath, "utf8")) : {};
    existing[this.name] = this.ev;
    fs.writeFileSync(evPath, JSON.stringify(existing, null, 2));
    console.log(`[${this.name}] wrote ${this.frame} frames and ${this.ev.length} events`);
  }
}

(async () => {
  fs.mkdirSync(CONFIG.outDir, { recursive: true });
  const session = await createSession();
  try {
    await session.page.goto(CONFIG.url, { waitUntil: "networkidle" });
    await session.page.waitForTimeout(300);
    await session.js(() => window.scrollTo(0, 0));
    await session.vtPause();

    const rec = new ClipRecorder(CONFIG.clipName, CONFIG.outDir, session);
    for (const step of CONFIG.steps) {
      if (step.type === "wait") {
        await rec.run(step.frames);
      } else if (step.type === "scroll") {
        await rec.scrollToY(step.toY, step.frames);
      } else if (step.type === "tap") {
        await rec.tapSelector(step.selector, step.label);
      } else if (step.type === "tapXY") {
        await rec.tapXY(step.x, step.y, step.label);
      } else if (step.type === "drag") {
        await rec.drag(step.fromX, step.fromY, step.toX, step.toY, step.frames, step.label);
      } else {
        throw new Error(`Unknown step type: ${step.type}`);
      }
    }
    await rec.end();
  } finally {
    if (session.errors.length) {
      console.warn("Page errors:", session.errors.slice(0, 10));
    }
    await session.browser.close();
  }
})();
