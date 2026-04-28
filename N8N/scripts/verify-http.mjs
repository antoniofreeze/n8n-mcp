#!/usr/bin/env node
const endpoint = process.env.MCP_ENDPOINT || process.argv[2] || "http://127.0.0.1:3000/mcp";
const token = process.env.MCP_SERVER_BEARER_TOKEN || "";

const headers = {
  "Content-Type": "application/json",
  Accept: "application/json, text/event-stream",
};

if (token) headers.Authorization = `Bearer ${token}`;

async function post(body, extraHeaders = {}) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { ...headers, ...extraHeaders },
    body: JSON.stringify(body),
  });

  const text = await response.text();
  let json;
  try {
    json = text ? JSON.parse(text) : undefined;
  } catch {
    json = text;
  }

  return { response, json };
}

const initialize = await post({
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "n8n-mcp-verify", version: "1.0.0" },
  },
});

if (!initialize.response.ok) {
  console.error("Initialize failed:", initialize.response.status, initialize.json);
  process.exit(1);
}

const sessionId = initialize.response.headers.get("mcp-session-id");
if (!sessionId) {
  console.error("Missing mcp-session-id response header.");
  process.exit(1);
}

await post(
  {
    jsonrpc: "2.0",
    method: "notifications/initialized",
  },
  { "mcp-session-id": sessionId },
);

const toolsList = await post(
  {
    jsonrpc: "2.0",
    id: 2,
    method: "tools/list",
  },
  { "mcp-session-id": sessionId },
);

if (!toolsList.response.ok) {
  console.error("tools/list failed:", toolsList.response.status, toolsList.json);
  process.exit(1);
}

const tools = toolsList.json?.result?.tools || [];
const tool = tools.find((item) => item.name === "SendToN8nWebhook");

if (!tool) {
  console.error("SendToN8nWebhook not found in tools/list.");
  console.error(JSON.stringify(toolsList.json, null, 2));
  process.exit(1);
}

console.log("OK: SendToN8nWebhook is visible in tools/list.");
console.log(JSON.stringify(tool, null, 2));
