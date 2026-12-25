# Tool design comparison: good notes tools vs. bad `manage_notes`

This note compares the well-designed notes tools in `src/index.ts` against the deliberately bad `manage_notes` tool in `bad_notes_tool.ts`. Every point below is grounded in the actual source code.

## Tool naming

- Good tools: `list_notes`, `get_note`, `create_note`, `delete_note`. Each name names one action.
- Bad tool: `manage_notes`. A single generic name handles list, get, create, and delete through an `action` parameter.

## Input schema design

- Good tools use tight Zod schemas with only the fields each action needs:
  - `list_notes`: `cursor` (optional string), `limit` (number, int, min 1, max 100, default 20).
  - `get_note`: `note_id` (string, min 1).
  - `create_note`: `title` (string, min 1, max 200), `content` (string, min 1, max 10000).
  - `delete_note`: `note_id` (string).
- Bad tool uses one loose schema with every field optional:
  - `action`: free-text string, no enum.
  - `note_id`, `title`, `content`: optional strings with no length constraints.
  - `limit`, `cursor`: optional numbers/strings with no constraints.
  Invalid values reach the handler and produce `Unknown action.` instead of failing early.

## Annotations

Annotations are hints to clients/hosts; they are not guaranteed confirmation behavior.

- `list_notes`: `readOnlyHint: true`
- `get_note`: `readOnlyHint: true`
- `delete_note`: `destructiveHint: true`
- `create_note`: no annotation configured

The bad `manage_notes` tool declares no annotations at all, so a host cannot distinguish a read call from a delete call.

## Output size

- `list_notes` returns only note summaries: `id`, `title`, `createdAt`, `updatedAt`. Full note content is excluded; `get_note` is used to fetch a single note's full text.
- Bad `manage_notes` `list` action returns `JSON.stringify(validNotes)`, which includes the full content of every note, bloating the response.

## Structured output

- Good tools declare `outputSchema` and return `structuredContent` alongside a text `content` block:
  - `list_notes`: `{ notes, count, hasMore, nextCursor? }`
  - `get_note`: `{ id, title, content, createdAt, updatedAt }`
  - `create_note`: `{ id, title, createdAt }`
  - `delete_note`: `{ id, deleted }`
- Bad `manage_notes` declares no `outputSchema` and returns no `structuredContent`; every action returns text-only content.

## Error messages

Good tools return `isError: true` with recovery hints:

- Missing note: `No note found with ID "${note_id}". Use list_notes to find valid note IDs.` (both `get_note` and `delete_note`)

Bad tool returns generic messages with no recovery hint:

- Missing note: `Not found.` (error response)
- Unknown action: `Unknown action.` (error response)
- Successful create: `Done.` (success response)
- Successful delete: `Deleted.` (success response)

## Conclusion

The good tools are easier for clients to select and call correctly because each tool has a specific name, a tight schema, targeted annotations, appropriately sized output, structured output with a text fallback, and recoverable error messages. The bad `manage_notes` tool forces the model to guess the right `action` value, provides no schema constraints beyond free text, offers no hints about side effects, returns bloated output for list, and gives no guidance when something goes wrong.
