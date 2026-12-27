// Shared by look.mjs and check.mjs.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import { chromium } from "playwright";

const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".avif": "image/avif", ".gif": "image/gif", ".ico": "image/x-icon", ".woff": "font/woff", ".woff2": "font/woff2", ".mp4": "video/mp4", ".webm": "video/webm", ".mp3": "audio/mpeg", ".txt": "text/plain", ".xml": "application/xml" };

// Serves a folder on this computer only. Hidden files and folders are never served.
export async function serve(folder) {
  const root = resolve(folder);
  const server = createServer(async (req, res) => {
    try {
      const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
      let file = resolve(join(root, path));
      if ((file !== root && !file.startsWith(root + sep)) || path.split("/").some((p) => p.startsWith("."))) throw 0;
      if ((await stat(file)).isDirectory()) file = join(file, "index.html");
      const body = await readFile(file);
      res.writeHead(200, { "content-type": (TYPES[extname(file).toLowerCase()] || "application/octet-stream") + (/\.(html|css|m?js|json|svg|txt|xml)$/i.test(file) ? "; charset=utf-8" : "") }).end(body);
    } catch { res.writeHead(404, { "content-type": "text/plain" }).end("Not found"); }
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() };
}

// Uses an installed browser, so nothing extra is downloaded.
const PATHS = {
  msedge: ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge", "/usr/bin/microsoft-edge"],
  chrome: ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome"],
};
export function browserPath() {
  for (const list of Object.values(PATHS)) for (const p of list) if (existsSync(p)) return p;
  throw new Error("Install Microsoft Edge or Google Chrome first.");
}
export const launch = () => chromium.launch({ executablePath: browserPath(), headless: true });

export function args(argv = process.argv.slice(2)) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith("--")) out._.push(argv[i]);
    else out[argv[i].slice(2)] = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : true;
  }
  return out;
}
export const isUrl = (s) => /^https?:\/\//i.test(s);
