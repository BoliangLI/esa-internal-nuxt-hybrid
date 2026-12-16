# ESA Nuxt Hybrid Rendering Template

A hybrid rendering reference template built with Nuxt 4 and Nitro `routeRules` for Alibaba Cloud ESA Pages (zero-config via `esa-pcg-cli`).

## Routes Included

| Route | Strategy | Mechanism |
| --- | --- | --- |
| `/` | SSG | `routeRules: { '/': { prerender: true } }` |
| `/ssg` | SSG | `routeRules: { '/ssg': { prerender: true } }` |
| `/isr` | ISR | `routeRules: { '/isr': { isr: 10, headers: { 'Cache-Tag': 'isr-demo' } } }` (time-based revalidation) |
| `/ssr` | SSR | `routeRules: { '/ssr': { ssr: true } }` with `useRequestHeaders()` |
| `/streaming` | Streaming | Immediate SSR shell paired with Nitro `sendStream` NDJSON endpoint (`/api/stream`) |
| `/image` | Image | `@nuxt/image` (`/_ipx`) proxied to ESA PCG image optimization |
| `/api-demo` | API Routes | Interactive workbench for `GET /api/time` and `POST /api/echo` |
| `/csr` | CSR + Cookie | `routeRules: { '/csr': { ssr: false } }` with reactive `useCookie` persistence |
| `/layers` | Local Layer | Page and middleware from `features/observatory`. Follow the navigation guard link to see the redirect. |
| `/api/layer-snapshot` | Native SWR | Nitro middleware sets the source in the body and header. Read before and after the five-second TTL to compare snapshots. |

## Development

Use Node.js 22 or newer.

```bash
npm ci
npm run dev
```

## ESA PCG Build & Local Preview (Zero-Config)

```bash
npx pcg build --framework nuxt
npx pcg serve --port 3000
```

## Refresh `/revalidate`

The page has a 60-second TTL and one application tag, `revalidate-demo`.
Each method has its own card with **Refresh by URL** and **Refresh by Tag**.
ISR probes, page checks and refresh requests use `credentials: 'same-origin'`
so the browser can send the site's access cookies.
While visible, the page checks the same URL on load and every
2 seconds. It checks immediately when you return to the tab. Manual refresh
pauses idle polling and checks the generation ID every 1.5 seconds up to 12 times.
**Age** shows the latest response header in seconds, or `—` if absent.
The active card shows the old and new generation IDs when they differ.

Each button also samples two read-only pages before and after the request.
Compare generation IDs within one 60-second cache window. Natural expiry can
also change an ID. A dash or an unavailable result is not a cache hit.

| Page | Cache-Tag | Refresh by URL | Refresh by Tag |
| --- | --- | --- | --- |
| `/revalidate` | `revalidate-demo` | changes | changes |
| `/revalidate-shared` | `revalidate-demo` | unchanged | changes |
| `/revalidate-control` | `revalidate-control` | unchanged | unchanged |


- **@alicloud-esa/functions** calls `revalidateByPath('/revalidate')` or
  `revalidateByTag('revalidate-demo')` on the server. This public demo only
  accepts these two operations. Protect this endpoint before production use.
- **Webhook** prefills the editable header with `local-purge-token`. This value
  is public. Use it for `ESA_REVALIDATE_TOKEN` only on isolated demos where
  visitors may purge caches. Keep production tokens out of browser code.
  To test with curl, set `ORIGIN` and `ESA_REVALIDATE_TOKEN` in your shell.

```sh
curl -X POST "$ORIGIN/__esa_revalidate" -H "x-revalidate-token: $ESA_REVALIDATE_TOKEN" -H 'Content-Type: application/json' -d '{"paths":["/revalidate"]}'
curl -X POST "$ORIGIN/__esa_revalidate" -H "x-revalidate-token: $ESA_REVALIDATE_TOKEN" -H 'Content-Type: application/json' -d '{"tags":["revalidate-demo"]}'
```
