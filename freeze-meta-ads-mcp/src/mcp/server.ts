import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z, ZodError } from "zod";
import { RuntimeConfig } from "../config.js";
import {
  CALL_TO_ACTION_TYPES,
  DEFAULT_INSIGHT_FIELDS,
  SPECIAL_AD_CATEGORIES,
  SUPPORTED_OBJECTIVES,
} from "../constants.js";
import { Logger } from "../logger.js";
import { MetaAdsOperations } from "../services/metaAdsOperations.js";
import {
  createAdInputSchema,
  createAdsetInputBaseSchema,
  createCampaignInputSchema,
  createCreativeInputBaseSchema,
  createExistingPostCreativeInputBaseSchema,
  createExistingPostCreativeInputSchema,
  getCampaignsInputSchema,
  getInsightsInputBaseSchema,
  listAdImagesInputSchema,
  listAvailableAssetsInputSchema,
  listInstagramMediaInputSchema,
  listPagesInputSchema,
  previewCampaignPlanInputSchema,
  publishCampaignInputSchema,
} from "../validation.js";
import { errorResult, jsonResult } from "./result.js";

export function createMcpServer(operations: MetaAdsOperations, config: RuntimeConfig, logger: Logger): McpServer {
  const server = new McpServer(
    {
      name: "freeze-meta-ads-mcp",
      version: "1.0.0",
    },
    {
      capabilities: {
        logging: {},
      },
    },
  );

  registerTools(server, operations, logger, config);
  registerResources(server, config);
  registerPrompts(server, config);

  return server;
}

function registerTools(server: McpServer, operations: MetaAdsOperations, logger: Logger, config: RuntimeConfig) {
  server.registerTool(
    "list_ad_accounts",
    {
      title: "List Meta Ad Accounts",
      description: "Returns the Meta ad accounts available to the configured access token.",
      inputSchema: {},
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
      },
    },
    async () => runTool(() => operations.listAdAccounts(), logger),
  );

  server.registerTool(
    "list_available_assets",
    {
      title: "List Available Meta Assets",
      description:
        "Lists ad accounts, active ad accounts, businesses, Pages, linked Instagram actors and optionally ad images to help choose the right assets before drafting ads.",
      inputSchema: listAvailableAssetsInputSchema.shape,
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
      },
    },
    async (input) => runTool(() => operations.listAvailableAssets(input), logger),
  );

  server.registerTool(
    "list_pages",
    {
      title: "List Facebook Pages",
      description: "Lists Pages available to the token, including linked Instagram business accounts when Meta returns them.",
      inputSchema: listPagesInputSchema.shape,
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
      },
    },
    async (input) => runTool(() => operations.listPages(input), logger),
  );

  server.registerTool(
    "list_ad_images",
    {
      title: "List Meta Ad Images",
      description: "Lists existing ad images for an ad account, including hashes that can be used in create_creative_draft.",
      inputSchema: listAdImagesInputSchema.shape,
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
      },
    },
    async (input) => runTool(() => operations.listAdImages(input), logger),
  );

  server.registerTool(
    "list_instagram_media",
    {
      title: "List Instagram Media",
      description:
        "Lists Instagram media for an Instagram business user and can filter by shortcode or Instagram post URL to find source_instagram_media_id.",
      inputSchema: listInstagramMediaInputSchema.shape,
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
      },
    },
    async (input) => runTool(() => operations.listInstagramMedia(input), logger),
  );

  server.registerTool(
    "get_campaigns",
    {
      title: "Get Meta Campaigns",
      description: "Returns campaigns with id, name, objective, status and lifetime spend when available.",
      inputSchema: getCampaignsInputSchema.shape,
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
      },
    },
    async (input) => runTool(() => operations.getCampaigns(input), logger),
  );

  server.registerTool(
    "get_insights",
    {
      title: "Get Meta Ads Insights",
      description: "Returns spend, impressions, reach, clicks, CTR, CPC, CPM, conversions and cost data when available.",
      inputSchema: getInsightsInputBaseSchema.shape,
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
      },
    },
    async (input) => runTool(() => operations.getInsights(input), logger),
  );

  server.registerTool(
    "create_campaign_draft",
    {
      title: "Create Paused Campaign Draft",
      description: "Creates or previews a Meta campaign. Writes are dry_run by default and always use status PAUSED.",
      inputSchema: createCampaignInputSchema.shape,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: true,
      },
    },
    async (input) => runTool(() => operations.createCampaignDraft(input), logger),
  );

  server.registerTool(
    "create_adset_draft",
    {
      title: "Create Paused Ad Set Draft",
      description: `Creates or previews a Meta ad set with status PAUSED. daily_budget_eur is blocked above ${config.maxDailyBudgetEur} EUR.`,
      inputSchema: createAdsetInputBaseSchema(config.maxDailyBudgetEur).shape,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: true,
      },
    },
    async (input) => runTool(() => operations.createAdsetDraft(input), logger),
  );

  server.registerTool(
    "create_creative_draft",
    {
      title: "Create Creative Draft",
      description: "Creates or previews a Meta ad creative. Writes are dry_run by default.",
      inputSchema: createCreativeInputBaseSchema.shape,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: true,
      },
    },
    async (input) => runTool(() => operations.createCreativeDraft(input), logger),
  );

  server.registerTool(
    "create_existing_post_creative_draft",
    {
      title: "Create Existing Post Creative Draft",
      description:
        "Creates or previews a creative from an existing Facebook object_story_id or Instagram source_instagram_media_id. Writes are dry_run by default.",
      inputSchema: createExistingPostCreativeInputBaseSchema.shape,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: true,
      },
    },
    async (input) => runTool(() => operations.createExistingPostCreativeDraft(input), logger),
  );

  server.registerTool(
    "create_ad_draft",
    {
      title: "Create Paused Ad Draft",
      description: "Creates or previews a Meta ad with status PAUSED. Writes are dry_run by default.",
      inputSchema: createAdInputSchema.shape,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: true,
      },
    },
    async (input) => runTool(() => operations.createAdDraft(input), logger),
  );

  server.registerTool(
    "preview_campaign_plan",
    {
      title: "Preview Campaign Plan",
      description: "Returns a human-readable campaign approval summary with missing fields and safety risks.",
      inputSchema: previewCampaignPlanInputSchema.shape,
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async (input) => runTool(() => operations.previewCampaignPlan(input), logger),
  );

  server.registerTool(
    "publish_campaign",
    {
      title: "Publish Campaign",
      description:
        "Activates only the specified campaign, ad set and ad. Requires confirm: true, dry_run: false and all object ids.",
      inputSchema: publishCampaignInputSchema.shape,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        openWorldHint: true,
      },
    },
    async (input) => runTool(() => operations.publishCampaign(input), logger),
  );
}

