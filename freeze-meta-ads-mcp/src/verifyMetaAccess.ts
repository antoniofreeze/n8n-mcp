#!/usr/bin/env node
import "dotenv/config";
import { loadConfig } from "./config.js";
import { createLogger, sanitize } from "./logger.js";
import { GraphApiMetaMarketingClient, MetaApiError } from "./meta/client.js";

const logger = createLogger("freeze-meta-ads-mcp-verify");

async function main() {
  const config = loadConfig();
  const client = new GraphApiMetaMarketingClient(config);
  const accounts = await client.listAdAccounts();

  const summary = accounts.map((account) => ({
    id: account.id,
    account_id: account.account_id,
    name: account.name,
    currency: account.currency,
    account_status: account.account_status,
    business: account.business,
    timezone_name: account.timezone_name,
  }));

  process.stdout.write(`${JSON.stringify({ ok: true, count: summary.length, accounts: summary }, null, 2)}\n`);
}

main().catch((error) => {
  if (error instanceof MetaApiError) {
    logger.error("meta_access_verification_failed", {
      status: error.status,
      response: sanitize(error.response),
    });
    process.stderr.write(
      `${JSON.stringify(
        {
          ok: false,
          error: "Meta API rejected the configured token or account access.",
          status: error.status,
          response: sanitize(error.response),
        },
        null,
        2,
      )}\n`,
    );
    process.exit(1);
  }

  logger.error("meta_access_verification_failed", {
    error: error instanceof Error ? error.message : String(error),
  });
  process.stderr.write(
    `${JSON.stringify(
      {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      },
      null,
      2,
    )}\n`,
  );
  process.exit(1);
});
