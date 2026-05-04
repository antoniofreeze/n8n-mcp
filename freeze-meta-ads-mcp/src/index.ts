#!/usr/bin/env node
import "dotenv/config";
import { randomUUID } from "node:crypto";
import express, { type Request, type Response } from "express";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import { loadConfig } from "./config.js";
import { createLogger } from "./logger.js";
import { GraphApiMetaMarketingClient } from "./meta/client.js";
import { createMcpServer } from "./mcp/server.js";
import { createMetaAdsOperations } from "./services/metaAdsOperations.js";

const logger = createLogger();

async function main() {
  const config = loadConfig();
  const client = new GraphApiMetaMarketingClient(config);
  const operations = createMetaAdsOperations(client, config, logger);

  if (config.mcpTransport === "stdio") {
    const server = createMcpServer(operations, config, logger);
    const transport = new StdioServerTransport();
    await server.connect(transport);
    logger.info("mcp_stdio_started");
    return;
  }

  await startHttpServer(config, operations);
}

async function startHttpServer(
  config: ReturnType<typeof loadConfig>,
  operations: ReturnType<typeof createMetaAdsOperations>,
) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "1mb" }));

  const transports: Record<string, StreamableHTTPServerTransport> = {};

  app.get("/health", (_req, res) => {
    res.json({ ok: true, service: "freeze-meta-ads-mcp" });
  });

  app.post(config.mcpHttpPath, async (req: Request, res: Response) => {
    const sessionId = req.headers["mcp-session-id"] as string | undefined;

    try {
      let transport: StreamableHTTPServerTransport;

      if (sessionId && transports[sessionId]) {
        transport = transports[sessionId];
      } else if (!sessionId && isInitializeRequest(req.body)) {
        transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: () => randomUUID(),
          onsessioninitialized: (newSessionId) => {
            transports[newSessionId] = transport;
            logger.info("mcp_session_initialized", { session_id: newSessionId });
          },
        });

        transport.onclose = () => {
          const closedSessionId = transport.sessionId;
          if (closedSessionId) {
            delete transports[closedSessionId];
            logger.info("mcp_session_closed", { session_id: closedSessionId });
          }
        };

        const server = createMcpServer(operations, config, logger);
        await server.connect(transport);
      } else {
        res.status(400).json({
          jsonrpc: "2.0",
          error: {
            code: -32000,
            message: "Bad Request: initialize first or provide a valid MCP session id",
          },
          id: null,
        });
        return;
      }

      await transport.handleRequest(req, res, req.body);
    } catch (error) {
      logger.error("mcp_http_request_failed", {
        error: error instanceof Error ? error.message : String(error),
      });
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: "2.0",
          error: {
            code: -32603,
            message: "Internal server error",
          },
          id: null,
        });
      }
    }
  });

  app.get(config.mcpHttpPath, async (req: Request, res: Response) => {
    const sessionId = req.headers["mcp-session-id"] as string | undefined;
    if (!sessionId || !transports[sessionId]) {
      res.status(400).send("Invalid or missing MCP session id");
      return;
    }

    await transports[sessionId].handleRequest(req, res);
  });

  app.delete(config.mcpHttpPath, async (req: Request, res: Response) => {
    const sessionId = req.headers["mcp-session-id"] as string | undefined;
    if (!sessionId || !transports[sessionId]) {
      res.status(400).send("Invalid or missing MCP session id");
      return;
    }

    await transports[sessionId].handleRequest(req, res);
  });

  const httpServer = app.listen(config.mcpPort, config.mcpHost, () => {
    logger.info("mcp_http_started", {
      host: config.mcpHost,
      port: config.mcpPort,
      endpoint: config.mcpHttpPath,
    });
  });

  const shutdown = async () => {
    logger.info("mcp_shutdown_started");
    for (const [sessionId, transport] of Object.entries(transports)) {
      try {
        await transport.close();
        delete transports[sessionId];
      } catch (error) {
        logger.error("mcp_transport_close_failed", {
          session_id: sessionId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
    httpServer.close(() => {
      logger.info("mcp_shutdown_complete");
      process.exit(0);
    });
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((error) => {
  logger.error("startup_failed", {
    error: error instanceof Error ? error.message : String(error),
  });
  process.exit(1);
});
