// A small headless-Chrome driver for the Access Ahead checks, on top of the agentic-web
// repository's CDP client and launcher (tools/e2e/vendor, Apache-2.0). The launcher lets
// the browser reach loopback addresses only, so no check can reach a real site or provider.
// Only the live check (live-check.mjs) opens a path to the hosts it names, such as the
// visitor's model provider.
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { CdpClient } from "./vendor/cdp_client.mjs";
import { ChromeLauncher } from "./vendor/chrome_launcher.mjs";

const WINDOWS_BROWSERS = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
];

/**
 * The launcher, with a path opened to a few named hosts besides loopback: they skip the
 * closed proxy and resolve normally. Every other host still fails.
 */
class HostsLauncher extends ChromeLauncher {
  constructor(binary, port, profile, logFile, hosts) {
    super(binary, port, profile, logFile);
    this.hosts = hosts;
  }

  flags() {
    return super.flags().flatMap(flag => {
      if (flag.startsWith("--host-resolver-rules=")) {
        return [`${flag}${this.hosts.map(host => `, EXCLUDE ${host}`).join("")}`];
      }
      if (flag.startsWith("--proxy-server=")) {
        return [flag, `--proxy-bypass-list=${this.hosts.join(";")}`];
      }
      return [flag];
    });
  }
}

/**
 * One headless browser with pages whose console errors are collected.
 */
export class Browser {
  constructor(launcher, client, profile) {
    this.launcher = launcher;
    this.client = client;
    this.profile = profile;
    // sessionId -> {targetId, url, problems: [], popups: []}
    this.pages = new Map();
    this.client.onEvent(message => this.receive(message));
  }

  /**
   * Start a browser.
   *
   * :param port: The DevTools port.
   * :param options: allowHosts, host names the browser may reach besides loopback.
   * :return: The browser.
   */
  static async launch(port = 9333, {allowHosts = []} = {}) {
    const binary = ChromeLauncher.locate(process.env.CHROME || null)
      || WINDOWS_BROWSERS.find(candidate => ChromeLauncher.locate(candidate));
    if (!binary) {
      throw new Error("No Chrome or Edge found. Set CHROME to its path.");
    }
    const profile = await mkdtemp(path.join(os.tmpdir(), "access-ahead-chrome-"));
    const log = path.join(profile, "chrome.log");
    const launcher = allowHosts.length ? new HostsLauncher(binary, port, profile, log, allowHosts) : new ChromeLauncher(binary, port, profile, log);
    await launcher.start();
    const client = await CdpClient.connect(port);
    await client.send("Target.setDiscoverTargets", {discover: true});
    return new Browser(launcher, client, profile);
  }

  /**
   * Record console errors, exceptions and CSP or other browser errors per page.
   *
   * :param message: A raw CDP event.
   */
  receive(message) {
    const page = this.pages.get(message.sessionId);
    if (message.method === "Target.targetCreated" && message.params.targetInfo.type === "page" && message.params.targetInfo.openerId) {
      for (const p of this.pages.values()) {
        if (p.targetId === message.params.targetInfo.openerId) {
          p.popups.push(message.params.targetInfo.targetId);
        }
      }
    }
    if (!page) {
      return;
    }
    if (message.method === "Runtime.exceptionThrown") {
      const d = message.params.exceptionDetails;
      page.problems.push(`exception: ${d.exception?.description || d.text}`);
    } else if (message.method === "Runtime.consoleAPICalled" && ["error", "warning", "assert"].includes(message.params.type)) {
      page.problems.push(`console.${message.params.type}: ${message.params.args.map(a => a.value ?? a.description ?? "").join(" ")}`);
    } else if (message.method === "Log.entryAdded" && ["error", "warning"].includes(message.params.entry.level)) {
      page.problems.push(`log.${message.params.entry.level} (${message.params.entry.source}): ${message.params.entry.text} ${message.params.entry.url || ""}`);
    }
  }

