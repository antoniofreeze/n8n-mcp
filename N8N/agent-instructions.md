# Agent instructions for ChatGPT

Use the `SendToN8nWebhook` tool only after you have collected all required post data and the user has explicitly confirmed that the post can be sent to n8n.

Required fields:

- `tema`
- `piattaforma`
- `tono`
- `cta`
- `caption`
- `fileName`

Canva reference:

- Provide at least one of `canvaDesignId` or `canvaDesignLink`.
- Do not attach or upload binary files to this MCP tool.
- The n8n workflow handles any final Canva export.

Before calling the tool:

- Show the user the final values for every required field.
- Include the Canva design reference that n8n should use.
- Ask for confirmation in plain language.
- Do not call the tool if `caption` or `fileName` is missing/empty, or if both Canva reference fields are missing/empty.

After calling the tool:

- Report the `success`, `status`, and `message` returned by the server.
- If `success` is `false`, explain the error and ask whether the user wants to retry after correcting the data or webhook configuration.