function registerResources(server: McpServer, config: RuntimeConfig) {
  server.registerResource(
    "meta_ads_policy_notes",
    "meta-ads://policy-notes",
    {
      title: "Meta Ads Policy Notes",
      description: "Internal safety notes for Meta Ads operations.",
      mimeType: "text/markdown",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "text/markdown",
          text: [
            "# Meta Ads Policy Notes",
            "",
            "- Never publish automatically from an AI draft.",
            "- All create tools default to dry_run: true.",
            "- All campaign, ad set and ad creations force status: PAUSED.",
            "- publish_campaign requires confirm: true, dry_run: false plus campaign_id, adset_id and ad_id.",
            `- daily_budget_eur is blocked above MAX_DAILY_BUDGET_EUR (${config.maxDailyBudgetEur} EUR).`,
            "- Logs must never include Meta tokens, app secrets or Authorization headers.",
            "- Human review is required for claims, regulated categories, targeting and landing pages.",
            "- When multiple ad accounts or Pages are available, call list_available_assets and ask the human to confirm the account/Page/Instagram actor before writes.",
          ].join("\n"),
        },
      ],
    }),
  );

  server.registerResource(
    "supported_objectives",
    "meta-ads://supported-objectives",
    {
      title: "Supported Meta Campaign Objectives",
      description: "Safe list of Meta objectives supported by this server.",
      mimeType: "application/json",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "application/json",
          text: JSON.stringify(
            {
              objectives: SUPPORTED_OBJECTIVES,
              special_ad_categories: SPECIAL_AD_CATEGORIES,
              call_to_action_types: CALL_TO_ACTION_TYPES,
              default_insight_fields: DEFAULT_INSIGHT_FIELDS,
            },
            null,
            2,
          ),
        },
      ],
    }),
  );

  server.registerResource(
    "default_campaign_template",
    "meta-ads://default-campaign-template",
    {
      title: "Freeze Studio Lead Generation Template",
      description: "Default safe template for Freeze Studio lead generation campaigns.",
      mimeType: "application/json",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "application/json",
          text: JSON.stringify(
            {
              campaign: {
                ad_account_id: config.defaultAdAccountId,
                name: "Freeze Studio - Lead Generation - Draft",
                objective: "OUTCOME_LEADS",
                special_ad_categories: [],
                dry_run: true,
              },
              adset: {
                daily_budget_eur: Math.min(25, config.maxDailyBudgetEur),
                billing_event: "IMPRESSIONS",
                optimization_goal: "LEAD_GENERATION",
                targeting: {
                  age_min: 18,
                  age_max: 65,
                  geo_locations: {
                    countries: ["IT"],
                  },
                },
                dry_run: true,
              },
              creative: {
                call_to_action_type: "SIGN_UP",
                dry_run: true,
              },
              ad: {
                dry_run: true,
              },
            },
            null,
            2,
          ),
        },
      ],
    }),
  );
}

