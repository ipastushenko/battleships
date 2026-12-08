# Battleship

Classic 10x10 sea battle game.

| Folder        | What                                   |
|---------------|----------------------------------------|
| `server/`     | Node.js + TypeScript (Express, Socket.IO) |
| `client-web/` | React + Vite web client                |

Each folder is an independent project. Clients talk to the server only over
HTTP / Socket.IO; connection settings come from `.env` files.
Future clients (mobile, desktop) go into sibling folders.

## Development (Docker)

```bash
cp .env.example .env
cp server/.env.example server/.env
cp client-web/.env.example client-web/.env
docker compose up --build
```

- Server: http://localhost:3000/api/health
- Web client: http://localhost:5173

Before the first start, put a random secret into `server/.env` (the server refuses
to start with a missing or short one):

```bash
openssl rand -base64 48   # paste as JWT_SECRET=...
```

Node is not needed on the host. To add a package:

```bash
docker compose run --rm server npm install <pkg>
docker compose run --rm client-web npm install <pkg>
```

After changing dependencies, rebuild: `docker compose up --build -V`
(`-V` recreates the `node_modules` volumes).

Type check:

```bash
docker compose exec server npm run typecheck
docker compose exec client-web npm run typecheck
```

## Sign-in, ranked games, leaderboard

- **Guests** enter a name and play unrated games (rooms, quick match, vs computer).
- **Accounts** sign in with Google. They get an Elo rating (start 1000), can play
  **ranked matches** (the only games that change ratings) and appear on the
  **leaderboard** after their first ranked game. A guest who signs in keeps their games.
- Ranked games have a clock: `RANKED_PLACEMENT_SEC` to place the fleet,
  `RANKED_TURN_SEC` per shot. Whoever runs out of time loses, also while offline.

### Local testing without Google

Set `DEV_LOGIN_ENABLED=true` in `server/.env` and `VITE_DEV_LOGIN=true` in
`client-web/.env`, then recreate the containers
(`docker compose up -d --force-recreate server client-web`). The welcome page shows a
"Dev account name" form: the same name always signs in to the same account.
The server refuses to start with dev sign-in in production (`NODE_ENV=production`).

### Google sign-in

1. In [Google Cloud Console](https://console.cloud.google.com/apis/credentials)
   create an **OAuth client ID** of type **Web application** (configure the OAuth
   consent screen first if asked).
2. Under **Authorized JavaScript origins** add `http://localhost:5173`
   (and your real origin for production). No redirect URI is needed.
3. Put the client ID (`….apps.googleusercontent.com`) into both
   `GOOGLE_CLIENT_ID` in `server/.env` and `VITE_GOOGLE_CLIENT_ID` in `client-web/.env`.
4. Recreate the containers: `docker compose up -d --force-recreate server client-web`.

Check: play a game as a guest, then use **sign in** in the top bar and choose your
Google account. The bar should show your name with "Rating 1000", and the finished
game's link should still open as yours. Only Google's account id (`sub`) and first
name are used; the email address is not stored.

In production set `COOKIE_SECURE=true` (HTTPS only) so the refresh-token cookie
is never sent over plain HTTP.
