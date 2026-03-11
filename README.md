# AI Business Card Telegram Bot

Telegram bot + OpenAI workflow for:
- Creating business card design drafts
- Generating business card mockup image previews
- Editing/updating drafts
- Generating print price list with type, quantity, and subtotal

## Features

- Chat naturally to create first card preview image
- Send another message to revise/update existing design preview
- Ask pricing naturally (example: "How much for matte 500?")
- `/show` view latest internal design spec (optional)
- `/types` show print types and unit prices

## Tech

- Node.js
- Telegraf (Telegram bot framework)
- OpenAI API (Responses API)

## Setup

1. Install Node.js 18+.
2. Create Telegram bot token via BotFather.
3. Copy env template:
   - Windows PowerShell: `Copy-Item .env.example .env`
4. Fill `.env` values:
   - `TELEGRAM_BOT_TOKEN`
   - `OPENAI_API_KEY`
   - Optional: `OPENAI_MODEL`
   - Optional: `OPENAI_IMAGE_MODEL` (default `gpt-image-1`)
5. Install packages:
   - `npm install`
6. Start bot:
   - `npm start`

## Command examples

- `Design a modern minimal business card for a cafe owner with QR code`
- `Change colors to black and gold, make typography more elegant`
- `How much for matte 500 cards?`
- `/types`
- `/show`

## Price list defaults

Configured in `src/pricing.js`:
- `matte`: $1.50 / pcs
- `glossy`: $1.80 / pcs
- `pvc`: $2.70 / pcs

Update these values to match your real print costs.

## Troubleshooting

- `ENOTFOUND`:
   - DNS/network issue while reaching Telegram/OpenAI.
   - Check internet connection, DNS settings, proxy, and firewall rules.

- `409 Conflict: terminated by other getUpdates request`:
   - The same Telegram bot token is already being used by another running bot instance.
   - Stop all other instances (local machine, server, PM2, Docker, or another developer machine).
   - Then run `npm start` again.
