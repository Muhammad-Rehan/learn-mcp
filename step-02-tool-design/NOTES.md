# Step 02 notes: Designing Good Tools

Live server: https://learn-mcp-step-02.learn-mcp-rehan.workers.dev/mcp

Route: On my own

Hours: in class ___ · at home ___ · total ___

## What I built and how to run it

- Replaced the step 01 demo tools (`greet`, `get_time`) with a notes toolset: `list_notes`, `get_note`, `create_note`, `delete_note`.
- Stored notes in Cloudflare Workers KV persistent storage, keyed as `note:<uuid>`, bound via the `NOTES` binding.
- `list_notes`: cursor-based pagination with `limit` and `cursor` parameters; returns note summaries (`id`, `title`, `createdAt`, `updatedAt`) without full note content; `readOnlyHint: true`.
- `get_note`: reads a single note by ID; returns full content in `structuredContent`; `readOnlyHint: true`.
- `create_note`: creates a note with `title` (1–200 chars) and `content` (1–10,000 chars); returns `structuredContent` with `id`, `title`, `createdAt`; no annotations.
- `delete_note`: permanently deletes a note by ID; `destructiveHint: true`.
- All tools return structured content (`outputSchema` + `structuredContent`) alongside a short text summary.
- Missing-note errors return `isError: true` with recovery hint ("Use list_notes to find valid note IDs.") in `get_note` and `delete_note`.
- Created `bad_notes_tool.ts` with a deliberately bad `manage_notes` tool (vague name and description, loose schema, and full note content in list output).
- Created `tool-design-comparison.md` comparing the good notes tools against `bad_notes_tool.ts`.
- Run locally: `npm run dev` (serves at `http://localhost:5173/mcp`)
- Run tests: `npm test` (11 tests pass)
- Type-check: `npm run typecheck` (`cf workers types && tsc`)
- Deploy: `npm run deploy` (`cf deploy`)

## My decisions

- Used `import { env } from "cloudflare:workers"` to access the NOTES KV binding, because `createMcpHandler`'s factory receives `McpRequestContext`, not Worker `env`.
- Used `worker.env` with `bindings.kv({ id })` in `cloudflare.config.ts` (not `worker.kvNamespaces`, which is unsupported by the installed `cf` v1.3.0 types).
- Annotations: `list_notes` and `get_note` have `readOnlyHint: true`; `delete_note` has `destructiveHint: true`; `create_note` has no annotations configured.
- Missing-note recovery hints are implemented in `get_note` and `delete_note` only, not in all tools.

## Testing evidence

### Claude

All five prompts were tested successfully. Exact tool names were not verified against activity logs for Claude, so outcomes are recorded without claiming specific tool names:

Prompt 1 — "Save a note that I met with Ali at Karachi Foods and they want a price list by Friday."
- Outcome: successful (note creation attempted)

Prompt 2 — "What notes have I saved so far?"
- Outcome: successful (note listing attempted)

Prompt 3 — "Show me the full details of the note about Karachi Foods."
- Outcome: successful (note retrieval attempted)

Prompt 4 — "Remove the note about Karachi Foods."
- Outcome: successful (note deletion attempted)

Prompt 5 — "Find all my saved notes and show me their titles."
- Outcome: successful (note listing attempted)

### ChatGPT

All five prompts were tested successfully.

Prompt 1 — "Save a note that I met with Ali at Karachi Foods and they want a price list by Friday."
- Outcome: successful
- Tool name verification: not available

Prompt 2 — "What notes have I saved so far?"
- Tool explicitly confirmed: `list_notes`
- Outcome: successful

Prompt 3 — "Show me the full details of the note about Karachi Foods."
- Outcome: successful
- Tool name verification: not available

Prompt 4 — "Remove the note about Karachi Foods."
- Tool explicitly confirmed: `delete_note`
- Outcome: successful

Prompt 5 — "Find all my saved notes and show me their titles."
- Tool explicitly confirmed: `list_notes`
- Outcome: successful

No tool arguments or results were invented beyond what was observed.

Screenshots (`claude.png` and `chatgpt.png`) are pending requirements for submission — not yet created or committed.

## Practice

Practice: 14/15

## Reflection

- What I learned: I learned how to design clear MCP tools with proper schemas, structured outputs, annotations, and useful error handling. I also learned how to use Cloudflare Workers KV for persistent storage and why stateless Workers cannot rely on in-memory data.

- What was hard, and how I got past it: Configuring the Workers KV binding and accessing it correctly from the MCP server was challenging. I checked the installed Cloudflare types and documentation, corrected the configuration, and verified everything through typechecking and automated tests.

- What I will learn next on my own: I will learn how to build practical MCP applications that solve real-world problems and how to integrate MCP tools into useful AI-powered workflows.
