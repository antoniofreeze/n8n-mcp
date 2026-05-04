import { z } from "zod";
import {
  ALLOWED_INSIGHT_FIELDS,
  BILLING_EVENTS,
  CALL_TO_ACTION_TYPES,
  CAMPAIGN_STATUS_FILTERS,
  DEFAULT_INSIGHT_FIELDS,
  INSIGHT_LEVELS,
  OPTIMIZATION_GOALS,
  SPECIAL_AD_CATEGORIES,
  SUPPORTED_OBJECTIVES,
} from "./constants.js";

const metaIdSchema = z.string().trim().regex(/^\d+$/, "Expected a numeric Meta object id");

export const adAccountIdSchema = z
  .string()
  .trim()
  .regex(/^(act_)?\d+$/, "Expected an ad account id like act_123456789 or 123456789");

export const yyyyMmDdSchema = z.string().refine(isValidYyyyMmDd, {
  message: "Expected a valid date in YYYY-MM-DD format",
});

export const dateTimeSchema = z.string().refine(isValidDateTime, {
  message: "Expected a valid ISO-8601 date/time",
});

export const httpUrlSchema = z
  .string()
  .trim()
  .url()
  .refine((value) => {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  }, "Only http and https URLs are allowed");

const nonEmptyNameSchema = z.string().trim().min(1).max(200);

export const targetingSchema = z.record(z.unknown()).superRefine((value, ctx) => {
  if (Object.keys(value).length === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "targeting must not be empty",
    });
  }

  const ageMin = value.age_min;
  const ageMax = value.age_max;
  if (ageMin !== undefined && (!Number.isInteger(ageMin) || Number(ageMin) < 13 || Number(ageMin) > 65)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "targeting.age_min must be an integer between 13 and 65",
      path: ["age_min"],
    });
  }
  if (ageMax !== undefined && (!Number.isInteger(ageMax) || Number(ageMax) < 13 || Number(ageMax) > 65)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "targeting.age_max must be an integer between 13 and 65",
      path: ["age_max"],
    });
  }
  if (Number.isInteger(ageMin) && Number.isInteger(ageMax) && Number(ageMin) > Number(ageMax)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "targeting.age_min must be less than or equal to targeting.age_max",
      path: ["age_min"],
    });
  }

  const geoLocations = value.geo_locations;
  if (geoLocations !== undefined && !isPlainObject(geoLocations)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "targeting.geo_locations must be an object when present",
      path: ["geo_locations"],
    });
  }
});

export const listAdAccountsInputSchema = z.object({});

export const listAvailableAssetsInputSchema = z.object({
  include_pages: z.boolean().default(true),
  include_businesses: z.boolean().default(true),
  include_ad_images: z.boolean().default(false),
  ad_account_id: adAccountIdSchema.optional(),
  limit: z.number().int().min(1).max(100).default(50),
});

export const listPagesInputSchema = z.object({
  limit: z.number().int().min(1).max(100).default(50),
});

export const listAdImagesInputSchema = z.object({
  ad_account_id: adAccountIdSchema,
  limit: z.number().int().min(1).max(100).default(25),
});

export const listInstagramMediaInputSchema = z.object({
  instagram_user_id: metaIdSchema,
  shortcode_or_url: z.string().trim().min(1).optional(),
  limit: z.number().int().min(1).max(100).default(50),
});

export const getCampaignsInputSchema = z.object({
  ad_account_id: adAccountIdSchema,
  status: z.enum(CAMPAIGN_STATUS_FILTERS).optional(),
  limit: z.number().int().min(1).max(100).default(25),
});

export const getInsightsInputBaseSchema = z.object({
    ad_account_id: adAccountIdSchema,
    since: yyyyMmDdSchema,
    until: yyyyMmDdSchema,
    level: z.enum(INSIGHT_LEVELS),
    fields: z.array(z.enum(ALLOWED_INSIGHT_FIELDS)).min(1).max(30).default([...DEFAULT_INSIGHT_FIELDS]),
  });

export const getInsightsInputSchema = getInsightsInputBaseSchema
  .superRefine((value, ctx) => {
    if (value.since > value.until) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "since must be before or equal to until",
        path: ["since"],
      });
    }
  });

export const createCampaignInputSchema = z.object({
  ad_account_id: adAccountIdSchema,
  name: nonEmptyNameSchema,
  objective: z.enum(SUPPORTED_OBJECTIVES),
  special_ad_categories: z.array(z.enum(SPECIAL_AD_CATEGORIES)).default([]),
  dry_run: z.boolean().default(true),
});

