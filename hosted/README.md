# Sport-O-Hub hosted beta

[Open Sport-O-Hub](https://sportshub-hosted-beta.sportshub-live.workers.dev/) to create your private Nuvio link. Use your management link to edit an existing profile. The service handles updates automatically.

The instructions below are for service operators.

## Active profiles

Run this private report from the repository root with Cloudflare access.

```sh
npx wrangler d1 execute PROFILES --remote --config wrangler.hosted.toml --command "SELECT * FROM hosted_activity ORDER BY utc_day DESC"
```

The report shows up to 30 UTC days. DAU counts distinct profiles with a successful catalog response that day. WAU counts distinct profiles across that day and the preceding six days. Automatic refreshes and empty successful catalogs count. These figures measure profile use, including shared installs, and cannot confirm playback. Today is in progress and the first seven days include a partial launch day. No activity is inferred from earlier activations.

Each successful request contributes to the seven windows ending today through six days from today. Each window uses a separate SHA-256 digest of its end date and the random 192-bit install token. The activity tables store no profile IDs, raw tokens, IPs, catalog names or viewing history. Treat temporary hashes as pseudonymous. Expired keys are removed when the next active day opens a new window. Anonymous totals survive profile deletion. Only query the report view for current counts because raw totals include unfinished future windows.

## Hosted diagnostics

Run these private D1 queries using the same Wrangler command above.

```sql
SELECT * FROM hosted_usage ORDER BY day DESC;
SELECT * FROM hosted_diagnostics ORDER BY day DESC, route, outcome;
SELECT day, sum(hits) AS lookups,
  round(100.0*sum(CASE WHEN outcome='available' THEN hits ELSE 0 END)/sum(hits),1) AS available_pct
FROM hosted_diagnostics WHERE route='stream' GROUP BY day ORDER BY day DESC;
```

Stream DAU and rolling WAU count profiles requesting stream lists, including failed lookups and possible prefetches. Availability means at least one returned option. Playback, watch time and player failures are invisible. Affected profiles include HTTP errors for valid profiles and lookups with at least one detected upstream stream failure, even if another source worked. Empty lists alone do not imply an error.

Stream requests and handled HTTP failures are counted individually. Other successes use a 5% random sample marked sample. Compare timings within each group. Slow means at least 3 seconds to prepare the response. Timings include upstream waits. The Worker cannot record hard resource terminations or infer CPU usage from elapsed time. Check Cloudflare invocation metrics separately. Invalid profiles, setup and manifests are excluded.

UTC reports retain 30 days, with no backfill. Each metric uses independent temporary window hashes. Cleanup runs on new diagnostic buckets. Background writes are best effort. Set HOSTED_DIAGNOSTICS=off on the hosted Worker to stop diagnostics while preserving catalog activity tracking.

## Deployment

The beta uses a separate Worker and D1 database. The personal Worker continues to use `wrangler.toml`.

For a new hosted deployment, copy `wrangler.hosted.example.toml` to `wrangler.hosted.toml`. Set your Worker name and create a D1 database with `npx wrangler d1 create <database-name>`. Put its name and ID in the configuration. Run the migrations and deployment from the repository root. Set `HOSTED_PROFILE_KEY` as a Worker secret using `npx wrangler secret put HOSTED_PROFILE_KEY --config wrangler.hosted.toml`.

```sh
npm test
npx wrangler d1 migrations apply PROFILES --remote --config wrangler.hosted.toml
npx wrangler deploy --config wrangler.hosted.toml --keep-vars
```

Existing install URLs keep working across deployments. Keep the `HOSTED_PROFILE_KEY` secret in place. It encrypts profile URLs and is required to read the existing database. Keep an encrypted recovery copy of the key in the operator’s secret manager.

Users can update their selection or replace their upstream manifest using the management link. Deleting a profile revokes its install link. Manifest requests contain the current selection each time Nuvio checks for changes.
