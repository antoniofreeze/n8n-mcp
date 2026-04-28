#!/usr/bin/env node
import { randomUUID } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";

const SERVER_NAME = "N8N";
const SERVER_VERSION = "1.0.0";
const TOOL_NAME = "SendToN8nWebhook";
const DEFAULT_WEBHOOK_URL = "https://tonyfreeze.app.n8n.cloud/webhook-test/create-post";
const MAX_HTTP_BODY_BYTES = 1024 * 1024;

const FIELD_NAMES = ["tema", "piattaforma", "tono", "cta", "caption", "fileName"] as const;
type FieldName = (typeof FIELD_NAMES)[number];
type ToolPayload = Record<FieldName, string>;

type WebhookResult = {
  success: boolean;
  status: number;
  message: string;
  responseBody?: unknown;
};

class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const nonEmptyString = z.string().trim().min(1);

const sendInputSchema = {
  tema: nonEmptyString.describe("Tema del contenuto o del post."),
  piattaforma: nonEmptyString.describe("Piattaforma di destinazione, per esempio Instagram, Facebook, LinkedIn."),
  tono: nonEmptyString.describe("Tono di voce richiesto per il contenuto."),
  cta: nonEmptyString.describe("Call to action finale."),
  caption: nonEmptyString.describe("Caption finale approvata dall'utente."),
  fileName: nonEmptyString.describe("Nome file collegato al post."),
};

const sendOutputSchema = {
  success: z.boolean(),
  status: z.number(),
  message: z.string(),
  responseBody: z.unknown().optional(),
};

function getWebhookUrl(): string {
  return process.env.N8N_WEBHOOK_URL?.trim() || DEFAULT_WEBHOOK_URL;
}

function getHttpPath(): string {
  const path = process.env.MCP_HTTP_PATH?.trim() || "/mcp";
  return path.startsWith("/") ? path : `/${path}`;
}

function getWebhookTimeoutMs(): number {
  const raw = process.env.WEBHOOK_TIMEOUT_MS;
  if (!raw) return 20_000;

  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 20_000;
}

