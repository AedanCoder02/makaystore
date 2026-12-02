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
