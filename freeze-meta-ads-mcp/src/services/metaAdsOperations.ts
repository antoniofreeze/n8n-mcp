import { RuntimeConfig } from "../config.js";
import { META_ACTIVE_STATUS, META_PAUSED_STATUS } from "../constants.js";
import { Logger } from "../logger.js";
import { MetaApiObject, MetaMarketingClient } from "../meta/client.js";
import {
  createAdInputSchema,
  createAdsetInputSchema,
  createCampaignInputSchema,
  createCreativeInputSchema,
  createExistingPostCreativeInputSchema,
  getCampaignsInputSchema,
  getInsightsInputSchema,
  listAdImagesInputSchema,
  listAvailableAssetsInputSchema,
  listInstagramMediaInputSchema,
  listPagesInputSchema,
  previewCampaignPlanInputSchema,
  publishCampaignInputSchema,
  type CreateAdInput,
  type CreateAdsetInput,
  type CreateCampaignInput,
  type CreateCreativeInput,
  type CreateExistingPostCreativeInput,
} from "../validation.js";

export type MetaAdsOperations = ReturnType<typeof createMetaAdsOperations>;

export function createMetaAdsOperations(client: MetaMarketingClient, config: RuntimeConfig, logger: Logger) {
  return {
    async listAdAccounts() {
      const accounts = await client.listAdAccounts();
      return { accounts };
    },

    async listPages(rawInput: unknown) {
      const input = listPagesInputSchema.parse(rawInput);
      const pages = await client.listPages({ limit: input.limit });
      return { pages };
    },

    async listAdImages(rawInput: unknown) {
      const input = listAdImagesInputSchema.parse(rawInput);
      const images = await client.listAdImages({
        adAccountId: input.ad_account_id,
        limit: input.limit,
      });
      return { images };
    },

    async listInstagramMedia(rawInput: unknown) {
      const input = listInstagramMediaInputSchema.parse(rawInput);
      const media = await client.listInstagramMedia({
        instagramUserId: input.instagram_user_id,
        limit: input.limit,
      });
      const shortcode = input.shortcode_or_url ? extractInstagramShortcode(input.shortcode_or_url) : undefined;
      const filteredMedia = shortcode
        ? media.filter((item) => item.shortcode === shortcode || item.permalink === input.shortcode_or_url)
        : media;

      return {
        instagram_user_id: input.instagram_user_id,
        shortcode,
        media: filteredMedia,
      };
    },

    async listAvailableAssets(rawInput: unknown) {
      const input = listAvailableAssetsInputSchema.parse(rawInput);
      const warnings: string[] = [];
      const adAccounts = await client.listAdAccounts();
      const activeAdAccounts = adAccounts.filter((account) => account.account_status === 1);

      let businesses: MetaApiObject[] = [];
      if (input.include_businesses) {
        try {
          businesses = await client.listBusinesses();
        } catch (error) {
          warnings.push(`Businesses unavailable: ${readErrorMessage(error)}`);
        }
      }

      let pages: MetaApiObject[] = [];
      if (input.include_pages) {
        try {
          pages = await client.listPages({ limit: input.limit });
        } catch (error) {
          warnings.push(`Pages unavailable: ${readErrorMessage(error)}`);
        }
      }

      let adImages: MetaApiObject[] = [];
      if (input.include_ad_images) {
        const selectedAdAccountId = input.ad_account_id ?? config.defaultAdAccountId;
        try {
          adImages = await client.listAdImages({
            adAccountId: selectedAdAccountId,
            limit: input.limit,
          });
        } catch (error) {
          warnings.push(`Ad images unavailable for ${selectedAdAccountId}: ${readErrorMessage(error)}`);
        }
      }

      return {
        default_ad_account_id: config.defaultAdAccountId,
        selection_required: adAccounts.length > 1,
        selection_guidance:
          "If the user did not specify the brand/client, show matching ad accounts and pages, then ask for confirmation before creating drafts.",
        ad_accounts: adAccounts,
        active_ad_accounts: activeAdAccounts,
        businesses,
        pages,
        ad_images: adImages,
        warnings,
      };
    },

    async getCampaigns(rawInput: unknown) {
      const input = getCampaignsInputSchema.parse(rawInput);
      const campaigns = await client.getCampaigns({
        adAccountId: input.ad_account_id,
        status: input.status,
        limit: input.limit,
      });
      return { campaigns };
    },

    async getInsights(rawInput: unknown) {
      const input = getInsightsInputSchema.parse(rawInput);
      const insights = await client.getInsights({
        adAccountId: input.ad_account_id,
        since: input.since,
        until: input.until,
        level: input.level,
        fields: input.fields,
      });
      return { insights };
    },

    async createCampaignDraft(rawInput: unknown) {
      const input = createCampaignInputSchema.parse(rawInput);
      const payload = buildCampaignPayload(input);

      logger.writeAction("create_campaign_draft", payload, { dry_run: input.dry_run });
      if (input.dry_run) {
        return { dry_run: true, payload_preview: payload };
      }

      const response = await client.createCampaign(input.ad_account_id, payload);
      return { dry_run: false, campaign_id: String(response.id), status: payload.status, response };
    },

    async createAdsetDraft(rawInput: unknown) {
      const input = createAdsetInputSchema(config.maxDailyBudgetEur).parse(rawInput);
      const payload = buildAdsetPayload(input);

      logger.writeAction("create_adset_draft", payload, { dry_run: input.dry_run });
      if (input.dry_run) {
        return { dry_run: true, payload_preview: payload };
      }

      const response = await client.createAdSet(input.ad_account_id, payload);
      return { dry_run: false, adset_id: String(response.id), status: payload.status, response };
    },

    async createCreativeDraft(rawInput: unknown) {
      const input = createCreativeInputSchema.parse(rawInput);
      const payload = buildCreativePayload(input);

      logger.writeAction("create_creative_draft", payload, { dry_run: input.dry_run });
      if (input.dry_run) {
        return { dry_run: true, payload_preview: payload };
      }

      const response = await client.createCreative(input.ad_account_id, payload);
      return { dry_run: false, creative_id: String(response.id), response };
    },

    async createExistingPostCreativeDraft(rawInput: unknown) {
      const input = createExistingPostCreativeInputSchema.parse(rawInput);
      const payload = buildExistingPostCreativePayload(input);

      logger.writeAction("create_existing_post_creative_draft", payload, { dry_run: input.dry_run });
      if (input.dry_run) {
        return { dry_run: true, payload_preview: payload };
      }

      const response = await client.createCreative(input.ad_account_id, payload);
      return { dry_run: false, creative_id: String(response.id), response };
    },

    async createAdDraft(rawInput: unknown) {
      const input = createAdInputSchema.parse(rawInput);
      const payload = buildAdPayload(input);

      logger.writeAction("create_ad_draft", payload, { dry_run: input.dry_run });
      if (input.dry_run) {
        return { dry_run: true, payload_preview: payload };
      }

      const response = await client.createAd(input.ad_account_id, payload);
      return { dry_run: false, ad_id: String(response.id), status: payload.status, response };
    },

    async previewCampaignPlan(rawInput: unknown) {
      const input = previewCampaignPlanInputSchema.parse(rawInput);
      return buildCampaignPlanPreview(input, config.maxDailyBudgetEur);
    },

    async publishCampaign(rawInput: unknown) {
      const input = publishCampaignInputSchema.parse(rawInput);
      if (input.confirm !== true) {
        throw new Error("publish_campaign requires confirm: true. Automatic publication is blocked.");
      }

      const before = {
        campaign: await client.getObjectStatus(input.campaign_id),
        adset: await client.getObjectStatus(input.adset_id),
        ad: await client.getObjectStatus(input.ad_id),
      };

      logger.writeAction("publish_campaign", {
        campaign_id: input.campaign_id,
        adset_id: input.adset_id,
        ad_id: input.ad_id,
        status: META_ACTIVE_STATUS,
      }, { dry_run: input.dry_run });

      if (input.dry_run) {
        return {
          dry_run: true,
          would_publish: true,
          before,
          planned_updates: {
            campaign: { id: input.campaign_id, status: META_ACTIVE_STATUS },
            adset: { id: input.adset_id, status: META_ACTIVE_STATUS },
            ad: { id: input.ad_id, status: META_ACTIVE_STATUS },
          },
        };
      }

      const updates = {
        campaign: await client.updateObjectStatus(input.campaign_id, META_ACTIVE_STATUS),
        adset: await client.updateObjectStatus(input.adset_id, META_ACTIVE_STATUS),
        ad: await client.updateObjectStatus(input.ad_id, META_ACTIVE_STATUS),
      };

      const after = {
        campaign: await client.getObjectStatus(input.campaign_id),
        adset: await client.getObjectStatus(input.adset_id),
        ad: await client.getObjectStatus(input.ad_id),
      };

      return {
        dry_run: false,
        published: true,
        before,
        updates,
        after,
      };
    },
  };
}

function readErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function buildCampaignPayload(input: CreateCampaignInput): MetaApiObject {
  return {
    name: input.name,
    objective: input.objective,
    special_ad_categories: input.special_ad_categories,
    status: META_PAUSED_STATUS,
  };
}

export function buildAdsetPayload(input: CreateAdsetInput): MetaApiObject {
  return {
    campaign_id: input.campaign_id,
    name: input.name,
    daily_budget: eurToCents(input.daily_budget_eur),
    billing_event: input.billing_event,
    optimization_goal: input.optimization_goal,
    start_time: input.start_time,
    ...(input.end_time ? { end_time: input.end_time } : {}),
    targeting: input.targeting,
    ...(input.promoted_object ? { promoted_object: input.promoted_object } : {}),
    status: META_PAUSED_STATUS,
  };
}

export function buildCreativePayload(input: CreateCreativeInput): MetaApiObject {
  const callToAction = {
    type: input.call_to_action_type,
    value: {
      link: input.link_url,
    },
  };

  const objectStorySpec: MetaApiObject = {
    page_id: input.page_id,
    ...(input.instagram_actor_id ? { instagram_actor_id: input.instagram_actor_id } : {}),
  };

  if (input.video_id) {
    objectStorySpec.video_data = {
      video_id: input.video_id,
      title: input.headline,
      message: input.message,
      call_to_action: callToAction,
    };
  } else {
    objectStorySpec.link_data = {
      message: input.message,
      link: input.link_url,
      name: input.headline,
      ...(input.description ? { description: input.description } : {}),
      ...(input.image_hash ? { image_hash: input.image_hash } : {}),
      call_to_action: callToAction,
    };
  }

  return {
    name: input.name,
    object_story_spec: objectStorySpec,
  };
}

