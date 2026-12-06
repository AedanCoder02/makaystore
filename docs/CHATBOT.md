# Sales chatbot (n8n + Gemini)

```
SalesChat widget ──POST /api/chatbot──▶ Next.js proxy ──webhook──▶ n8n
                                                                    │
                     GET /api/chatbot/catalog ◀── Load catalog ─────┤
                                                                    ▼
                                         Sales agent (gemini-4-hydrogen + memory)
                                                                    │
                       { reply } ◀──────────── Respond to Webhook ◀─┘
```

- `src/components/SalesChat.tsx` + `src/styles/chatbot.css`: floating chat on storefront pages (hidden in the back office). Conversation is kept per browser tab.
- `src/app/api/chatbot/route.ts`: validates the message, rate limits (15/min per visitor), adds the shopper's active member discount, forwards to n8n with the shared secret.
- `src/app/api/chatbot/catalog/route.ts` / `src/lib/chatbot.ts`: products, memberships (plans, benefits, discount rates), upcoming events (seats left), beach reservations, payment methods and how to buy. Requires the shared secret header. Bank/wallet details are never included; the bot sends people to Checkout.
- `n8n/makay-sales-chatbot.json`: importable workflow (Webhook -> Load catalog -> AI Agent with Google Gemini + Simple Memory -> Respond). Sales rules live in the agent's system message.

## Env (Vercel)

| Var | Value |
| --- | --- |
| `N8N_CHAT_WEBHOOK_URL` | Production URL of the workflow's Webhook node |
| `CHATBOT_SHARED_SECRET` | Long random string; same value as the n8n Header Auth credential `x-makay-chatbot-secret` |

The widget only renders when both are set.

## n8n credentials

- Header Auth `Makay chatbot secret`: name `x-makay-chatbot-secret`, value = `CHATBOT_SHARED_SECRET`. Used by the Webhook and the Load catalog request.
- Google Gemini (PaLM) API: AI Studio key, for the Gemini node.

Model: `gemini-4-hydrogen` (fast, cheapest Gemini 4 tier, fits short sales chat). Change it on the Gemini node.

## Security

| Layer | Protection |
| --- | --- |
| Site proxy `/api/chatbot` | Same-origin requests only; 15 msgs/min per session and 60 per 10 min per IP; 1000-char messages with control/invisible characters stripped; `page` limited to a plain path because it reaches the system prompt; n8n URL and secret stay server-side. |
| Widget | Replies render as text; only links to this site are clickable, so a manipulated reply can't show a phishing link. |
| Catalog `/api/chatbot/catalog` | Requires the shared secret; never includes bank/wallet details, costs or customer data. |
| n8n webhook | Header Auth with the shared secret; 60 s execution timeout. |
| Agent | Customer text wrapped in `<<< >>>` and treated as data; system rules forbid revealing the prompt, role changes, inventing discounts, confirming payments/orders, asking for card/OTP/passwords, off-site links and off-topic content; max 3 iterations; memory capped at 12 messages per session. Any agent error answers with a safe fallback message. |
| Gemini | Safety filters block medium+ harassment, hate, sexual and dangerous content. Key restricted to the Generative Language API with a budget alert in Google Cloud. |

Rotating the shared secret: update the n8n credential `Makay chatbot secret` and Vercel `CHATBOT_SHARED_SECRET` together, then redeploy.

## Two sites, one workflow

Guacuco and La Marina use the same n8n workflow. Each site's `/api/chatbot` sends `location` (`guacuco` or `la_marina`); the Load catalog node picks that site's `/api/chatbot/catalog`, and the agent's intro uses the catalog's store name. Both Vercel projects need the same `N8N_CHAT_WEBHOOK_URL` and `CHATBOT_SHARED_SECRET`. Re-import `n8n/makay-sales-chatbot.json` (or edit the two nodes) before turning the widget on for La Marina, or La Marina visitors get Guacuco's catalog.