function log(level: "info" | "error", event: string, data: Record<string, unknown> = {}): void {
  process.stderr.write(
    `${JSON.stringify({
      level,
      time: new Date().toISOString(),
      event,
      ...data,
    })}\n`,
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function buildResult(
  success: boolean,
  status: number,
  message: string,
  responseBody?: unknown,
): WebhookResult {
  const result: WebhookResult = { success, status, message };
  if (responseBody !== undefined) result.responseBody = responseBody;
  return result;
}

function validatePayload(input: unknown): { ok: true; payload: ToolPayload } | { ok: false; result: WebhookResult } {
  if (!isRecord(input)) {
    return {
      ok: false,
      result: buildResult(false, 400, "Input non valido: il payload deve essere un oggetto JSON."),
    };
  }

  const invalidFields = FIELD_NAMES.filter((field) => {
    const value = input[field];
    return typeof value !== "string" || value.trim().length === 0;
  });

  if (invalidFields.length > 0) {
    return {
      ok: false,
      result: buildResult(
        false,
        400,
        `Input non valido: campi mancanti, vuoti o non stringa: ${invalidFields.join(", ")}.`,
      ),
    };
  }

  return {
    ok: true,
    payload: {
      tema: input.tema as string,
      piattaforma: input.piattaforma as string,
      tono: input.tono as string,
      cta: input.cta as string,
      caption: input.caption as string,
      fileName: input.fileName as string,
    },
  };
}

async function readResponseBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return undefined;

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function getWebhookHost(): string {
  try {
    return new URL(getWebhookUrl()).host;
  } catch {
    return "invalid-url";
  }
}

async function postToWebhook(payload: ToolPayload): Promise<WebhookResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), getWebhookTimeoutMs());
  const outboundBearerToken = process.env.N8N_BEARER_TOKEN?.trim();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  if (outboundBearerToken) headers.Authorization = `Bearer ${outboundBearerToken}`;

  log("info", "n8n_webhook_request", {
    tool: TOOL_NAME,
    webhookHost: getWebhookHost(),
    fields: FIELD_NAMES,
    hasOutboundBearerToken: Boolean(outboundBearerToken),
  });

  try {
    const response = await fetch(getWebhookUrl(), {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const responseBody = await readResponseBody(response);

    log("info", "n8n_webhook_response", {
      tool: TOOL_NAME,
      webhookHost: getWebhookHost(),
      status: response.status,
      ok: response.ok,
      hasResponseBody: responseBody !== undefined,
    });

    if (!response.ok) {
      return buildResult(false, response.status, `Webhook n8n ha risposto con status ${response.status}.`, responseBody);
    }

    return buildResult(true, response.status, "Webhook n8n chiamato correttamente.", responseBody);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    log("error", "n8n_webhook_unreachable", {
      tool: TOOL_NAME,
      webhookHost: getWebhookHost(),
      message,
    });
    return buildResult(false, 0, `Webhook n8n non raggiungibile: ${message}`);
  } finally {
    clearTimeout(timeout);
  }
}

async function sendToN8nWebhook(input: unknown): Promise<WebhookResult> {
  const validation = validatePayload(input);
  if (!validation.ok) {
    log("error", "tool_validation_failed", {
      tool: TOOL_NAME,
      status: validation.result.status,
      message: validation.result.message,
    });
    return validation.result;
  }

  return postToWebhook(validation.payload);
}

function createMcpServer(): McpServer {
  const server = new McpServer(
    {
      name: SERVER_NAME,
      version: SERVER_VERSION,
    },
    {
      instructions:
        "Raccogli i dati del post, mostra un riepilogo all'utente e chiama SendToN8nWebhook solo dopo conferma esplicita.",
    },
  );

  server.registerTool(
    TOOL_NAME,
    {
      title: "Send to n8n Webhook",
      description:
        "Invia a n8n i dati finali di un post. Usare solo dopo conferma esplicita dell'utente.",
      inputSchema: sendInputSchema,
      outputSchema: sendOutputSchema,
      annotations: {
        title: "Send to n8n Webhook",
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
    },
    async (input) => {
      const output = await sendToN8nWebhook(input);

      return {
        content: [{ type: "text", text: JSON.stringify(output) }],
        structuredContent: output,
        isError: !output.success,
      };
    },
  );

  log("info", "tool_registered", {
    server: SERVER_NAME,
    tool: TOOL_NAME,
    requiredFields: FIELD_NAMES,
  });

  return server;
}

function isInitializeRequestLike(value: unknown): boolean {
  return isRecord(value) && value.jsonrpc === "2.0" && value.method === "initialize";
}

function setCorsHeaders(response: ServerResponse): void {
  response.setHeader("Access-Control-Allow-Origin", "*");
  response.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  response.setHeader(
    "Access-Control-Allow-Headers",
    "content-type, authorization, mcp-session-id, mcp-protocol-version, accept",
  );
  response.setHeader("Access-Control-Expose-Headers", "mcp-session-id");
}

function sendJson(response: ServerResponse, status: number, body: unknown): void {
  setCorsHeaders(response);
  response.statusCode = status;
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.end(JSON.stringify(body));
}

function isHttpAuthorized(request: IncomingMessage): boolean {
  const token = process.env.MCP_SERVER_BEARER_TOKEN?.trim();
  if (!token) return true;
  return request.headers.authorization === `Bearer ${token}`;
}

async function readHttpJson(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buffer.length;
    if (totalBytes > MAX_HTTP_BODY_BYTES) throw new HttpError(413, "Request body too large");
    chunks.push(buffer);
  }

  const rawBody = Buffer.concat(chunks).toString("utf8");
  if (!rawBody.trim()) throw new HttpError(400, "Request body is required");

  try {
    return JSON.parse(rawBody);
  } catch (error) {
    throw new HttpError(400, `Invalid JSON body: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function startStdio(): Promise<void> {
  const server = createMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  log("info", "mcp_server_started", {
    name: SERVER_NAME,
    transport: "stdio",
  });
}

async function startHttp(): Promise<void> {
  const host = process.env.HOST?.trim() || "127.0.0.1";
  const port = Number(process.env.PORT || 3000);
  const path = getHttpPath();
  const transports = new Map<string, StreamableHTTPServerTransport>();

  if (!Number.isInteger(port) || port <= 0 || port > 65_535) {
    log("error", "invalid_port", {
      port: process.env.PORT,
      message: "PORT deve essere un numero intero tra 1 e 65535.",
    });
    process.exit(1);
  }

  const httpServer = createServer((request, response) => {
    void (async () => {
      setCorsHeaders(response);
      const requestUrl = new URL(request.url || "/", `http://${request.headers.host || host}`);

      if (request.method === "OPTIONS") {
        response.statusCode = 204;
        response.end();
        return;
      }

      if (requestUrl.pathname === "/health") {
        sendJson(response, 200, {
          ok: true,
          name: SERVER_NAME,
          version: SERVER_VERSION,
          transport: "http",
          tools: [TOOL_NAME],
        });
        return;
      }

      if (requestUrl.pathname !== path) {
        sendJson(response, 404, { error: "Not Found" });
        return;
      }

      if (!isHttpAuthorized(request)) {
        sendJson(response, 401, { error: "Unauthorized" });
        return;
      }

      const sessionId = request.headers["mcp-session-id"];
      const normalizedSessionId = Array.isArray(sessionId) ? sessionId[0] : sessionId;
      let transport = normalizedSessionId ? transports.get(normalizedSessionId) : undefined;
      let parsedBody: unknown | undefined;

      if (request.method === "POST") {
        parsedBody = await readHttpJson(request);

        if (!transport && isInitializeRequestLike(parsedBody)) {
          transport = new StreamableHTTPServerTransport({
            sessionIdGenerator: () => randomUUID(),
            enableJsonResponse: true,
            onsessioninitialized: (newSessionId) => {
              if (transport) transports.set(newSessionId, transport);
            },
          });

          const mcpServer = createMcpServer();
          transport.onclose = () => {
            if (transport?.sessionId) transports.delete(transport.sessionId);
          };

          await mcpServer.connect(transport);
        }
      }

      if (!transport) {
        sendJson(response, 400, {
          error: "No MCP session. Send an initialize request first, then reuse the mcp-session-id header.",
        });
        return;
      }

      await transport.handleRequest(request, response, parsedBody);
    })().catch((error) => {
      log("error", "http_request_failed", {
        message: error instanceof Error ? error.message : String(error),
      });

      if (!response.headersSent) {
        const status = error instanceof HttpError ? error.status : 500;
        sendJson(response, status, {
          error: error instanceof Error ? error.message : "Internal Server Error",
        });
      } else {
        response.end();
      }
    });
  });

  httpServer.on("error", (error: NodeJS.ErrnoException) => {
    log("error", "http_server_failed", {
      host,
      port,
      code: error.code,
      message: error.message,
    });
    process.exit(1);
  });

  httpServer.listen(port, host, () => {
    log("info", "mcp_server_started", {
      name: SERVER_NAME,
      transport: "http",
      url: `http://${host}:${port}${path}`,
      health: `http://${host}:${port}/health`,
      inboundBearerRequired: Boolean(process.env.MCP_SERVER_BEARER_TOKEN?.trim()),
    });
  });
}

const requestedTransport =
  process.argv.includes("--http")
    ? "http"
    : process.argv.includes("--stdio")
      ? "stdio"
      : (process.env.MCP_TRANSPORT?.trim() || "stdio");

if (requestedTransport === "http") {
  await startHttp();
} else if (requestedTransport === "stdio") {
  await startStdio();
} else {
  log("error", "invalid_transport", {
    requestedTransport,
    allowed: ["stdio", "http"],
  });
  process.exit(1);
}