export function buildExistingPostCreativePayload(input: CreateExistingPostCreativeInput): MetaApiObject {
  if (input.object_story_id) {
    return {
      name: input.name,
      object_story_id: input.object_story_id,
    };
  }

  return {
    name: input.name,
    object_id: input.page_id,
    instagram_user_id: input.instagram_user_id,
    source_instagram_media_id: input.source_instagram_media_id,
  };
}

export function buildAdPayload(input: CreateAdInput): MetaApiObject {
  return {
    name: input.name,
    adset_id: input.adset_id,
    creative: {
      creative_id: input.creative_id,
    },
    status: META_PAUSED_STATUS,
  };
}

export function eurToCents(amount: number): number {
  return Math.round(amount * 100);
}

function buildCampaignPlanPreview(
  input: {
    campaign: Record<string, unknown>;
    adset: Record<string, unknown>;
    creative: Record<string, unknown>;
    ad: Record<string, unknown>;
  },
  maxDailyBudgetEur: number,
) {
  const missingFields: string[] = [];
  const risks: string[] = [];

  const campaignName = readString(input.campaign, "name") ?? missing("campaign.name", missingFields);
  const objective = readString(input.campaign, "objective") ?? missing("campaign.objective", missingFields);
  const adName = readString(input.ad, "name") ?? missing("ad.name", missingFields);
  const budget = readNumber(input.adset, "daily_budget_eur") ?? centsToEur(readNumber(input.adset, "daily_budget"));
  const startTime = readString(input.adset, "start_time") ?? missing("adset.start_time", missingFields);
  const endTime = readString(input.adset, "end_time") ?? "No end date";
  const targeting = readRecord(input.adset, "targeting");
  const message = readString(input.creative, "message") ?? readNestedString(input.creative, ["object_story_spec", "link_data", "message"]);
  const headline = readString(input.creative, "headline") ?? readNestedString(input.creative, ["object_story_spec", "link_data", "name"]);
  const cta = readString(input.creative, "call_to_action_type") ??
    readNestedString(input.creative, ["object_story_spec", "link_data", "call_to_action", "type"]) ??
    readNestedString(input.creative, ["object_story_spec", "video_data", "call_to_action", "type"]);
  const url = readString(input.creative, "link_url") ??
    readNestedString(input.creative, ["object_story_spec", "link_data", "link"]) ??
    readNestedString(input.creative, ["object_story_spec", "link_data", "call_to_action", "value", "link"]);

  if (budget === undefined) {
    missing("adset.daily_budget_eur", missingFields);
  } else if (budget > maxDailyBudgetEur) {
    risks.push(`Budget ${budget} EUR exceeds MAX_DAILY_BUDGET_EUR ${maxDailyBudgetEur} EUR.`);
  }

  if (!targeting) {
    missing("adset.targeting", missingFields);
  } else if (!("geo_locations" in targeting) && !("custom_audiences" in targeting)) {
    risks.push("Targeting has no geo_locations or custom_audiences; verify Meta delivery requirements.");
  }

  if (!message) {
    missing("creative.message", missingFields);
  }
  if (!headline) {
    missing("creative.headline", missingFields);
  }
  if (!cta) {
    missing("creative.call_to_action_type", missingFields);
  }
  if (!url) {
    missing("creative.link_url", missingFields);
  }
  if (!hasAnyMedia(input.creative)) {
    risks.push("No image_hash or video_id detected; creative creation may require media for selected placements.");
  }

  const summary = [
    `Campaign: ${campaignName}`,
    `Objective: ${objective}`,
    `Ad: ${adName}`,
    `Budget: ${budget === undefined ? "Missing" : `${budget} EUR/day`}`,
    `Dates: ${startTime} -> ${endTime}`,
    `Targeting: ${targeting ? JSON.stringify(targeting) : "Missing"}`,
    `Copy: ${message ?? "Missing"}`,
    `Headline: ${headline ?? "Missing"}`,
    `CTA: ${cta ?? "Missing"}`,
    `URL: ${url ?? "Missing"}`,
  ].join("\n");

  return {
    summary,
    approval_checklist: {
      campaign_name: campaignName,
      objective,
      ad_name: adName,
      budget_eur_per_day: budget,
      start_time: startTime,
      end_time: endTime,
      targeting,
      copy: message,
      headline,
      cta,
      url,
      risks,
      missing_fields: missingFields,
    },
  };
}

