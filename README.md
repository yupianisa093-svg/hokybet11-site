# Hokybet11 website

Static, responsive HTML/CSS/JavaScript preview. Pages and controls are local
examples only; login, registration, games, chat, notifications, and
banking were previously examples. NexusGGR and SEAMLESS routes are now served
by the Cloudflare Worker.

## GitHub Pages

Every push to `main` deploys the site through the workflow in
`.github/workflows/pages.yml`. Keep API credentials out of this repository;
configure them as repository secrets when a backend integration is added.

## Lobby and API

- `GET /lobby` - provider filter, game grid, and iframe player
- `GET /api/providers` - NexusGGR `provider_list`
- `GET /api/games?provider=X` - NexusGGR `game_list`
- `POST /api/launch` - NexusGGR `game_launch`
- `POST /gold_api` - SEAMLESS `user_balance` and `transaction`

NexusGGR requests are JSON POST requests to `VPS_API_URL` with a `method`
field. Agent credentials stay in Worker bindings.

Configure `AGENT_CODE`, `AGENT_TOKEN`, `AGENT_SECRET`, `DB`, and
`VPS_API_URL`. Apply `schema.sql` to the D1 database before deployment.
`/gold_api` verifies `agent_secret` and `agent_code`; `txn_id` is the
idempotency key and repeated transactions return the stored balance.
