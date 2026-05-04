export const SUPPORTED_OBJECTIVES = [
  "OUTCOME_AWARENESS",
  "OUTCOME_TRAFFIC",
  "OUTCOME_ENGAGEMENT",
  "OUTCOME_LEADS",
  "OUTCOME_APP_PROMOTION",
  "OUTCOME_SALES",
] as const;

export const SPECIAL_AD_CATEGORIES = [
  "NONE",
  "EMPLOYMENT",
  "HOUSING",
  "CREDIT",
  "ISSUES_ELECTIONS_POLITICS",
  "ONLINE_GAMBLING_AND_GAMING",
  "FINANCIAL_PRODUCTS_SERVICES",
] as const;

export const BILLING_EVENTS = [
  "IMPRESSIONS",
  "LINK_CLICKS",
  "APP_INSTALLS",
  "THRUPLAY",
  "PURCHASE",
] as const;

export const OPTIMIZATION_GOALS = [
  "AD_RECALL_LIFT",
  "APP_INSTALLS",
  "CONVERSATIONS",
  "IMPRESSIONS",
  "LANDING_PAGE_VIEWS",
  "LEAD_GENERATION",
  "LINK_CLICKS",
  "OFFSITE_CONVERSIONS",
  "POST_ENGAGEMENT",
  "REACH",
  "VALUE",
] as const;

export const CALL_TO_ACTION_TYPES = [
  "APPLY_NOW",
  "BOOK_NOW",
  "CALL_NOW",
  "CONTACT_US",
  "DOWNLOAD",
  "GET_OFFER",
  "GET_QUOTE",
  "LEARN_MORE",
  "MESSAGE_PAGE",
  "SHOP_NOW",
  "SIGN_UP",
  "SUBSCRIBE",
  "WHATSAPP_MESSAGE",
] as const;

export const CAMPAIGN_STATUS_FILTERS = [
  "ACTIVE",
  "PAUSED",
  "DELETED",
  "ARCHIVED",
  "IN_PROCESS",
  "WITH_ISSUES",
] as const;

export const INSIGHT_LEVELS = ["campaign", "adset", "ad"] as const;

export const DEFAULT_INSIGHT_FIELDS = [
  "spend",
  "impressions",
  "reach",
  "clicks",
  "ctr",
  "cpc",
  "cpm",
  "conversions",
  "cost_per_result",
] as const;

export const ALLOWED_INSIGHT_FIELDS = [
  ...DEFAULT_INSIGHT_FIELDS,
  "campaign_id",
  "campaign_name",
  "adset_id",
  "adset_name",
  "ad_id",
  "ad_name",
  "actions",
  "cost_per_action_type",
  "purchase_roas",
] as const;

export const META_PAUSED_STATUS = "PAUSED" as const;
export const META_ACTIVE_STATUS = "ACTIVE" as const;
