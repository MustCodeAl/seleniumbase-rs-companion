// "What this page sees." `probePage` runs in the PAGE's own world (the
// background passes it to scripting.executeScript with world: "MAIN"), because
// the point is what the page's scripts see, including anything a stealth layer or
// an automation framework changed. It is serialised as source text, so it must
// be one self-contained function: no imports, no helpers outside it.
//
// It never throws: each probe is wrapped, and a failed one is null. It reads
// only values a page can read without asking the person (no camera, microphone
// or location prompt, no device labels).

import type {
  PageProbe,
  ProbeHeadless,
  ProbeHighEntropy,
  ProbeNavigator,
  ProbeUserAgentData,
  ProbeWebGl,
} from "../shared/fingerprint/fingerprint.ts";

/** Members of `navigator` that only some browsers have, and lib.dom does not declare. */
interface NavigatorExtras {
  deviceMemory?: number;
  oscpu?: string;
  buildID?: string;
  userAgentData?: {
    brands: readonly { brand: string; version: string }[];
    mobile: boolean;
    platform: string;
    getHighEntropyValues(hints: string[]): Promise<ProbeHighEntropy>;
  };
}

/** What `probePage` returns: a page probe that always has the navigator and the headless verdict. */
export type ProbeReport = PageProbe & { navigator: ProbeNavigator; headless: ProbeHeadless };

