# hoxly-openapi

The OpenAPI 3.1 contract of the Hoxly API (`https://api.hoxly.app/v1`), and
the generators that turn it into the website's API reference and the plain
text reference for AI agents.

- `openapi.yaml`: every public operation with its parameters, body, response
  schema, errors and the extensions below.
- Live copies: `https://api.hoxly.app/v1/openapi.json` (served by the API) and
  `https://www.hoxly.app/openapi.yaml`.
- Reference: https://www.hoxly.app/developers/api (Spanish) and
  https://www.hoxly.app/en/developers/api (English).

## Where the contract comes from

Unlike a hand-written spec, Hoxly's contract is **generated from the app's
code**: the input schemas come from the zod schemas of each route and the
response schemas from the TypeScript types the routes return. A route is part
of the public API when its `route()` call has `api: { name, summary, … }`.
The app writes this file with:

```sh
# in app.acercalo.com
npx -y tsx@4.19.2 scripts/api/build-contract.ts --publish ../../hoxly/hoxly-openapi
```

So an API change starts in the app, and this repository is the published,
linted and versioned copy. Do not edit `openapi.yaml` by hand: the next
publish overwrites it.

| Field | Meaning |
| --- | --- |
| `operationId` | `<resource>.<method>`. The CLI's command (`hoxly orders update-status`) and the MCP tool (`orders_update_status`) come from it. |
| `x-hoxly-scopes` | Permissions the key needs. |
| `x-hoxly-access` | `read` (read keys can call it) or `write`. |
| `x-hoxly-plan-feature`, `x-hoxly-plan` | The paid tool the operation belongs to and the lowest plan that includes it. |
| `x-hoxly-rate-limit` | Requests per key per window (`max`, `windowSeconds`). |

## Lint

```sh
npm install
npm run lint
```

Redocly's recommended rules, no config file. CI fails on any warning.

## Generated outputs

With [hoxly-web](https://github.com/hoxly-app/hoxly-web) checked out next to
this repository:

```sh
node sdk/generate.mjs web ../hoxly-web    # lib/api-reference.ts: the reference page's data and copy (ES/EN)
node sdk/generate.mjs llms ../hoxly-web   # public/llms.txt, llms-full.txt and openapi.yaml
```

Run both after every publish. `web` stops when a string from the spec has no
Spanish in `sdk/web/es.json`, and lists them.

The [CLI](https://github.com/hoxly-app/hoxly-cli) generates its commands from
the same contract (its `gen/generate.mjs`), and the app's MCP server is built
from the same routes.

## License

MIT.
