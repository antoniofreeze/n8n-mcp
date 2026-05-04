import { RuntimeConfig } from "../config.js";

export type MetaApiObject = Record<string, unknown>;

export type ObjectStatus = {
  id: string;
  name?: string;
  status?: string;
  effective_status?: string;
};

export type MetaMarketingClient = {
  listAdAccounts(): Promise<MetaApiObject[]>;
  listBusinesses(): Promise<MetaApiObject[]>;
  listPages(input: { limit: number }): Promise<MetaApiObject[]>;
  listAdImages(input: { adAccountId: string; limit: number }): Promise<MetaApiObject[]>;
  listInstagramMedia(input: { instagramUserId: string; limit: number }): Promise<MetaApiObject[]>;
  getCampaigns(input: {
    adAccountId: string;
    status?: string;
    limit: number;
  }): Promise<MetaApiObject[]>;
  getInsights(input: {
    adAccountId: string;
    since: string;
    until: string;
    level: "campaign" | "adset" | "ad";
    fields: string[];
  }): Promise<MetaApiObject[]>;
  createCampaign(adAccountId: string, payload: MetaApiObject): Promise<MetaApiObject>;
  createAdSet(adAccountId: string, payload: MetaApiObject): Promise<MetaApiObject>;
  createCreative(adAccountId: string, payload: MetaApiObject): Promise<MetaApiObject>;
  createAd(adAccountId: string, payload: MetaApiObject): Promise<MetaApiObject>;
  getObjectStatus(objectId: string): Promise<ObjectStatus>;
  updateObjectStatus(objectId: string, status: "ACTIVE" | "PAUSED"): Promise<MetaApiObject>;
};

export class MetaApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly response: unknown,
  ) {
    super(message);
    this.name = "MetaApiError";
  }
}

export class GraphApiMetaMarketingClient implements MetaMarketingClient {
  private readonly baseUrl: string;

  constructor(private readonly config: RuntimeConfig) {
    this.baseUrl = `https://graph.facebook.com/${config.metaApiVersion}`;
  }

  async listAdAccounts(): Promise<MetaApiObject[]> {
    const response = await this.get("/me/adaccounts", {
      fields: "id,account_id,name,currency,account_status,business,timezone_name",
      limit: "100",
    });
    return dataArray(response);
  }

  async listBusinesses(): Promise<MetaApiObject[]> {
    const response = await this.get("/me/businesses", {
      fields: "id,name,verification_status,created_time,updated_time",
      limit: "100",
    });
    return dataArray(response);
  }

  async listPages(input: { limit: number }): Promise<MetaApiObject[]> {
    const response = await this.get("/me/accounts", {
      fields: "id,name,category,tasks,instagram_business_account{id,ig_id,username,name,profile_picture_url}",
      limit: String(input.limit),
    });
    return dataArray(response);
  }

  async listAdImages(input: { adAccountId: string; limit: number }): Promise<MetaApiObject[]> {
    const response = await this.get(`/${normalizeAdAccountId(input.adAccountId)}/adimages`, {
      fields: "hash,name,permalink_url,original_width,original_height",
      limit: String(input.limit),
    });
    return dataArray(response);
  }

  async listInstagramMedia(input: { instagramUserId: string; limit: number }): Promise<MetaApiObject[]> {
    const response = await this.get(`/${input.instagramUserId}/media`, {
      fields: "id,caption,media_type,media_product_type,permalink,shortcode,timestamp,thumbnail_url",
      limit: String(input.limit),
    });
    return dataArray(response);
  }

  async getCampaigns(input: {
    adAccountId: string;
    status?: string;
    limit: number;
  }): Promise<MetaApiObject[]> {
    const filtering = input.status
      ? JSON.stringify([{ field: "effective_status", operator: "IN", value: [input.status] }])
      : undefined;

    const response = await this.get(`/${normalizeAdAccountId(input.adAccountId)}/campaigns`, {
      fields: "id,name,objective,status,effective_status,insights.date_preset(lifetime){spend}",
      limit: String(input.limit),
      ...(filtering ? { filtering } : {}),
    });

    return dataArray(response).map((campaign) => ({
      id: campaign.id,
      name: campaign.name,
      objective: campaign.objective,
      status: campaign.status ?? campaign.effective_status,
      spend: extractSpend(campaign),
    }));
  }

