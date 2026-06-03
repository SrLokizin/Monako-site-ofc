import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { promises as fs } from "fs";
import path from "path";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => ((m as { default?: ServerEntry }).default ?? (m as unknown as ServerEntry)),
    );
  }
  return serverEntryPromise;
}

function brandedErrorResponse(): Response {
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isCatastrophicSsrErrorBody(body: string, responseStatus: number): boolean {
  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return false;
  }

  if (!payload || Array.isArray(payload) || typeof payload !== "object") {
    return false;
  }

  const fields = payload as Record<string, unknown>;
  const expectedKeys = new Set(["message", "status", "unhandled"]);
  if (!Object.keys(fields).every((key) => expectedKeys.has(key))) {
    return false;
  }

  return (
    fields.unhandled === true &&
    fields.message === "HTTPError" &&
    (fields.status === undefined || fields.status === responseStatus)
  );
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isCatastrophicSsrErrorBody(body, response.status)) {
    return response;
  }

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return brandedErrorResponse();
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      // Serve/redirect legacy static HTML files directly for specific routes
      try {
        const url = new URL(request.url);
        const pathname = url.pathname;

        // Map application routes to existing static HTML files in the public folder
        const staticMap: Record<string, string> = {
          '/': '/monako.html',
          '/dashboard': '/monako-dashboard.html',
          '/checkout/essential': '/Checkout-Essencial.html',
          '/checkout/pro': '/Checkout-Pro.html',
          '/checkout/premium': '/Checkout-Premium.html',
        };

        if (pathname in staticMap) {
          // Serve the static HTML file content from the public/ folder while keeping the original URL
          const rel = staticMap[pathname].replace(/^\//, "");
          const filePath = path.join(process.cwd(), "public", rel);
          try {
            const body = await fs.readFile(filePath, "utf8");
            return new Response(body, {
              status: 200,
              headers: { "content-type": "text/html; charset=utf-8" },
            });
          } catch (err) {
            // If the file cannot be read, fall back to redirect as a graceful fallback
            return Response.redirect(staticMap[pathname], 302);
          }
        }
      } catch (e) {
        // ignore URL parsing errors and continue to SSR handler
      }

      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return await normalizeCatastrophicSsrResponse(response);
    } catch (error) {
      console.error(error);
      return brandedErrorResponse();
    }
  },
};
