# Agent instructions for ChatGPT

Use the `SendToN8nWebhook` tool only after you have collected all required post data and the user has explicitly confirmed that the post can be sent to n8n.

Required fields:

- `tema`
- `piattaforma`
- `tono`
- `cta`
- `caption`
- `fileName`

Before calling the tool:

- Show the user the final values for every required field.
- Ask for confirmation in plain language.
- Do not call the tool if any field is missing, empty, or still uncertain.

After calling the tool:

- Report the `success`, `status`, and `message` returned by the server.
- If `success` is `false`, explain the error and ask whether the user wants to retry after correcting the data or webhook configuration.
