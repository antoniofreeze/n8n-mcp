import { z } from "zod";
import { adAccountIdSchema } from "./validation.js";

const envSchema = z.object({
  META_APP_ID: z.string().trim().min(1),
  META_APP_SECRET: z.string().trim().min(1),
  META_ACCESS_TOKEN: z.string().trim().min(1),
  META_API_VERSION: z.string().trim().regex(/^v\d+\.\d+$/, "Use a version like v21.0"),
  DEFAULT_AD_ACCOUNT_ID: adAccountIdSchema,
  MAX_DAILY_BUDGET_EUR: z.coerce.number().positive().default(100),
  MCP_TRANSPORT: z.enum(["http", "stdio"]).default("http"),
  MCP_PORT: z.coerce.number().int().min(1).max(65535).optional(),
  PORT: z.coerce.number().int().min(1).max(65535).optional(),
  MCP_HOST: z.string().trim().min(1).default("127.0.0.1"),
  MCP_HTTP_PATH: z
    .string()
    .trim()
    .regex(/^\/[A-Za-z0-9/_-]*$/, "MCP_HTTP_PATH must start with / and contain only letters, numbers, /, _ or -")
    .default("/mcp"),
});

export type RuntimeConfig = {
  metaAppId: string;
  metaAppSecret: string;
  metaAccessToken: string;
  metaApiVersion: string;
  defaultAdAccountId: string;
  maxDailyBudgetEur: number;
  mcpTransport: "http" | "stdio";
  mcpPort: number;
  mcpHost: string;
  mcpHttpPath: string;
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): RuntimeConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ");
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  return {
    metaAppId: parsed.data.META_APP_ID,
    metaAppSecret: parsed.data.META_APP_SECRET,
    metaAccessToken: parsed.data.META_ACCESS_TOKEN,
    metaApiVersion: parsed.data.META_API_VERSION,
    defaultAdAccountId: parsed.data.DEFAULT_AD_ACCOUNT_ID,
    maxDailyBudgetEur: parsed.data.MAX_DAILY_BUDGET_EUR,
    mcpTransport: parsed.data.MCP_TRANSPORT,
    mcpPort: parsed.data.MCP_PORT ?? parsed.data.PORT ?? 3000,
    mcpHost: parsed.data.MCP_HOST,
    mcpHttpPath: parsed.data.MCP_HTTP_PATH,
  };
}