  async getInsights(input: {
    adAccountId: string;
    since: string;
    until: string;
    level: "campaign" | "adset" | "ad";
    fields: string[];
  }): Promise<MetaApiObject[]> {
    const identityFields = levelIdentityFields(input.level);
    const fields = Array.from(new Set([...identityFields, ...input.fields]));
    const response = await this.get(`/${normalizeAdAccountId(input.adAccountId)}/insights`, {
      level: input.level,
      fields: fields.join(","),
      time_range: JSON.stringify({ since: input.since, until: input.until }),
      limit: "500",
    });

    return dataArray(response);
  }

  async createCampaign(adAccountId: string, payload: MetaApiObject): Promise<MetaApiObject> {
    return this.post(`/${normalizeAdAccountId(adAccountId)}/campaigns`, payload);
  }

  async createAdSet(adAccountId: string, payload: MetaApiObject): Promise<MetaApiObject> {
    return this.post(`/${normalizeAdAccountId(adAccountId)}/adsets`, payload);
  }

  async createCreative(adAccountId: string, payload: MetaApiObject): Promise<MetaApiObject> {
    return this.post(`/${normalizeAdAccountId(adAccountId)}/adcreatives`, payload);
  }

  async createAd(adAccountId: string, payload: MetaApiObject): Promise<MetaApiObject> {
    return this.post(`/${normalizeAdAccountId(adAccountId)}/ads`, payload);
  }

  async getObjectStatus(objectId: string): Promise<ObjectStatus> {
    return this.get(`/${objectId}`, {
      fields: "id,name,status,effective_status",
    }) as Promise<ObjectStatus>;
  }

  async updateObjectStatus(objectId: string, status: "ACTIVE" | "PAUSED"): Promise<MetaApiObject> {
    return this.post(`/${objectId}`, { status });
  }

  private async get(path: string, params: Record<string, string | undefined> = {}): Promise<MetaApiObject> {
    const url = this.url(path);
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) {
        url.searchParams.set(key, value);
      }
    }

    return this.request(url, { method: "GET" });
  }

  private async post(path: string, payload: MetaApiObject): Promise<MetaApiObject> {
    return this.request(this.url(path), {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
      },
      body: toFormBody(payload),
    });
  }

  private url(path: string): URL {
    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    return new URL(`${this.baseUrl}${normalizedPath}`);
  }

  private async request(url: URL, init: RequestInit): Promise<MetaApiObject> {
    const response = await fetch(url, {
      ...init,
      headers: {
        authorization: `Bearer ${this.config.metaAccessToken}`,
        ...(init.headers ?? {}),
      },
    });

    const text = await response.text();
    const body = parseJson(text);

    if (!response.ok) {
      throw new MetaApiError(`Meta API request failed with status ${response.status}`, response.status, body);
    }

    return body;
  }
}

export function normalizeAdAccountId(adAccountId: string): string {
  return adAccountId.startsWith("act_") ? adAccountId : `act_${adAccountId}`;
}

function toFormBody(payload: MetaApiObject): URLSearchParams {
  const form = new URLSearchParams();
  for (const [key, value] of Object.entries(payload)) {
    if (value === undefined || value === null) {
      continue;
    }
    if (typeof value === "object") {
      form.set(key, JSON.stringify(value));
      continue;
    }
    form.set(key, String(value));
  }
  return form;
}

function parseJson(text: string): MetaApiObject {
  if (!text) {
    return {};
  }

  try {
    return JSON.parse(text) as MetaApiObject;
  } catch {
    return { raw: text };
  }
}

function dataArray(response: MetaApiObject): MetaApiObject[] {
  return Array.isArray(response.data) ? (response.data as MetaApiObject[]) : [];
}

function extractSpend(campaign: MetaApiObject): string | undefined {
  const insights = campaign.insights;
  if (!insights || typeof insights !== "object" || !("data" in insights)) {
    return undefined;
  }

  const data = (insights as { data?: unknown }).data;
  if (!Array.isArray(data) || data.length === 0) {
    return undefined;
  }

  const first = data[0];
  if (!first || typeof first !== "object" || !("spend" in first)) {
    return undefined;
  }

  return String((first as { spend: unknown }).spend);
}

function levelIdentityFields(level: "campaign" | "adset" | "ad"): string[] {
  if (level === "campaign") {
    return ["campaign_id", "campaign_name"];
  }
  if (level === "adset") {
    return ["campaign_id", "campaign_name", "adset_id", "adset_name"];
  }
  return ["campaign_id", "campaign_name", "adset_id", "adset_name", "ad_id", "ad_name"];
}