export const createAdsetInputBaseSchema = (maxDailyBudgetEur: number) =>
  z.object({
      campaign_id: metaIdSchema,
      ad_account_id: adAccountIdSchema,
      name: nonEmptyNameSchema,
      daily_budget_eur: z.number().positive().max(maxDailyBudgetEur),
      start_time: dateTimeSchema,
      end_time: dateTimeSchema.optional(),
      billing_event: z.enum(BILLING_EVENTS),
      optimization_goal: z.enum(OPTIMIZATION_GOALS),
      targeting: targetingSchema,
      promoted_object: z.record(z.unknown()).optional(),
      dry_run: z.boolean().default(true),
    });

export const createAdsetInputSchema = (maxDailyBudgetEur: number) =>
  createAdsetInputBaseSchema(maxDailyBudgetEur)
    .superRefine((value, ctx) => {
      if (value.end_time && Date.parse(value.end_time) <= Date.parse(value.start_time)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "end_time must be after start_time",
          path: ["end_time"],
        });
      }
    });

export const createCreativeInputBaseSchema = z.object({
    ad_account_id: adAccountIdSchema,
    page_id: metaIdSchema,
    instagram_actor_id: metaIdSchema.optional(),
    name: nonEmptyNameSchema,
    message: z.string().trim().min(1).max(5000),
    headline: z.string().trim().min(1).max(255),
    description: z.string().trim().max(500).optional(),
    link_url: httpUrlSchema,
    image_hash: z.string().trim().min(1).max(255).optional(),
    video_id: metaIdSchema.optional(),
    call_to_action_type: z.enum(CALL_TO_ACTION_TYPES),
    dry_run: z.boolean().default(true),
  });

export const createCreativeInputSchema = createCreativeInputBaseSchema
  .superRefine((value, ctx) => {
    if (value.image_hash && value.video_id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Provide either image_hash or video_id, not both",
        path: ["image_hash"],
      });
    }
  });

export const createExistingPostCreativeInputBaseSchema = z.object({
    ad_account_id: adAccountIdSchema,
    page_id: metaIdSchema,
    instagram_user_id: metaIdSchema.optional(),
    name: nonEmptyNameSchema,
    object_story_id: z
      .string()
      .trim()
      .regex(/^\d+_\d+$/, "Expected a Facebook object_story_id like pageId_postId")
      .optional(),
    source_instagram_media_id: metaIdSchema.optional(),
    dry_run: z.boolean().default(true),
  });

export const createExistingPostCreativeInputSchema = createExistingPostCreativeInputBaseSchema
  .superRefine((value, ctx) => {
    const hasFacebookPost = Boolean(value.object_story_id);
    const hasInstagramPost = Boolean(value.instagram_user_id && value.source_instagram_media_id);

    if (hasFacebookPost === hasInstagramPost) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Provide either object_story_id or both instagram_user_id and source_instagram_media_id",
        path: ["object_story_id"],
      });
    }
  });

export const createAdInputSchema = z.object({
  ad_account_id: adAccountIdSchema,
  adset_id: metaIdSchema,
  creative_id: metaIdSchema,
  name: nonEmptyNameSchema,
  dry_run: z.boolean().default(true),
});

export const previewCampaignPlanInputSchema = z.object({
  campaign: z.record(z.unknown()),
  adset: z.record(z.unknown()),
  creative: z.record(z.unknown()),
  ad: z.record(z.unknown()),
});

export const publishCampaignInputSchema = z.object({
  campaign_id: metaIdSchema,
  adset_id: metaIdSchema,
  ad_id: metaIdSchema,
  confirm: z.boolean(),
  dry_run: z.boolean().default(true),
});

export type CreateCampaignInput = z.infer<typeof createCampaignInputSchema>;
export type CreateAdsetInput = z.infer<ReturnType<typeof createAdsetInputSchema>>;
export type CreateCreativeInput = z.infer<typeof createCreativeInputSchema>;
export type CreateExistingPostCreativeInput = z.infer<typeof createExistingPostCreativeInputSchema>;
export type CreateAdInput = z.infer<typeof createAdInputSchema>;
export type PublishCampaignInput = z.infer<typeof publishCampaignInputSchema>;

export function isValidYyyyMmDd(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function isValidDateTime(value: string): boolean {
  const timestamp = Date.parse(value);
  return !Number.isNaN(timestamp);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
