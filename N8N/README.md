# N8N MCP Server

Server MCP chiamato `N8N` con una tool/action:

- `SendToN8nWebhook`

La tool valida i dati finali approvati del post, include il riferimento al design Canva creato e inoltra una `POST` JSON al webhook n8n. Non invia file binari: l'eventuale export del file reale viene gestito dal workflow n8n.

```text
https://tonyfreeze.app.n8n.cloud/webhook-test/create-post
```

## File

- `src/index.ts`: sorgente TypeScript del server.
- `src/payload.ts`: validazione e costruzione del payload inviato a n8n.
- `dist/index.js`: build JavaScript del server.
- `dist/payload.js`: build JavaScript della validazione payload.
- `scripts/verify-http.mjs`: smoke test per verificare che `SendToN8nWebhook` sia visibile in `tools/list`.
- `tests/payload.test.mjs`: test della validazione del payload Canva.
- `package.json`: script e metadati del progetto.
- `tsconfig.json`: configurazione TypeScript.
- `.env.example`: variabili ambiente supportate.
- `mcp-config.example.json`: esempio per client MCP locali via `stdio`.
- `agent-instructions.md`: istruzioni operative per un agente ChatGPT.

## Variabili ambiente

| Variabile | Obbligatoria | Default | Descrizione |
| --- | --- | --- | --- |
| `MCP_TRANSPORT` | No | `stdio` | Usa `stdio` per client locali, `http` per endpoint remoto. |
| `HOST` | No | `127.0.0.1` | Host del server HTTP. |
| `PORT` | No | `3000` | Porta del server HTTP. |
| `MCP_HTTP_PATH` | No | `/mcp` | Path dell'endpoint MCP HTTP. |
| `MCP_SERVER_BEARER_TOKEN` | No | vuoto | Token bearer in ingresso per proteggere il server HTTP. |
| `N8N_WEBHOOK_URL` | No | webhook richiesto | URL del webhook n8n. |
| `N8N_BEARER_TOKEN` | No | vuoto | Token bearer in uscita verso n8n, solo se il webhook lo richiede. |
| `WEBHOOK_TIMEOUT_MS` | No | `20000` | Timeout della POST verso n8n. |

## Esecuzione locale via stdio

Installa prima le dipendenze:

```bash
cd "/Users/antoniobaccaro/Documents/New project/N8N"
npm install
npm test
npm run build
node dist/index.js
```

In un client MCP locale puoi usare una configurazione simile a `mcp-config.example.json`.

## Sviluppo TypeScript

Se hai `npm` disponibile:

```bash
cd "/Users/antoniobaccaro/Documents/New project/N8N"
npm install
npm test
npm run typecheck
npm run build
npm start
```

## Esecuzione HTTP locale

```bash
cd "/Users/antoniobaccaro/Documents/New project/N8N"
MCP_TRANSPORT=http HOST=127.0.0.1 PORT=3000 node dist/index.js
```

Endpoint MCP:

```text
http://127.0.0.1:3000/mcp
```

Health check:

```text
http://127.0.0.1:3000/health
```

Verifica che la tool sia pubblicata in `tools/list`:

```bash
MCP_ENDPOINT=http://127.0.0.1:3000/mcp npm run verify:http
```

## Deploy per Custom MCP in ChatGPT

### Opzione consigliata: Render

Il repo contiene un `render.yaml` nella root del progetto che configura il servizio `n8n-mcp` usando la cartella `N8N`.

1. Pubblica questo progetto su GitHub.
2. Vai su Render e crea un nuovo Blueprint dal repo.
3. Render usera' `render.yaml` e chiedera' i valori segnati come `sync: false`.
4. Imposta `MCP_SERVER_BEARER_TOKEN` con un token lungo se vuoi proteggere l'endpoint MCP.
5. Lascia vuoto `N8N_BEARER_TOKEN` se il webhook n8n non richiede bearer auth.
6. Dopo il deploy, l'endpoint remoto sara':

```text
https://<nome-servizio>.onrender.com/mcp
```

Health check:

```text
https://<nome-servizio>.onrender.com/health
```

Verifica remota dopo il deploy:

```bash
cd "/Users/antoniobaccaro/Documents/New project/N8N"
MCP_ENDPOINT=https://<nome-servizio>.onrender.com/mcp npm run verify:http
```

Se hai configurato `MCP_SERVER_BEARER_TOKEN`, esporta la stessa variabile prima della verifica.

### Deploy generico

1. Deploya questo progetto su un runtime Node.js 18.17+.
2. Avvia il server in modalità HTTP:

```bash
MCP_TRANSPORT=http HOST=0.0.0.0 PORT=3000 node dist/index.js
```

3. Pubblica il servizio dietro HTTPS.
4. Usa come URL MCP remoto:

```text
https://tuo-dominio.example/mcp
```

5. Se imposti `MCP_SERVER_BEARER_TOKEN`, configura lo stesso bearer token nel client ChatGPT/Custom MCP.
6. Se il webhook n8n richiede autenticazione, imposta `N8N_BEARER_TOKEN` sul server.

### Deploy Docker

Puoi anche usare `N8N/Dockerfile`:

```bash
cd "/Users/antoniobaccaro/Documents/New project/N8N"
docker build -t n8n-mcp .
docker run -p 3000:3000 \
  -e MCP_TRANSPORT=http \
  -e HOST=0.0.0.0 \
  -e PORT=3000 \
  n8n-mcp
```

## Input tool

I campi testuali esistenti restano supportati. `caption` e `fileName` sono obbligatori e non vuoti; per mantenere il contratto precedente anche `tema`, `piattaforma`, `tono` e `cta` sono validati come stringhe non vuote. Devi fornire almeno uno tra `canvaDesignId` e `canvaDesignLink`.

```json
{
  "tema": "string",
  "piattaforma": "string",
  "tono": "string",
  "cta": "string",
  "caption": "string",
  "fileName": "string",
  "canvaDesignId": "string | null",
  "canvaDesignLink": "string | null"
}
```

Il body inviato a n8n contiene questi campi:

```json
{
  "tema": "...",
  "piattaforma": "...",
  "tono": "...",
  "cta": "...",
  "caption": "...",
  "fileName": "...",
  "canvaDesignId": "...",
  "canvaDesignLink": null
}
```

Se `canvaDesignId` o `canvaDesignLink` non sono presenti o sono vuoti, vengono normalizzati a `null`. Se entrambi sono `null`, la tool restituisce `success: false` con `status: 400`.

## Esempio di chiamata MCP

```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "method": "tools/call",
  "params": {
    "name": "SendToN8nWebhook",
    "arguments": {
      "tema": "Lancio nuova promo primavera",
      "piattaforma": "Instagram",
      "tono": "amichevole e diretto",
      "cta": "Prenota ora",
      "caption": "La primavera e' il momento giusto per ripartire: scopri la nostra nuova offerta e prenota il tuo posto.",
      "fileName": "promo-primavera-instagram.png",
      "canvaDesignId": "DAGabc123",
      "canvaDesignLink": "https://www.canva.com/design/DAGabc123/view"
    }
  }
}
```

Risposta tool:

```json
{
  "success": true,
  "status": 200,
  "message": "Webhook n8n chiamato correttamente.",
  "responseBody": {
    "ok": true
  }
}
```

In caso di errore la tool restituisce sempre `success: false`, uno `status`, un `message` leggibile e, se disponibile, `responseBody`.