function centsToEur(value: number | undefined): number | undefined {
  return value === undefined ? undefined : value / 100;
}

function missing(field: string, missingFields: string[]): string {
  missingFields.push(field);
  return "Missing";
}

function readString(record: Record<string, unknown>, key: string): string | undefined {
  const value = record[key];
  return typeof value === "string" && value.trim().length > 0 ? value : undefined;
}

function readNumber(record: Record<string, unknown>, key: string): number | undefined {
  const value = record[key];
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function readRecord(record: Record<string, unknown>, key: string): Record<string, unknown> | undefined {
  const value = record[key];
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
}

function readNestedString(record: Record<string, unknown>, path: string[]): string | undefined {
  let current: unknown = record;
  for (const segment of path) {
    if (!current || typeof current !== "object" || Array.isArray(current)) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[segment];
  }
  return typeof current === "string" && current.trim().length > 0 ? current : undefined;
}

function hasAnyMedia(creative: Record<string, unknown>): boolean {
  if (typeof creative.image_hash === "string" || typeof creative.video_id === "string") {
    return true;
  }
  return Boolean(
    readNestedString(creative, ["object_story_spec", "link_data", "image_hash"]) ||
      readNestedString(creative, ["object_story_spec", "video_data", "video_id"]),
  );
}

function extractInstagramShortcode(value: string): string {
  const match = value.match(/instagram\.com\/(?:p|reel|tv)\/([^/?#]+)/i);
  return match?.[1] ?? value;
}