  /**
   * Attach to a target and turn on the domains the checks use.
   *
   * :param targetId: The target.
   * :return: The session id.
   */
  async attach(targetId) {
    const {sessionId} = await this.client.send("Target.attachToTarget", {targetId: targetId, flatten: true});
    this.pages.set(sessionId, {targetId: targetId, problems: [], popups: []});
    await this.client.send("Runtime.enable", {}, sessionId);
    await this.client.send("Log.enable", {}, sessionId);
    await this.client.send("Page.enable", {}, sessionId);
    return sessionId;
  }

  /**
   * Open a new page and wait for it to load.
   *
   * :param url: The address.
   * :return: The page's session id.
   */
  async open(url) {
    const {targetId} = await this.client.send("Target.createTarget", {url: "about:blank"});
    const sessionId = await this.attach(targetId);
    await this.goto(sessionId, url);
    return sessionId;
  }

  /**
   * Navigate a page and wait for its load event.
   */
  async goto(sessionId, url) {
    const loaded = this.waitFor(sessionId, "Page.loadEventFired", 20000);
    await this.client.send("Page.navigate", {url: url}, sessionId);
    await loaded;
  }

  /**
   * Wait for one event on a page.
   */
  waitFor(sessionId, method, timeoutMs) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.client.offEvent(handler);
        reject(new Error(`Timed out waiting for ${method}`));
      }, timeoutMs);
      const handler = message => {
        if (message.sessionId === sessionId && message.method === method) {
          clearTimeout(timer);
          this.client.offEvent(handler);
          resolve(message.params);
        }
      };
      this.client.onEvent(handler);
    });
  }

  /**
   * Evaluate a script in a page and return its value.
   */
  evaluate(sessionId, expression) {
    return this.client.evaluate(sessionId, expression);
  }

  /**
   * Evaluate a script as if the visitor clicked: it counts as a user gesture, so a
   * window.open it causes is not blocked as a popup.
   */
  async gesture(sessionId, expression) {
    const result = await this.client.send("Runtime.evaluate", {
      expression: expression, returnByValue: true, awaitPromise: true, userGesture: true,
    }, sessionId);
    if (result.exceptionDetails) {
      throw new Error(`Page script failed: ${result.exceptionDetails.exception?.description || result.exceptionDetails.text}`);
    }
    return result.result.value;
  }

  /**
   * Poll a script until it returns a truthy value.
   *
   * :return: The value.
   * :raises Error: When it stays falsy until the timeout.
   */
  async until(sessionId, expression, timeoutMs = 15000, what = expression) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      try {
        const value = await this.evaluate(sessionId, expression);
        if (value) {
          return value;
        }
      } catch {
        // The page may be navigating; try again.
      }
      await CdpClient.sleep(150);
    }
    throw new Error(`Timed out waiting for: ${what}`);
  }

  /**
   * Save a screenshot of the whole page.
   *
   * :param sessionId: The page.
   * :param file: The PNG path.
   * :param width: The viewport width.
   */
  async screenshot(sessionId, file, width = 1280) {
    // A tab behind another one is not painted, and its screenshot never comes.
    await this.client.send("Page.bringToFront", {}, sessionId);
    const metrics = await this.client.send("Page.getLayoutMetrics", {}, sessionId);
    const height = Math.min(16000, Math.ceil(metrics.cssContentSize.height));
    await this.client.send("Emulation.setDeviceMetricsOverride", {width: width, height: height, deviceScaleFactor: 1, mobile: width < 700}, sessionId);
    const shot = await this.client.send("Page.captureScreenshot", {format: "png", captureBeyondViewport: true}, sessionId);
    await this.client.send("Emulation.clearDeviceMetricsOverride", {}, sessionId);
    await writeFile(file, Buffer.from(shot.data, "base64"));
  }

  /**
   * Give the problems recorded for a page.
   */
  problems(sessionId) {
    return this.pages.get(sessionId)?.problems || [];
  }

  /**
   * Stop the browser and delete its profile.
   */
  async close() {
    try {
      this.client.close();
    } catch {
      // Already closed.
    }
    await this.launcher.stop();
    await rm(this.profile, {recursive: true, force: true}).catch(() => {});
  }
}
