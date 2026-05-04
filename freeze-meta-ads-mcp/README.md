# freeze-meta-ads-mcp

Production-ready MCP server for safe Meta Marketing API workflows with ChatGPT agents.

The server can read Meta Ads accounts, campaigns and insights, and can draft campaigns, ad sets, creatives and ads. Every write tool is safe by default:

- `dry_run` defaults to `true`.
- Campaign, ad set and ad creation payloads force `status: "PAUSED"`.
- `publish_campaign` is the only tool that activates objects.
- `publish_campaign` requires `confirm: true`, `dry_run: false`, `campaign_id`, `adset_id` and `ad_id` for real activation.
- Ad set budgets above `MAX_DAILY_BUDGET_EUR` are rejected before any Meta API call.
- Write logs are structured JSON and sanitize token-like fields.

## Stack

- TypeScript / Node.js
- Official `@modelcontextprotocol/sdk`
- Meta Marketing API / Graph API
- Express Streamable HTTP transport plus stdio mode
- `dotenv`
- `zod`
- Node test runner

## Project structure

```text
freeze-meta-ads-mcp/
  src/
    config.ts
    constants.ts
    index.ts
    logger.ts
    validation.ts
    mcp/
      result.ts
      server.ts
    meta/
      client.ts
    services/
      metaAdsOperations.ts
  tests/
    safety.test.mjs
  .env.example
  mcp-config.example.json
  package.json
  tsconfig.json
```

## Setup

```bash
cd freeze-meta-ads-mcp
npm install
cp .env.example .env
```

Fill `.env`:

```bash
META_APP_ID=your_meta_app_id
META_APP_SECRET=your_meta_app_secret
META_ACCESS_TOKEN=EAAB...
META_API_VERSION=v21.0
DEFAULT_AD_ACCOUNT_ID=act_1234567890
MAX_DAILY_BUDGET_EUR=100
MCP_TRANSPORT=http
MCP_PORT=3000
MCP_HOST=127.0.0.1
MCP_HTTP_PATH=/mcp
```

Never hardcode Meta tokens or secrets in source files, prompts, tests or MCP config committed to a repository.

## Meta App setup

1. Create or select a Meta app in Meta for Developers.
2. Add Marketing API access to the app.
3. Generate a user or system-user access token with the minimum scopes needed for your workflow.
4. Assign the app/user access to the Business Manager, ad account, Page, Instagram actor and assets used by the campaign.
5. Put the token and app credentials in `.env`.

Common permissions:

- `ads_read`: read ad accounts, campaigns and insights.
- `ads_management`: create/update campaigns, ad sets, creatives and ads.
- `business_management`: may be required for Business Manager, asset or system-user access flows.

Production deployments should use a Business Manager system user, token rotation, least-privilege access and secret storage managed by the host platform.

## Run

Build:

```bash
npm run build
```

HTTP MCP transport:

```bash
npm start
```

Endpoint:

```text
http://127.0.0.1:3000/mcp
```

Health check:

```text
http://127.0.0.1:3000/health
```

Stdio transport for local agents:

```bash
MCP_TRANSPORT=stdio npm start
```

Development:

```bash
npm run dev
```

Tests:

```bash
npm test
```

Verify that the configured Meta token can see your ad accounts:

```bash
npm run verify:meta
```

Expected output:

```json
{
  "ok": true,
  "count": 1,
  "accounts": [
    {
      "id": "act_1234567890",
      "account_id": "1234567890",
      "name": "Your Ad Account",
      "currency": "EUR",
      "account_status": 1
    }
  ]
}
```

If this returns an OAuth or permission error, the token is not connected to the Business Manager/ad account that owns the assets.

## Connect to an agent

This MCP connects to your Meta account through `META_ACCESS_TOKEN`. The token must belong to either:

- your Meta user, if you want the server to see the same ad accounts you can access personally; or
- a Business Manager system user, recommended for production/server-to-server use.

For reads, grant at least `ads_read`. For writes and publishing, grant `ads_management`. Use `business_management` when the Business Manager asset setup requires it.

For stdio-based MCP clients, build the project and adapt `mcp-config.example.json`:

```json
{
  "mcpServers": {
    "freeze-meta-ads-mcp": {
      "command": "node",
      "args": ["/absolute/path/to/freeze-meta-ads-mcp/dist/index.js"],
      "env": {
        "MCP_TRANSPORT": "stdio",
        "META_APP_ID": "your_meta_app_id",
        "META_APP_SECRET": "your_meta_app_secret",
        "META_ACCESS_TOKEN": "your_meta_access_token",
        "META_API_VERSION": "v21.0",
        "DEFAULT_AD_ACCOUNT_ID": "act_1234567890",
        "MAX_DAILY_BUDGET_EUR": "100"
      }
    }
  }
}
```

