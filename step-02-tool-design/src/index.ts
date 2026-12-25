import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";
import { env } from "cloudflare:workers";

// Create the handler once at module level. No request-specific data lives here.
const handler = createMcpHandler(createServer);

// Factory: builds a fresh McpServer for every request — stateless by design.
// createMcpHandler calls this with McpRequestContext (era, authInfo, requestInfo),
// NOT Worker env. The NOTES binding is accessed via `env` imported from
// "cloudflare:workers".
function createServer(): McpServer {
	const server = new McpServer({
		name: "learn-mcp-step-02",
		version: "1.0.0",
	});

	// list_notes: list saved notes with cursor-based pagination.
	server.registerTool(
		"list_notes",
		{
			description:
				"List saved notes. Returns up to `limit` notes starting after `cursor`. Use the returned cursor to fetch the next page.",
			inputSchema: z.object({
				cursor: z
					.string()
					.optional()
					.describe("Cursor for the next page of results."),
				limit: z
					.number()
					.int()
					.min(1)
					.max(100)
					.default(20)
					.describe("Max notes to return. Hard cap at 100."),
			}),
			outputSchema: z.object({
				notes: z.array(
					z.object({
						id: z.string(),
						title: z.string(),
						createdAt: z.string(),
						updatedAt: z.string(),
					})
				),
				count: z.number(),
				hasMore: z.boolean(),
				nextCursor: z.string().optional(),
			}),
			annotations: { readOnlyHint: true },
		},
		async ({ cursor, limit }) => {
			const list = await env.NOTES.list({
				prefix: "note:",
				cursor,
				limit,
			});

			type NoteSummary = {
				id: string;
				title: string;
				createdAt: string;
				updatedAt: string;
			};

			const notes = await Promise.all(
				list.keys.map(async (key) => {
					const value = await env.NOTES.get(key.name);
					if (!value) return null;
					const note = JSON.parse(value) as {
						id: string;
						title: string;
						content: string;
						createdAt: string;
						updatedAt: string;
					};
					return {
						id: note.id,
						title: note.title,
						createdAt: note.createdAt,
						updatedAt: note.updatedAt,
					} as NoteSummary;
				})
			);

			// Type guard: remove null entries so validNotes is NoteSummary[], not (NoteSummary | null)[].
			const validNotes = notes.filter(
				(note): note is NoteSummary => note !== null
			);

			const body = `Found ${validNotes.length} note(s).`;

			const hasMore = !list.list_complete;
			let pagination = "";
			let nextCursor: string | undefined;
			if (hasMore && list.cursor) {
				pagination = `\nNext page: use cursor "${list.cursor}".`;
				nextCursor = list.cursor;
			} else if (hasMore && !list.cursor) {
				pagination = "\nMore results exist, but no cursor was returned.";
			}
			// When list.list_complete is true, pagination stays empty (no message).

			return {
				content: [
					{
						type: "text",
						text: `${body}${pagination}`,
					},
				],
				structuredContent: {
					notes: validNotes.map(({ id, title, createdAt, updatedAt }) => ({
						id,
						title,
						createdAt,
						updatedAt,
					})),
					count: validNotes.length,
					hasMore,
					nextCursor,
				},
			};
		}
	);

	// get_note: read a single note by ID.
	server.registerTool(
		"get_note",
		{
			description:
				"Read a single note by ID. Use list_notes to find valid IDs first.",
			inputSchema: z.object({
				note_id: z.string().min(1).describe("The ID of the note to read."),
			}),
			outputSchema: z.object({
				id: z.string(),
				title: z.string(),
				content: z.string(),
				createdAt: z.string(),
				updatedAt: z.string(),
			}),
			annotations: { readOnlyHint: true },
		},
		async ({ note_id }) => {
			const value = await env.NOTES.get(`note:${note_id}`);
			if (!value) {
				return {
					isError: true,
					content: [
						{
							type: "text",
							text: `No note found with ID "${note_id}". Use list_notes to find valid note IDs.`,
						},
					],
				};
			}
			const note = JSON.parse(value) as {
				id: string;
				title: string;
				content: string;
				createdAt: string;
				updatedAt: string;
			};

			return {
				content: [
					{
						type: "text",
						text: `Retrieved note "${note.title}" (ID ${note.id}).`,
					},
				],
				structuredContent: {
					id: note.id,
					title: note.title,
					content: note.content,
					createdAt: note.createdAt,
					updatedAt: note.updatedAt,
				},
			};
		}
	);

	// create_note: create a new note with title and content.
	server.registerTool(
		"create_note",
		{
			description:
				"Create a new note with a title and content. Use this to save information for later retrieval.",
			inputSchema: z.object({
				title: z
					.string()
					.min(1)
					.max(200)
					.describe("Note title (1-200 characters)."),
				content: z
					.string()
					.min(1)
					.max(10000)
					.describe("Note content (1-10,000 characters)."),
			}),
			outputSchema: z.object({
				id: z.string(),
				title: z.string(),
				createdAt: z.string(),
			}),
		},
		async ({ title, content }) => {
			const id = crypto.randomUUID();
			const now = new Date().toISOString();
			const note = { id, title, content, createdAt: now, updatedAt: now };

			await env.NOTES.put(`note:${id}`, JSON.stringify(note));

			return {
				content: [
					{
						type: "text",
						text: `Created note "${title}" with ID ${id}.`,
					},
				],
				structuredContent: {
					id,
					title,
					createdAt: now,
				},
			};
		}
	);

	// delete_note: permanently delete a note by ID.
	server.registerTool(
		"delete_note",
		{
			description:
				"Permanently delete a note by ID. Use list_notes to find the ID first. This cannot be undone.",
			inputSchema: z.object({
				note_id: z.string().describe("The ID of the note to delete."),
			}),
			outputSchema: z.object({
				id: z.string(),
				deleted: z.boolean(),
			}),
			annotations: { destructiveHint: true },
		},
		async ({ note_id }) => {
			const value = await env.NOTES.get(`note:${note_id}`);
			if (!value) {
				return {
					isError: true,
					content: [
						{
							type: "text",
							text: `No note found with ID "${note_id}". Use list_notes to find valid note IDs.`,
						},
					],
				};
			}

			await env.NOTES.delete(`note:${note_id}`);

			return {
				content: [{ type: "text", text: `Deleted note ${note_id}.` }],
				structuredContent: {
					id: note_id,
					deleted: true,
				},
			};
		}
	);

	return server;
}

// Worker default export: a fetch-shaped object that delegates to the handler.
export default {
	async fetch(
		request: Request,
		env: unknown,
		ctx: ExecutionContext
	): Promise<Response> {
		return handler(request, env, ctx);
	},
};
