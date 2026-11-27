interface WorkerService {
  fetch(request: Request): Promise<Response>;
}

interface Env {
  ASSETS: WorkerService;
  BACKEND: WorkerService;
}

const LEGACY_BACKEND_ORIGIN = "https://gooby-market.nncdecdgc.workers.dev";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path.startsWith("/api/") || path.startsWith("/media/")) {
      const browserOrigin = request.headers.get("Origin");

      // Accept only same-origin browser mutations, then translate the trusted
      // origin for the existing backend's APP_ORIGIN secret. No secret values
      // are copied to the new public Worker.
      if (browserOrigin && browserOrigin !== url.origin) {
        return new Response(JSON.stringify({ error: "Geçersiz istek kaynağı." }), {
          status: 403,
          headers: { "Content-Type": "application/json; charset=utf-8" },
        });
      }

      const headers = new Headers(request.headers);
      if (browserOrigin) headers.set("Origin", LEGACY_BACKEND_ORIGIN);
      return env.BACKEND.fetch(new Request(request, { headers }));
    }

    return env.ASSETS.fetch(request);
  },
};