For HTTP-compatible agents, run with `MCP_TRANSPORT=http` and configure the MCP URL as `http://127.0.0.1:3000/mcp`.

## Deploy on Render

The repository root contains a `render.yaml` blueprint with a `freeze-meta-ads-mcp` web service.

Recommended Render settings:

- Root directory: `freeze-meta-ads-mcp`
- Build command: `npm ci --include=dev && npm test`
- Start command: `npm start`
- Health check path: `/health`

Environment variables to set in Render:

```bash
NODE_ENV=production
MCP_TRANSPORT=http
MCP_HOST=0.0.0.0
MCP_HTTP_PATH=/mcp-your-private-random-suffix
META_APP_ID=your_meta_app_id
META_APP_SECRET=your_meta_app_secret
META_ACCESS_TOKEN=your_meta_access_token
META_API_VERSION=v25.0
DEFAULT_AD_ACCOUNT_ID=act_746414519973918
MAX_DAILY_BUDGET_EUR=100
```

Use a private, hard-to-guess `MCP_HTTP_PATH` for your own testing. ChatGPT Developer Mode supports OAuth or no authentication for remote MCP apps, so implement OAuth before publishing this app broadly.

After deploy, your ChatGPT MCP endpoint will be:

```text
https://YOUR-RENDER-SERVICE.onrender.com/mcp-your-private-random-suffix
```

## Tools

### `list_available_assets`

Returns ad accounts, active ad accounts, Business portfolios, Pages, linked Instagram business accounts when available, and optionally ad image hashes for a selected ad account.

Use this before creating drafts when the user has not clearly selected a client/account.

```json
{
  "include_pages": true,
  "include_businesses": true,
  "include_ad_images": false,
  "limit": 50
}
```

To include image hashes for creative creation:

```json
{
  "include_ad_images": true,
  "ad_account_id": "act_746414519973918",
  "limit": 25
}
```

### `list_ad_accounts`

Returns ad accounts available to the configured token.

Input:

```json
{}
```

### `get_campaigns`

Input:

```json
{
  "ad_account_id": "act_1234567890",
  "status": "ACTIVE",
  "limit": 25
}
```

Output includes `id`, `name`, `objective`, `status` and `spend` when available.

### `list_pages`

Returns Facebook Pages available to the token, including `instagram_business_account` when Meta returns it.

```json
{
  "limit": 50
}
```

### `list_ad_images`

Returns ad image hashes for a selected ad account.

```json
{
  "ad_account_id": "act_746414519973918",
  "limit": 25
}
```

### `list_instagram_media`

Returns Instagram business media and can filter by shortcode or post URL. Use it to find the `source_instagram_media_id` needed when creating an ad from an existing Instagram post.

```json
{
  "instagram_user_id": "17841400000000000",
  "shortcode_or_url": "https://www.instagram.com/p/DXqh5pjCM5D/",
  "limit": 50
}
```

### `get_insights`

Input:

```json
{
  "ad_account_id": "act_1234567890",
  "since": "2026-05-01",
  "until": "2026-05-04",
  "level": "campaign"
}
```

Default fields:

```json
["spend", "impressions", "reach", "clicks", "ctr", "cpc", "cpm", "conversions", "cost_per_result"]
```

### `create_campaign_draft`

Always creates or previews `status: "PAUSED"`.

```json
{
  "ad_account_id": "act_1234567890",
  "name": "Freeze Studio - Lead Gen - May",
  "objective": "OUTCOME_LEADS",
  "special_ad_categories": [],
  "dry_run": true
}
```

### `create_adset_draft`

Converts `daily_budget_eur` to Meta minor units (`daily_budget` cents) and forces `status: "PAUSED"`.

```json
{
  "campaign_id": "120000000000000",
  "ad_account_id": "act_1234567890",
  "name": "IT leads - broad",
  "daily_budget_eur": 25,
  "start_time": "2026-06-01T09:00:00.000Z",
  "end_time": "2026-06-10T09:00:00.000Z",
  "billing_event": "IMPRESSIONS",
  "optimization_goal": "LEAD_GENERATION",
  "targeting": {
    "age_min": 18,
    "age_max": 55,
    "geo_locations": {
      "countries": ["IT"]
    }
  },
  "dry_run": true
}
```

### `create_creative_draft`