function registerPrompts(server: McpServer, config: RuntimeConfig) {
  server.registerPrompt(
    "create_lead_gen_campaign_brief",
    {
      title: "Create Lead Gen Campaign Brief",
      description: "Draft a safe Meta lead generation campaign brief before creating paused objects.",
      argsSchema: {
        client_name: z.string().min(1),
        offer: z.string().min(1),
        audience: z.string().min(1),
        landing_page_url: z.string().url(),
        daily_budget_eur: z.number().positive().max(config.maxDailyBudgetEur).default(25),
      },
    },
    ({ client_name, offer, audience, landing_page_url, daily_budget_eur }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: [
              `Create a Meta lead generation campaign brief for ${client_name}.`,
              `Offer: ${offer}`,
              `Audience: ${audience}`,
              `Landing page: ${landing_page_url}`,
              `Daily budget: ${daily_budget_eur} EUR`,
              "Use OUTCOME_LEADS when appropriate.",
              "Prepare campaign, adset, creative and ad draft inputs.",
              "First call list_available_assets. If multiple plausible ad accounts or Pages exist, ask the human which one to use.",
              "Keep every write as dry_run: true until a human approves.",
              "Call preview_campaign_plan before any non-dry-run creation.",
            ].join("\n"),
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    "analyze_campaign_performance",
    {
      title: "Analyze Campaign Performance",
      description: "Guide an agent through safe Meta Ads performance analysis.",
      argsSchema: {
        ad_account_id: z.string().default(config.defaultAdAccountId),
        since: z.string().describe("YYYY-MM-DD"),
        until: z.string().describe("YYYY-MM-DD"),
        level: z.enum(["campaign", "adset", "ad"]).default("campaign"),
      },
    },
    ({ ad_account_id, since, until, level }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: [
              "Analyze Meta Ads performance.",
              `Account: ${ad_account_id}`,
              `Date range: ${since} to ${until}`,
              `Level: ${level}`,
              "Use get_insights with default fields.",
              "Summarize spend, reach, CTR, CPC, CPM, conversions and cost per result.",
              "Call out anomalies, missing data and next optimization questions.",
            ].join("\n"),
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    "generate_client_report_summary",
    {
      title: "Generate Client Report Summary",
      description: "Turn Meta insights into a concise client-facing report summary.",
      argsSchema: {
        client_name: z.string().min(1),
        period_label: z.string().min(1),
        tone: z.string().default("clear, professional and practical"),
      },
    },
    ({ client_name, period_label, tone }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: [
              `Write a Meta Ads report summary for ${client_name}.`,
              `Period: ${period_label}`,
              `Tone: ${tone}`,
              "Use the latest get_insights output in context.",
              "Include what happened, why it matters, what to do next and what requires approval.",
              "Do not claim causal certainty where the data only shows correlation.",
            ].join("\n"),
          },
        },
      ],
    }),
  );
}

async function runTool(fn: () => Promise<unknown>, logger: Logger) {
  try {
    return jsonResult(await fn());
  } catch (error) {
    logger.error("tool_failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    if (error instanceof ZodError) {
      return errorResult("Validation failed", error.issues);
    }
    return errorResult(error instanceof Error ? error.message : String(error));
  }
}
