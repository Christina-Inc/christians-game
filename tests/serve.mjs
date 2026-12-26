// Tiny static file server for ../public, so agents and tests can play the game
// locally exactly as Vercel serves it. Usage: node serve.mjs [port] (default 4173).
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const publicDir = fileURLToPath(new URL("../public/", import.meta.url));
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webmanifest": "application/manifest+json",
  ".json": "application/json",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
};

/**
 * Serves `root` (default ../public/, must end in a slash) on `port`. Tests can
 * pass `before(req)`, awaited before each request is answered.
 */
export function serve(port = 4173, root = publicDir, before = null) {
  const server = createServer(async (req, res) => {
    await before?.(req);
    let path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname));
    if (path.endsWith("/")) path += "index.html";
    const file = join(root, path);
    if (!file.startsWith(root)) {
      res.writeHead(403).end();
      return;
    }
    try {
      const type = types[extname(file)] ?? "application/octet-stream";
      // Like Vercel, an ETag that changes when the file does (engine/offline.js compares them).
      const { size, mtimeMs } = await stat(file);
      const etag = `"${size}-${Math.floor(mtimeMs)}"`;
      const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
      if (range) {
        // Byte ranges: iPad Safari needs them to stream audio and video.
        const start = range[1] ? Number(range[1]) : size - Number(range[2]);
        const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
        res.writeHead(206, { "content-type": type, "content-range": `bytes ${start}-${end}/${size}`,
          "content-length": end - start + 1, "accept-ranges": "bytes", "cache-control": "no-store", etag });
        createReadStream(file, { start, end }).pipe(res);
        return;
      }
      const headers = { "content-type": type, "content-length": size, "accept-ranges": "bytes", "cache-control": "no-store", etag };
      if (req.method === "HEAD") {
        res.writeHead(200, headers).end();
        return;
      }
      const body = await readFile(file);
      res.writeHead(200, headers);
      res.end(body);
    } catch {
      res.writeHead(404).end("not found");
    }
  });
  return new Promise((resolve) => server.listen(port, "0.0.0.0", () => resolve(server)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2] ?? 4173);
  await serve(port);
  console.log(`Serving public/ on http://localhost:${port}`);
}