```json
{
  "ad_account_id": "act_1234567890",
  "page_id": "123456789",
  "instagram_actor_id": "987654321",
  "name": "Freeze Studio creative",
  "message": "Prenota una consulenza e scopri come migliorare le tue campagne.",
  "headline": "Consulenza Meta Ads",
  "description": "Audit e piano operativo.",
  "link_url": "https://example.com/lead",
  "image_hash": "abc123imagehash",
  "call_to_action_type": "SIGN_UP",
  "dry_run": true
}
```

### `create_existing_post_creative_draft`

Creates or previews a creative from an existing Facebook post or Instagram business media. Writes are `dry_run: true` by default.

Facebook existing post:

```json
{
  "ad_account_id": "act_1234567890",
  "page_id": "123456789",
  "name": "Existing Facebook post creative",
  "object_story_id": "123456789_987654321",
  "dry_run": true
}
```

Instagram existing post:

```json
{
  "ad_account_id": "act_1234567890",
  "page_id": "123456789",
  "instagram_user_id": "17841400000000000",
  "source_instagram_media_id": "17900000000000000",
  "name": "Existing Instagram post creative",
  "dry_run": true
}
```

### `create_ad_draft`

Always creates or previews `status: "PAUSED"`.

```json
{
  "ad_account_id": "act_1234567890",
  "adset_id": "120000000000001",
  "creative_id": "120000000000002",
  "name": "Freeze Studio ad",
  "dry_run": true
}
```

### `preview_campaign_plan`

Use this before non-dry-run writes. It returns a readable approval summary, missing fields and risks.

```json
{
  "campaign": {
    "name": "Freeze Studio - Lead Gen - May",
    "objective": "OUTCOME_LEADS"
  },
  "adset": {
    "daily_budget_eur": 25,
    "start_time": "2026-06-01T09:00:00.000Z",
    "targeting": {
      "geo_locations": {
        "countries": ["IT"]
      }
    }
  },
  "creative": {
    "message": "Prenota una consulenza.",
    "headline": "Consulenza Meta Ads",
    "link_url": "https://example.com/lead",
    "call_to_action_type": "SIGN_UP",
    "image_hash": "abc123imagehash"
  },
  "ad": {
    "name": "Freeze Studio ad"
  }
}
```

### `publish_campaign`

This is intentionally separate from creation. It reads current object status first. By default it returns the planned activation without writing because `dry_run` defaults to `true`.

Preview publish:

```json
{
  "campaign_id": "120000000000000",
  "adset_id": "120000000000001",
  "ad_id": "120000000000003",
  "confirm": true
}
```

Real publish:

```json
{
  "campaign_id": "120000000000000",
  "adset_id": "120000000000001",
  "ad_id": "120000000000003",
  "confirm": true,
  "dry_run": false
}
```

Without `confirm: true`, the tool rejects the request and performs no writes. Without `dry_run: false`, it performs no writes.

## Resources

- `meta-ads://policy-notes`
- `meta-ads://supported-objectives`
- `meta-ads://default-campaign-template`

## Prompts

- `create_lead_gen_campaign_brief`
- `analyze_campaign_performance`
- `generate_client_report_summary`

## Safety model

The server follows a two-phase workflow:

1. If the account/Page/Instagram actor is unclear, call `list_available_assets` and ask the human to choose.
2. Draft and preview with `dry_run: true`.
3. Create paused objects only after human approval.
4. Publish only after a separate `publish_campaign` call with `confirm: true` and `dry_run: false`.

No create tool can set `ACTIVE`. The payload builders force `PAUSED`, ignoring any user attempt to publish during creation.

## Meta API notes and TODOs

Meta Marketing API behavior can vary by objective, API version, account setup and destination type. This server keeps wrappers clear and conservative.

Known integration checks before production launch:

- Verify the exact `promoted_object` required for your objective and conversion location.
- Verify lead form, Page and Instagram actor permissions for the selected account.
- Verify video creative requirements for your placements. The wrapper supports `video_data`, but some setups need extra fields such as thumbnails or destination-specific data.
- Verify campaign spend nested under `insights.date_preset(lifetime){spend}` for your API version. If unavailable, use `get_insights`.
- Extend targeting validation if your team uses custom audiences, Advantage+ audience, regulated categories or locale-specific restrictions.

## References

- Official MCP TypeScript SDK: https://ts.sdk.modelcontextprotocol.io/
- MCP server guide: https://ts.sdk.modelcontextprotocol.io/documents/server.html
- Meta Marketing API docs: https://developers.facebook.com/docs/marketing-api/
