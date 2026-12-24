import { api } from "./api.js";
import assets from "virtual:assets";
export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path === "/api/booking") return api(request, env.DB);
    const file = Object.hasOwn(assets, path) ? assets[path] : null;
    if (!file) return new Response("Not found", { status: 404 });
    const [mime, data] = file;
    const headers = {
      "content-type": mime,
      "cache-control": path.startsWith("/assets/")
        ? "public, max-age=31536000, immutable"
        : "no-cache",
    };
    if (mime === "application/zip")
      headers["content-disposition"] =
        'attachment; filename="venueverse-source.zip"';
    const raw = atob(data);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return new Response(request.method === "HEAD" ? null : bytes, { headers });
  },
};
