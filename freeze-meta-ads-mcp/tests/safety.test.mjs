import test from "node:test";
import assert from "node:assert/strict";
import { createAdsetInputSchema } from "../dist/validation.js";
import { META_ACTIVE_STATUS, META_PAUSED_STATUS } from "../dist/constants.js";
import { createMetaAdsOperations } from "../dist/services/metaAdsOperations.js";

const config = {
  metaAppId: "app",
  metaAppSecret: "secret",
  metaAccessToken: "token",
  metaApiVersion: "v21.0",
  defaultAdAccountId: "act_123",
  maxDailyBudgetEur: 50,
  mcpTransport: "http",
  mcpPort: 3000,
  mcpHost: "127.0.0.1",
};

const logger = {
  debug() {},
  info() {},
  warn() {},
  error() {},
  writeAction() {},
};

function baseAdset(overrides = {}) {
  return {
    campaign_id: "111",
    ad_account_id: "act_123",
    name: "Safe ad set",
    daily_budget_eur: 25,
    start_time: "2026-06-01T09:00:00.000Z",
    end_time: "2026-06-10T09:00:00.000Z",
    billing_event: "IMPRESSIONS",
    optimization_goal: "LEAD_GENERATION",
    targeting: {
      age_min: 18,
      age_max: 55,
      geo_locations: {
        countries: ["IT"],
      },
    },
    ...overrides,
  };
}

test("blocks ad set budgets above MAX_DAILY_BUDGET_EUR", () => {
  const result = createAdsetInputSchema(50).safeParse(baseAdset({ daily_budget_eur: 50.01 }));

  assert.equal(result.success, false);
  assert.match(JSON.stringify(result.error.issues), /daily_budget_eur/);
});

test("create_campaign_draft defaults to dry_run and keeps status PAUSED", async () => {
  let createCampaignCalls = 0;
  const client = {
    async listAdAccounts() { return []; },
    async listBusinesses() { return []; },
    async listPages() { return []; },
    async listAdImages() { return []; },
    async listInstagramMedia() { return []; },
    async getCampaigns() { return []; },
    async getInsights() { return []; },
    async createCampaign() {
      createCampaignCalls += 1;
      return { id: "999" };
    },
    async createAdSet() { return { id: "999" }; },
    async createCreative() { return { id: "999" }; },
    async createAd() { return { id: "999" }; },
    async getObjectStatus(id) { return { id, status: META_PAUSED_STATUS }; },
    async updateObjectStatus(id, status) { return { id, status }; },
  };
  const operations = createMetaAdsOperations(client, config, logger);

  const result = await operations.createCampaignDraft({
    ad_account_id: "act_123",
    name: "Lead gen draft",
    objective: "OUTCOME_LEADS",
    special_ad_categories: [],
  });

  assert.equal(result.dry_run, true);
  assert.equal(result.payload_preview.status, META_PAUSED_STATUS);
  assert.equal(createCampaignCalls, 0);
});

test("publish_campaign rejects calls without confirm true", async () => {
  let updateCalls = 0;
  const client = {
    async listAdAccounts() { return []; },
    async listBusinesses() { return []; },
    async listPages() { return []; },
    async listAdImages() { return []; },
    async listInstagramMedia() { return []; },
    async getCampaigns() { return []; },
    async getInsights() { return []; },
    async createCampaign() { return { id: "999" }; },
    async createAdSet() { return { id: "999" }; },
    async createCreative() { return { id: "999" }; },
    async createAd() { return { id: "999" }; },
    async getObjectStatus(id) { return { id, status: META_PAUSED_STATUS }; },
    async updateObjectStatus(id, status) {
      updateCalls += 1;
      return { id, status };
    },
  };
  const operations = createMetaAdsOperations(client, config, logger);

  await assert.rejects(
    () => operations.publishCampaign({ campaign_id: "1", adset_id: "2", ad_id: "3", confirm: false }),
    /confirm: true/,
  );
  assert.equal(updateCalls, 0);
});

test("publish_campaign defaults to dry_run even with confirm true", async () => {
  let updateCalls = 0;
  const client = {
    async listAdAccounts() { return []; },
    async listBusinesses() { return []; },
    async listPages() { return []; },
    async listAdImages() { return []; },
    async listInstagramMedia() { return []; },
    async getCampaigns() { return []; },
    async getInsights() { return []; },
    async createCampaign() { return { id: "999" }; },
    async createAdSet() { return { id: "999" }; },
    async createCreative() { return { id: "999" }; },
    async createAd() { return { id: "999" }; },
    async getObjectStatus(id) { return { id, status: META_PAUSED_STATUS }; },
    async updateObjectStatus(id, status) {
      updateCalls += 1;
      return { id, status };
    },
  };
  const operations = createMetaAdsOperations(client, config, logger);

  const result = await operations.publishCampaign({ campaign_id: "1", adset_id: "2", ad_id: "3", confirm: true });

  assert.equal(result.dry_run, true);
  assert.equal(result.would_publish, true);
  assert.equal(updateCalls, 0);
});

test("publish_campaign reads and activates only the specified objects when dry_run is false", async () => {
  const updated = [];
  const read = [];
  const client = {
    async listAdAccounts() { return []; },
    async listBusinesses() { return []; },
    async listPages() { return []; },
    async listAdImages() { return []; },
    async listInstagramMedia() { return []; },
    async getCampaigns() { return []; },
    async getInsights() { return []; },
    async createCampaign() { return { id: "999" }; },
    async createAdSet() { return { id: "999" }; },
    async createCreative() { return { id: "999" }; },
    async createAd() { return { id: "999" }; },
    async getObjectStatus(id) {
      read.push(id);
      return { id, status: updated.includes(id) ? META_ACTIVE_STATUS : META_PAUSED_STATUS };
    },
    async updateObjectStatus(id, status) {
      updated.push(id);
      return { id, status };
    },
  };
  const operations = createMetaAdsOperations(client, config, logger);

  const result = await operations.publishCampaign({
    campaign_id: "1",
    adset_id: "2",
    ad_id: "3",
    confirm: true,
    dry_run: false,
  });

  assert.deepEqual(updated, ["1", "2", "3"]);
  assert.deepEqual(read, ["1", "2", "3", "1", "2", "3"]);
  assert.equal(result.published, true);
  assert.equal(result.after.campaign.status, META_ACTIVE_STATUS);
});