export async function probePage(): Promise<ProbeReport> {
  function safe<T>(read: () => T): Exclude<T, undefined> | null;
  function safe<T>(read: () => T, fallback: Exclude<T, undefined>): Exclude<T, undefined>;
  function safe<T>(read: () => T, fallback: Exclude<T, undefined> | null = null): Exclude<T, undefined> | null {
    try {
      const val = read();
      return val === undefined ? fallback : (val as Exclude<T, undefined>);
    } catch { return fallback; }
  }
  const asafe = async <T>(read: () => Promise<T>): Promise<Exclude<T, undefined> | null> => {
    try {
      const val = await read();
      return val === undefined ? null : (val as Exclude<T, undefined>);
    } catch { return null; }
  };
  const within = <T>(promise: Promise<T>, ms: number): Promise<T | null> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), ms); });
    return Promise.race([promise, timeout]).finally(() => { if (timer !== undefined) clearTimeout(timer); });
  };
  const nav = navigator as Navigator & NavigatorExtras;

  const navigatorInfo: ProbeNavigator = {
    webdriver: safe(() => nav.webdriver), userAgent: safe(() => nav.userAgent), language: safe(() => nav.language),
    languages: safe(() => Array.from(nav.languages)), platform: safe(() => nav.platform), vendor: safe(() => nav.vendor),
    productSub: safe(() => nav.productSub), appVersion: safe(() => nav.appVersion),
    hardwareConcurrency: safe(() => nav.hardwareConcurrency), deviceMemory: safe(() => nav.deviceMemory),
    maxTouchPoints: safe(() => nav.maxTouchPoints), cookieEnabled: safe(() => nav.cookieEnabled),
    doNotTrack: safe(() => nav.doNotTrack), pdfViewerEnabled: safe(() => nav.pdfViewerEnabled),
    pluginsCount: safe(() => nav.plugins.length), pluginNames: safe(() => Array.from(nav.plugins, (p) => p.name).slice(0, 8)),
    mimeTypesCount: safe(() => nav.mimeTypes.length), oscpu: safe(() => nav.oscpu), buildID: safe(() => nav.buildID),
  };

  const uaHints = ["architecture", "bitness", "model", "platformVersion", "uaFullVersion", "fullVersionList", "wow64", "formFactors"];
  const userAgentDataPromise = asafe(async () => {
    const data = nav.userAgentData;
    if (!data) return null;
    const out: ProbeUserAgentData = {
      brands: Array.from(data.brands, (b) => ({ brand: b.brand, version: b.version })),
      mobile: data.mobile, platform: data.platform, high: null,
    };
    const high = await within(data.getHighEntropyValues(uaHints), 1500);
    if (high) {
      out.high = {
        architecture: high.architecture, bitness: high.bitness, model: high.model,
        platformVersion: high.platformVersion, uaFullVersion: high.uaFullVersion,
        fullVersionList: Array.isArray(high.fullVersionList) ? high.fullVersionList.map((b) => ({ brand: b.brand, version: b.version })) : undefined,
        wow64: high.wow64, formFactors: high.formFactors,
      };
    }
    return out;
  });

  const canvasInfoPromise = asafe(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 240; canvas.height = 60;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.textBaseline = "top"; ctx.font = "16px Arial";
    ctx.fillStyle = "#f60"; ctx.fillRect(10, 8, 90, 30);
    ctx.fillStyle = "#069"; ctx.fillText("seleniumbase-rs, éè ☃", 4, 14);
    ctx.strokeStyle = "rgba(102, 204, 0, 0.7)";
    ctx.beginPath(); ctx.arc(180, 30, 20, 0, Math.PI * 2); ctx.stroke();
    const data = canvas.toDataURL();
    if (globalThis.crypto && crypto.subtle && typeof crypto.subtle.digest === "function") {
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(data));
      const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
      return { hash: hex.slice(0, 32), algorithm: "sha-256" };
    }
    let hash = 0x811c9dc5;
    for (let i = 0; i < data.length; i++) hash = Math.imul(hash ^ data.charCodeAt(i), 0x01000193) >>> 0;
    return { hash: hash.toString(16).padStart(8, "0"), algorithm: "fnv1a" };
  });

  const permissionNames = ["notifications", "geolocation", "camera", "microphone", "clipboard-read", "persistent-storage"];
  const permissionsPromise: Promise<Record<string, string | null>> =
    nav.permissions && typeof nav.permissions.query === "function"
      ? Promise.all(permissionNames.map(async (name): Promise<[string, string | null]> => [
          name,
          await asafe(async () => {
            const status = await within(nav.permissions.query({ name } as PermissionDescriptor), 800);
            return status ? status.state : null;
          }),
        ])).then((entries) => Object.fromEntries(entries))
      : Promise.resolve({});
  const devicesPromise = asafe(async () => (nav.mediaDevices ? await within(nav.mediaDevices.enumerateDevices(), 1500) : null));

  const screenInfo = safe(() => ({
    width: screen.width, height: screen.height, availWidth: screen.availWidth,
    availHeight: screen.availHeight, colorDepth: screen.colorDepth, pixelDepth: screen.pixelDepth,
  }));
  const devicePixelRatio = safe(() => window.devicePixelRatio);
  const windowInfo = safe(() => ({
    innerWidth: window.innerWidth, innerHeight: window.innerHeight, outerWidth: window.outerWidth,
    outerHeight: window.outerHeight, screenX: window.screenX, screenY: window.screenY,
  }));
  const timezone = safe(() => ({
    name: Intl.DateTimeFormat().resolvedOptions().timeZone,
    offsetMinutes: new Date().getTimezoneOffset(),
    locale: Intl.DateTimeFormat().resolvedOptions().locale,
  }));

  let webglTampered = false;
  const webgl = safe((): ProbeWebGl | null => {
    const canvas = document.createElement("canvas");
    const gl = (canvas.getContext("webgl") || canvas.getContext("experimental-webgl")) as WebGLRenderingContext | null;
    if (!gl) return null;
    webglTampered = safe(() => !String(gl.getParameter).includes("[native code]"), false);
    const debug = gl.getExtension("WEBGL_debug_renderer_info");
    return {
      vendor: gl.getParameter(gl.VENDOR), renderer: gl.getParameter(gl.RENDERER), version: gl.getParameter(gl.VERSION),
      unmaskedVendor: debug ? gl.getParameter(debug.UNMASKED_VENDOR_WEBGL) : null,
      unmaskedRenderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : null,
      webgl2: Boolean(document.createElement("canvas").getContext("webgl2")),
    };
  });

  const notificationPermission = safe(() => Notification.permission);
  const [userAgentData, canvasInfo, states, devices] = await Promise.all([
    userAgentDataPromise, canvasInfoPromise, permissionsPromise, devicesPromise,
  ]);

  const counts = { audioinput: 0, audiooutput: 0, videoinput: 0 };
  if (devices) for (const device of devices) if (device.kind in counts) counts[device.kind] += 1;
  const media = devices ? counts : null;

  const ua = navigatorInfo.userAgent || "";
  const markers: string[] = [];
  if (/HeadlessChrome/.test(ua)) markers.push("ua_headless");
  if (navigatorInfo.webdriver === true) markers.push("webdriver_true");
  if (/Chrome\//.test(ua) && !safe(() => window.chrome)) markers.push("no_window_chrome");
  if (/Chrome\//.test(ua) && navigatorInfo.pluginsCount === 0) markers.push("no_plugins");
  if (Array.isArray(navigatorInfo.languages) && navigatorInfo.languages.length === 0) markers.push("no_languages");
  if (windowInfo && windowInfo.outerWidth === 0 && windowInfo.outerHeight === 0) markers.push("zero_outer_size");
  if (notificationPermission === "denied" && states.notifications === "prompt") markers.push("notification_permission_mismatch");
  const renderer = (webgl && (webgl.unmaskedRenderer || webgl.renderer)) || "";
  if (/SwiftShader|llvmpipe|Software Renderer/i.test(renderer)) markers.push("software_webgl");
  const windowPropNames = safe(() => Object.getOwnPropertyNames(window), []);
  const globals = windowPropNames.filter((k) => /^\$?cdc_|^__(webdriver|selenium|driver)|^_Selenium_IDE_Recorder$|^callPhantom$|^__nightmare$/i.test(k));
  if (globals.length > 0) markers.push("automation_globals");
  const strong = ["ua_headless", "webdriver_true", "zero_outer_size", "notification_permission_mismatch", "automation_globals"];

  const cdpWindow = windowPropNames.filter((k) => /^(\$|_)?[cC][dD][cC]_/i.test(k) || /^__(webdriver|selenium|driver)/i.test(k));
  const cdpDoc = safe(() => (typeof document !== "undefined" ? Object.getOwnPropertyNames(document).filter((k) => /^(\$|_)?[cC][dD][cC]_/i.test(k)) : []), []) || [];
  const cdpRuntime = safe(() => ["__webdriver_evaluate", "__selenium_evaluate", "__webdriver_script_function", "__fxdriver_unwrapped"].filter((k) => Reflect.get(window, k) !== undefined), []) || [];

  const drawSample = (): string | null => {
    const c = document.createElement("canvas");
    c.width = 80; c.height = 30;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.textBaseline = "top"; ctx.font = "14px Arial"; ctx.fillText("test", 2, 2);
    return c.toDataURL();
  };
  const canvasDiag = safe(() => {
    const d1 = drawSample();
    const d2 = drawSample();
    if (d1 === null || d2 === null) return { noiseDetected: false, isTampered: false };
    const isTampered = typeof HTMLCanvasElement !== "undefined" && typeof CanvasRenderingContext2D !== "undefined" &&
      (!String(HTMLCanvasElement.prototype.toDataURL).includes("[native code]") || !String(CanvasRenderingContext2D.prototype.getImageData).includes("[native code]"));
    return { noiseDetected: d1 !== d2, isTampered, hash1: d1.slice(0, 32), hash2: d2.slice(0, 32) };
  }, { noiseDetected: false, isTampered: false }) ?? { noiseDetected: false, isTampered: false };

  const turnstileIframes = safe(() => (typeof document !== "undefined" ? document.querySelectorAll('iframe[src*="challenges.cloudflare.com"]').length : 0), 0) ?? 0;
  const turnstileWidgets = safe(() => (typeof document !== "undefined" ? [".cf-turnstile", "[name='cf-turnstile-response']", "[data-turnstile]"].filter((s) => document.querySelector(s) !== null) : []), []) || [];
  const turnstileApi = safe(() => Reflect.get(window, "turnstile") !== undefined || Reflect.get(window, "_cf_chl_opt") !== undefined, false) ?? false;

  const pageScripts = safe(() => (typeof document !== "undefined" ? Array.from(document.querySelectorAll("script")).slice(0, 50).map((s) => s.src || (s.textContent ? s.textContent.slice(0, 4096) : "")) : []), []) || [];
  const pageIframes = safe(() => (typeof document !== "undefined" ? Array.from(document.querySelectorAll("iframe")).slice(0, 20).map((f) => f.src || "") : []), []) || [];

  const antiBot = {
    webdriver: {
      flag: safe(() => nav.webdriver),
      overridden: safe(() => { const p = Object.getPrototypeOf(nav); return p !== null && Object.getOwnPropertyDescriptor(p, "webdriver") !== undefined; }, false) ?? false,
      nativeGetter: safe(() => { const p = Object.getPrototypeOf(nav); const d = p !== null ? Object.getOwnPropertyDescriptor(p, "webdriver") : undefined; return d?.get ? String(d.get).includes("[native code]") : true; }, true) ?? true,
    },
    cdpFlags: { windowFlags: cdpWindow, documentFlags: cdpDoc, runtimeArtifacts: cdpRuntime },
    webgl: {
      vendor: webgl ? (webgl.vendor ?? null) : null, renderer: webgl ? (webgl.renderer ?? null) : null,
      unmaskedVendor: webgl ? (webgl.unmaskedVendor ?? null) : null, unmaskedRenderer: webgl ? (webgl.unmaskedRenderer ?? null) : null,
      isSoftware: Boolean(renderer && /SwiftShader|llvmpipe|Software Renderer|Mesa/i.test(renderer)), isTampered: webglTampered,
    },
    canvas: canvasDiag,
    turnstile: { detected: turnstileIframes > 0 || turnstileWidgets.length > 0 || turnstileApi, iframes: turnstileIframes, widgetSelectors: turnstileWidgets, apiPresent: turnstileApi },
    pageSignals: {
      cookies: safe(() => (typeof document !== "undefined" ? document.cookie : ""), "") ?? "",
      scripts: pageScripts, iframes: pageIframes,
      htmlSnippet: safe(() => (typeof document !== "undefined" && document.documentElement ? document.documentElement.outerHTML.slice(0, 100_000) : ""), "") ?? "",
    },
  };

  return {
    navigator: navigatorInfo, userAgentData, screen: screenInfo, devicePixelRatio, window: windowInfo, timezone,
    webgl, canvas: canvasInfo, permissions: states, notificationPermission, media,
    headless: { markers, likely: markers.some((m) => strong.includes(m)) }, antiBot,
    url: safe(() => location.href),
    secureContext: safe(() => window.isSecureContext),
    userAgentDataPresent: safe(() => nav.userAgentData !== undefined),
  };
}
