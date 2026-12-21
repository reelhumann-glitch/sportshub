# SportsHub 1.0.1 for Docker

Run one private SportsHub installation per container. Linux AMD64 and ARM64 images include the same catalog, stream and artwork code as the self-hosted Worker. No Cloudflare or GitHub account is required. You need Docker with Compose v2, an AIOStreams manifest containing sports add-ons and network access to your providers.

## Quick start

Use the [Docker wizard](https://reelhumann-glitch.github.io/sportshub/docker.html) to download sportshub.env and rename it to `.env`. Save [compose.yaml](https://raw.githubusercontent.com/reelhumann-glitch/sportshub/main/compose.yaml) beside it. Alternatively run these commands in a new directory on a Linux Docker host.

```sh
curl -fsSLo compose.yaml https://raw.githubusercontent.com/reelhumann-glitch/sportshub/main/compose.yaml
umask 077
printf 'ADMIN_PASSWORD=%s\n' "$(openssl rand -hex 24)" > .env
docker compose up -d --wait
docker compose ps
```

1. Open [the setup page](http://127.0.0.1:7000/configure) on the server. Sign in as **admin** using the password in `.env`. For a different device set the addresses below first.
2. Paste your trusted AIOStreams manifest ending in `/manifest.json`. Use a reachable hostname. Inside Docker, localhost points to the SportsHub container. Services on the same Docker network can use a service name such as `http://aiostreams:3000/…/manifest.json`.
3. Choose your catalogs, optional Favourites, time zone, clock, language and resolution. Save and copy the private manifest link into Nuvio. Revisit `/configure` to edit the same installation. Leave the manifest blank to keep your current provider.
4. Refresh the add-on in your player after changing rows. If you change the external address, copy the new link into the player.

## Networking and settings

Compose reads these values from `.env`. Run `docker compose up -d` after edits.

| Setting | Default | Meaning |
| --- | --- | --- |
| ADMIN_PASSWORD | required | At least 12 characters. Use a unique random password. |
| BIND_IP | 127.0.0.1 | Host interface for port 7000. For trusted LAN access use your server’s private IP, e.g. 192.168.1.100. |
| PUBLIC_URL | request origin over HTTP | Address reachable by the player, e.g. http://192.168.1.100:7000 or https://sports.example.com without a subpath. |
| TZ | America/Toronto | Initial time zone. Saved wizard preferences take precedence. |
| CACHE_MB | 128 | Cached payload budget, 1–4096 MiB. Expired entries and oldest writes are evicted first. SQLite can retain freed pages for reuse. |
| PREWARM_SECONDS | 0 | Disabled. Set 60–86400 to refresh enabled Live Now and Upcoming Today rows on startup and periodically. This adds upstream requests. Individual feeds keep their normal cache lifetimes. |
| SPORTSHUB_TAG | 1.0.1 | The image also has v1.0.1 and latest tags. |

**Keep this a private installation.** HTTP exposes credentials on the network. Use HTTPS for remote connections or players requiring secure URLs. Protect the admin interface and limit access to trusted devices, preferably using a private network or VPN. Keep the install link, proxy logs, volume and .env private. The install link grants add-on access. The provider URL is stored in the local settings file. Only use trusted sources.

For Caddy on the same host, leave BIND_IP at 127.0.0.1, set PUBLIC_URL=https://sports.example.com and use your domain in the Caddyfile.

```caddyfile
sports.example.com {
    reverse_proxy 127.0.0.1:7000
}
```

In Nginx Proxy Manager, use your domain, enable SSL and forward HTTP to the reachable SportsHub host on port 7000. If the proxy also runs in Docker, put both containers on a shared network and forward to `sportshub:7000`. Keep PUBLIC_URL set to the external HTTPS origin. A proxy container's loopback address cannot reach the host service.

## Portainer

Choose **Stacks → Add stack → Web editor**, name the stack sportshub and paste [compose.yaml](../compose.yaml). Under Environment variables add ADMIN_PASSWORD, BIND_IP and PUBLIC_URL as above, or load the wizard's .env. Deploy the stack, then open your server address followed by /configure. Keep the same stack and volume name when updating. To update, pull the new image and redeploy the stack.

## Updates and backups

For manual upgrades choose a published tag in .env, then run `docker compose pull && docker compose up -d --wait`. To roll back, set the earlier tag and repeat. For optional automatic updates set SPORTSHUB_TAG=latest and schedule this example in the Docker host user's crontab, adjusting the path and ensuring Docker is in PATH.

```cron
15 4 * * * cd /opt/sportshub && docker compose pull && docker compose up -d --wait
```

The named volume at /app/data preserves settings.json and cache.sqlite. Stop the container before backing up the volume and .env. Restore them before starting the replacement. Avoid `docker compose down -v` unless you intend to erase your settings. A bind mount must be writable by UID 1000.

## Troubleshooting

- Check `docker compose ps` and `docker compose logs --tail=50 sportshub`. GET /healthz checks the server independently of upstream providers.
- A login prompt on /configure is expected. A 403 on save usually means PUBLIC_URL differs from the browser's origin. Include the port for nonstandard ports.
- If the player shows no artwork, confirm it can reach PUBLIC_URL. For empty lists confirm your AIOStreams setup exposes sports catalogs, then try less restrictive filters.
- Devices using a 32-bit OS need a supported 64-bit Linux installation. For local builds use a checkout of main with .env and run `docker compose -f compose.yaml -f docker/compose.build.yaml up -d --build`. The original v1.0.0 source tag predates Docker support.

## Maintainers

The [Docker workflow](../.github/workflows/docker.yml) runs both native architectures on stable release publication or a manual run on main. It tests the server and Compose health before publishing version tags and latest to GHCR. Match the release tag to the package version. For a local check run `npm ci`, `node --test` and `node docker/check.mjs` using Node 24 with port 7000 free.
