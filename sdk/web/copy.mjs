// Hand-written pieces of the API reference and llms-full.txt. Most prose comes
// from openapi.yaml: info.description (introduction, authentication, errors…,
// one section per "## " heading) and each operation's summary and description;
// its Spanish lives in es.json. What is here: group titles, the order of the
// tags, a few extra paragraphs (English and Spanish) and code samples for the
// sections whose text has none.

/** Display order of the tags; a tag the spec adds must be added here too. */
export const TAG_ORDER = ["me", "organization", "locations", "menus", "tables", "orders", "invoices", "cash", "reports", "reviews", "shifts", "time_off", "time_entries"];

export const TAG_TITLES = {
  me: { en: "The key", es: "La clave" },
  organization: { en: "Organization", es: "Organización" },
  locations: { en: "Locations", es: "Locales" },
  menus: { en: "Menus", es: "Cartas" },
  tables: { en: "Tables", es: "Mesas" },
  orders: { en: "Orders", es: "Pedidos" },
  invoices: { en: "Invoices", es: "Facturas" },
  cash: { en: "Cash", es: "Caja" },
  reports: { en: "Reports", es: "Informes" },
  reviews: { en: "Private feedback", es: "Opiniones privadas" },
  shifts: { en: "Shifts", es: "Turnos" },
  time_off: { en: "Time off", es: "Ausencias" },
  time_entries: { en: "Time clock", es: "Fichajes" },
};

export const PLAN_NAMES = {
  free: { en: "Free", es: "Free" },
  integrated: { en: "Integrated", es: "Integrado" },
  enterprise: { en: "Enterprise", es: "Enterprise" },
};

/** Sections of info.description shown after the operations, not before. */
export const END_SECTIONS = ["ai-agents-mcp", "cli", "versioning"];

/** Paragraphs added after a section of info.description. */
export const EXTRA = {
  pagination: {
    en: ["To keep a copy of the orders in sync, call orders.list with `updatedSince` set to the time of your last sync."],
    es: ["Para tener una copia de los pedidos al día, llama a orders.list con `updatedSince` igual a la hora de tu última sincronización."],
  },
  "ai-agents-mcp": {
    en: [
      "In the dashboard, Developers › AI agents (MCP) creates a key and gives you the setup for Claude Code, Claude Desktop, Cursor, VS Code, Codex and Gemini CLI. Assistants that need OAuth, such as ChatGPT, cannot connect yet.",
      "A batch can have up to 10 messages and one write at most. A write without `idempotency_key` gets one, so a retry within ten minutes does not repeat it.",
    ],
    es: [
      "En el panel, Desarrolladores › Agentes de IA (MCP) crea una clave y te da la configuración para Claude Code, Claude Desktop, Cursor, VS Code, Codex y Gemini CLI. Los asistentes que piden OAuth, como ChatGPT, aún no pueden conectarse.",
      "Un lote admite hasta 10 mensajes y como mucho una escritura. Una escritura sin `idempotency_key` recibe una, así que un reintento en menos de diez minutos no la repite.",
    ],
  },
  cli: {
    en: [
      "Binaries for macOS, Linux and Windows are in its [releases](https://github.com/hoxly-app/hoxly-cli/releases); with Go, `go install github.com/hoxly-app/hoxly-cli/cmd/hoxly@latest`. `hoxly login` saves your key.",
      "For AI agents, this reference is also plain text: [llms.txt](/llms.txt) (an index) and [llms-full.txt](/llms-full.txt) (all of it). The contract itself is [openapi.yaml](/openapi.yaml), also in the [hoxly-openapi](https://github.com/hoxly-app/hoxly-openapi) repository.",
    ],
    es: [
      "Los binarios para macOS, Linux y Windows están en sus [versiones](https://github.com/hoxly-app/hoxly-cli/releases); con Go, `go install github.com/hoxly-app/hoxly-cli/cmd/hoxly@latest`. `hoxly login` guarda tu clave.",
      "Para agentes de IA, esta referencia también está en texto: [llms.txt](/llms.txt) (un índice) y [llms-full.txt](/llms-full.txt) (entera). El contrato es [openapi.yaml](/openapi.yaml), también en el repositorio [hoxly-openapi](https://github.com/hoxly-app/hoxly-openapi).",
    ],
  },
};

/**
 * Code samples for sections whose text has no code block. `{base}` and
 * `{mcp}` become the API and MCP addresses.
 */
export const SAMPLES = {
  introduction: { label: "cURL", code: `curl {base}/me \\\n  -H "Authorization: Bearer hxk_…"` },
  idempotency: {
    label: "cURL",
    code: `curl -X POST {base}/orders \\\n  -H "Authorization: Bearer hxk_…" \\\n  -H "Idempotency-Key: table-12-2026-11-27-2130" \\\n  -H "Content-Type: application/json" \\\n  -d @order.json`,
  },
  pagination: { label: "cURL", code: `curl "{base}/invoices?from=2026-11-01&to=2026-11-30&page=2" \\\n  -H "Authorization: Bearer hxk_…"` },
  "rate-limits": { label: "429", code: `{\n  "error": {\n    "code": "RATE_LIMITED",\n    "message": "Demasiadas peticiones. Espera un momento."\n  }\n}` },
  "ai-agents-mcp": {
    label: "JSON",
    code: `{\n  "mcpServers": {\n    "hoxly": {\n      "type": "http",\n      "url": "{mcp}",\n      "headers": { "Authorization": "Bearer hxk_…" }\n    }\n  }\n}`,
  },
  cli: {
    label: "shell",
    code: `hoxly login\nhoxly orders list\nhoxly orders update-status <id> --status ready\nhoxly invoices export --from 2026-11-01 --to 2026-11-30 > invoices.csv`,
  },
};
