# Taysir System

> System for managing online quran academies.

## Production deployment

Production runs on the VPS in `/opt/taysir` with Docker Compose. Deployments are driven by GitHub Actions; do not build or copy source files from a local machine.

### Pipeline

- `.github/workflows/ci.yml` runs on pull requests to `master`: installs dependencies, applies migrations to a temporary PostgreSQL service, runs TypeScript checks, tests, and a production build.
- `.github/workflows/deploy.yml` runs on every push to `master` (and manually via **Actions → Deploy Production → Run workflow**):
  1. Runs the same verification suite.
  2. Builds the Docker image once and pushes it to GHCR as `ghcr.io/<owner>/<repo>:<git-sha>` and `:latest`.
  3. Connects to the VPS over SSH, runs `git fetch`/`git reset --hard` in `/opt/taysir`, renders nginx configs, pulls the SHA-tagged image, and backs up `academy_app` to `/opt/taysir/backups/` (last 10 kept).
  4. Runs `prisma migrate deploy` in a one-off `app` container.
  5. Recreates the stack with `docker compose up -d --wait`, tests/reloads nginx, and verifies `https://<DOMAIN>/api/health`.
  6. On failure, collects logs and rolls `app`/`wss`/`worker` back to the previous SHA-tagged image. Database migrations are not reverted automatically; restore the pre-deploy dump if needed.

Runtime containers: `app` (Next.js), `wss` (Socket.IO), `worker` (BullMQ/WhatsApp), `postgres`, `redis`, `evolution-api`, and `nginx`. All app containers use the same image and the `/app/uploads` volume.

### GitHub configuration

Repository **Settings → Secrets and variables → Actions**:

| Type | Name | Purpose |
| --- | --- | --- |
| Secret | `VPS_HOST` | VPS hostname or IP |
| Secret | `VPS_USER` | SSH user on the VPS (must be in the `docker` group and able to run git in `/opt/taysir`) |
| Secret | `VPS_SSH_KEY` | Private SSH key for `VPS_USER` |
| Secret | `GHCR_TOKEN` | GitHub token/PAT with `read:packages` for pulling the image on the VPS |
| Variable | `NEXT_PUBLIC_APP_URL` | Public app URL (required, e.g. `https://example.com`) |
| Variable | `NEXT_PUBLIC_WS_URL` | Public WebSocket URL (required, e.g. `wss://example.com`) |
| Variable | `NEXT_PUBLIC_MIXPANEL_TOKEN` | Optional Mixpanel token |
| Variable | `GHCR_USER` | Optional GHCR username associated with `GHCR_TOKEN`; defaults to the triggering GitHub actor |
| Variable | `VPS_PORT` | Optional SSH port; defaults to `22` |

### One-time VPS setup

The VPS needs Docker Engine with the Compose plugin (`docker compose version`), `git`, `curl`, and `openssl`; `VPS_USER` must be able to run git in `/opt/taysir` and Docker without interactive sudo (for example, membership in the `docker` group).

The workflows expect `/opt/taysir` to be a git clone of this repository on `master`, plus three untracked env files. If migrating from the old rsync deployment:

```bash
# On the VPS: preserve secrets/uploads, stop old containers without deleting volumes
mkdir -p /root/taysir-env-backup
cp /opt/taysir/.env* /root/taysir-env-backup/
cp -a /opt/taysir/uploads /root/taysir-env-backup/uploads
docker compose -f /opt/taysir/docker-compose.prod.yml down --remove-orphans
mv /opt/taysir /opt/taysir-legacy

# Generate a read-only deploy key for VPS -> GitHub, then add the .pub to
# repository Settings -> Deploy keys (read-only)
ssh-keygen -t ed25519 -C "taysir-vps" -f ~/.ssh/taysir_deploy -N ""

# Clone using that key
GIT_SSH_COMMAND="ssh -i ~/.ssh/taysir_deploy" \
  git clone git@github.com:mostafakamar2308/taysir-system.git /opt/taysir

cp /root/taysir-env-backup/.env* /opt/taysir/
cp -a /root/taysir-env-backup/uploads /opt/taysir/uploads
mkdir -p /opt/taysir/backups /opt/taysir/certbot/www /opt/taysir/nginx/conf.d
```

Create the SSH key pair used by GitHub Actions to connect to the VPS, add its public key to `VPS_USER`'s `~/.ssh/authorized_keys`, and store the private key as `VPS_SSH_KEY`:

```bash
ssh-keygen -t ed25519 -C "taysir-actions" -f ~/.ssh/taysir_actions -N ""
```

Required runtime files on the VPS (never commit them):

- `/opt/taysir/.env`: at least `DOMAIN`, `BASE_DOMAIN`, `POSTGRES_PASSWORD`, and `REDIS_PASSWORD`.
- `/opt/taysir/.env.production`: the application's runtime environment (`DATABASE_URL`, `JWT_SECRET`, `ENCRYPTION_KEY`, Redis/Evolution URLs and keys, `VAPID_SUBJECT`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, business settings, etc.). `REDIS_PASSWORD` must match the value in `.env`. VAPID keys are read at server runtime, not baked into the image; the legacy `NEXT_PUBLIC_VAPID_PUBLIC_KEY` name is still accepted as a runtime fallback. Validate the pair with `pnpm check:push`.
- `/opt/taysir/.env.evolution.production`: Evolution API runtime environment, including its `DATABASE_CONNECTION_URI` and API key matching the app's `EVOLUTION_GLOBAL_API_KEY`.

The existing PostgreSQL/Redis/Evolution volumes and `/etc/letsencrypt` certificates survive the migration. A fresh VPS must have a valid certificate at `/etc/letsencrypt/live/<DOMAIN>-0001/` before the first deployment so nginx can start and the HTTPS smoke test can pass; with DNS pointing at the VPS and port 80 free, bootstrap it once with:

```bash
set -a; . /opt/taysir/.env; set +a
docker run --rm -p 80:80 \
  -v /etc/letsencrypt:/etc/letsencrypt \
  certbot/certbot certonly --standalone \
  --cert-name "${DOMAIN}-0001" \
  -d "$DOMAIN" -d "$BASE_DOMAIN" \
  --non-interactive --agree-tos --register-unsafely-without-email
```

Manual recovery operations remain available via `scripts/restore-backup.sh` and `scripts/ssl.sh`.
