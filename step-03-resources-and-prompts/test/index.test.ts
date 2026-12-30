import { exports } from "cloudflare:workers";
import { reset } from "cloudflare:test";
import { beforeEach, expect, it } from "vite-plus/test";

// Helper: make an MCP tools/call request and parse the JSON-RPC SSE response.
async function callTool(
	name: string,
	arguments_: Record<string, unknown>,
	id: number
) {
	const mcpRequest = {
		jsonrpc: "2.0",
		id,
		method: "tools/call",
		params: {
			name,
			arguments: arguments_,
		},
	};

	const request = new Request("https://example.com/mcp", {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Accept: "application/json, text/event-stream",
		},
		body: JSON.stringify(mcpRequest),
	});

	const response = await exports.default.fetch(request);
	const text = await response.text();
	const dataLine = text.split("\n").find((line) => line.startsWith("data: "));
	const body = JSON.parse(dataLine!.slice(6)) as {
		jsonrpc: string;
		id: number;
		result: {
			content: Array<{ type: string; text: string }>;
			isError?: boolean;
			structuredContent?: Record<string, unknown>;
		};
	};
	return {
		response,
		body,
		text,
		toolText: body.result.content[0].text,
		structuredContent: body.result.structuredContent,
		isError: body.result.isError,
	};
}

// Helper: make an MCP tools/list request and parse the JSON-RPC SSE response.
async function listTools() {
	const request = new Request("https://example.com/mcp", {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Accept: "application/json, text/event-stream",
		},
		body: JSON.stringify({
			jsonrpc: "2.0",
			id: 0,
			method: "tools/list",
			params: {},
		}),
	});

	const response = await exports.default.fetch(request);
	const text = await response.text();
	const dataLine = text.split("\n").find((line) => line.startsWith("data: "));
	const body = JSON.parse(dataLine!.slice(6)) as {
		jsonrpc: string;
		id: number;
		result: {
			tools: Array<{
				name: string;
				description?: string;
				inputSchema: Record<string, unknown>;
				outputSchema?: Record<string, unknown>;
				annotations?: {
					readOnlyHint?: boolean;
					destructiveHint?: boolean;
					idempotentHint?: boolean;
					openWorldHint?: boolean;
					title?: string;
				};
			}>;
		};
	};
	return body.result.tools;
}

// Extract the note ID from a parsed create_note tool message text.
function extractNoteId(toolText: string): string {
	const match = toolText.match(/with ID ([a-f0-9-]+)/);
	expect(match).not.toBeNull();
	return match![1];
}

// Build a name -> tool map from tools/list output.
function toolMap<T extends { name: string }>(tools: T[]) {
	return new Map(tools.map((tool) => [tool.name, tool]));
}

// Reset KV between every test so each test starts from a clean notebook.
beforeEach(async () => {
	await reset();
});

it("create_note stores a note successfully", async () => {
	const { response, toolText, structuredContent } = await callTool(
		"create_note",
		{ title: "Karachi Foods price list", content: "Wants a price list on Friday" },
		1
	);

	expect(response.status).toBe(200);
	expect(toolText).toContain('Created note "Karachi Foods price list" with ID ');
	expect(toolText).toMatch(/with ID [a-f0-9-]+\.$/);

	// structuredContent must match outputSchema: { id, title, createdAt }
	expect(structuredContent).toBeDefined();
	expect((structuredContent as Record<string, unknown>).id).toBeDefined();
	expect((structuredContent as Record<string, unknown>).title).toBe(
		"Karachi Foods price list"
	);
	expect((structuredContent as Record<string, unknown>).createdAt).toMatch(
		/^\d{4}-\d{2}-\d{2}T/
	);
	// outputSchema does not include content
	expect(
		(structuredContent as Record<string, unknown>).content
	).toBeUndefined();
});

it("list_notes returns note summaries with IDs and timestamps but no full content", async () => {
	// Create a note first, within this test only.
	const { toolText: createToolText } = await callTool(
		"create_note",
		{ title: "Price list follow-up", content: "Send the Q4 catalogue by Monday" },
		1
	);
	const noteId = extractNoteId(createToolText);

	const { toolText: listToolText, structuredContent } = await callTool(
		"list_notes",
		{ limit: 20 },
		2
	);

	// Concise text summary
	expect(listToolText).toBe("Found 1 note(s).");

	// structuredContent must match outputSchema: { notes, count, hasMore, nextCursor? }
	expect(structuredContent).toBeDefined();
	const notes = (structuredContent as Record<string, unknown>).notes as Array<{
		id: string;
		title: string;
		createdAt: string;
		updatedAt: string;
	}>;
	expect(notes).toHaveLength(1);
	expect(notes[0].id).toBe(noteId);
	expect(notes[0].title).toBe("Price list follow-up");
	expect(notes[0].createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
	expect(notes[0].updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
	// Full note content must not appear in list_notes structuredContent.
	expect("content" in notes[0]).toBe(false);

	expect((structuredContent as Record<string, unknown>).count).toBe(1);
	expect(
		(structuredContent as Record<string, unknown>).hasMore
	).toBeDefined();
	const hasMore = (structuredContent as Record<string, unknown>).hasMore as boolean;
	if (hasMore) {
		expect(
			(structuredContent as Record<string, unknown>).nextCursor
		).toBeDefined();
	} else {
		expect(
			(structuredContent as Record<string, unknown>).nextCursor
		).toBeUndefined();
	}
});

it("get_note retrieves the correct note", async () => {
	const { toolText: createToolText, structuredContent: createStructured } =
		await callTool(
			"create_note",
			{ title: "Supplier contact", content: "Ali at Karachi Foods, wants a price list on Friday" },
			1
		);
	const noteId = extractNoteId(createToolText);
	const createdAt = (createStructured as Record<string, unknown>).createdAt as string;

	const { toolText, structuredContent } = await callTool(
		"get_note",
		{ note_id: noteId },
		2
	);

	// Concise text summary
	expect(toolText).toBe(`Retrieved note "Supplier contact" (ID ${noteId}).`);

	// structuredContent must match outputSchema: { id, title, content, createdAt, updatedAt }
	expect(structuredContent).toBeDefined();
	expect((structuredContent as Record<string, unknown>).id).toBe(noteId);
	expect((structuredContent as Record<string, unknown>).title).toBe(
		"Supplier contact"
	);
	expect((structuredContent as Record<string, unknown>).content).toBe(
		"Ali at Karachi Foods, wants a price list on Friday"
	);
	expect((structuredContent as Record<string, unknown>).createdAt).toBe(
		createdAt
	);
	expect((structuredContent as Record<string, unknown>).updatedAt).toMatch(
		/^\d{4}-\d{2}-\d{2}T/
	);
});

it("delete_note removes the note", async () => {
	const { toolText: createToolText } = await callTool(
		"create_note",
		{ title: "Temporary note", content: "This will be deleted" },
		1
	);
	const noteId = extractNoteId(createToolText);

	// Delete the note.
	const { toolText: deleteToolText, structuredContent: deleteStructured } =
		await callTool("delete_note", { note_id: noteId }, 2);

	expect(deleteToolText).toBe(`Deleted note ${noteId}.`);

	// structuredContent must match outputSchema: { id, deleted }
	expect(deleteStructured).toBeDefined();
	expect((deleteStructured as Record<string, unknown>).id).toBe(noteId);
	expect((deleteStructured as Record<string, unknown>).deleted).toBe(true);

	// The note must no longer be retrievable.
	const { body: getBody } = await callTool("get_note", { note_id: noteId }, 3);
	expect(getBody.result.isError).toBe(true);
	expect(getBody.result.content[0].type).toBe("text");
	expect(getBody.result.content[0].text).toBe(`No note found with ID "${noteId}". Use list_notes to find valid note IDs.`);
});

it("missing note ID produces an error response", async () => {
	const { toolText, structuredContent, isError } = await callTool(
		"get_note",
		{ note_id: "nonexistent-id" },
		1
	);

	expect(isError).toBe(true);
	expect(structuredContent).toBeUndefined();
	expect(toolText).toBe(
		'No note found with ID "nonexistent-id". Use list_notes to find valid note IDs.'
	);
});

it("delete_note missing note returns a recoverable error", async () => {
	const { toolText, structuredContent, isError } = await callTool(
		"delete_note",
		{ note_id: "does-not-exist" },
		1
	);

	expect(isError).toBe(true);
	expect(structuredContent).toBeUndefined();
	expect(toolText).toBe(
		'No note found with ID "does-not-exist". Use list_notes to find valid note IDs.'
	);
});

it("create_note empty title returns a recoverable validation error", async () => {
	const { toolText, structuredContent, isError } = await callTool(
		"create_note",
		{ title: "", content: "Some content" },
		1
	);

	expect(isError).toBe(true);
	expect(structuredContent).toBeUndefined();
	expect(toolText).toContain("Input validation error");
	expect(toolText).toContain("create_note");
});

it("create_note title over 200 characters returns a recoverable validation error", async () => {
	const longTitle = "x".repeat(201);
	const { toolText, structuredContent, isError } = await callTool(
		"create_note",
		{ title: longTitle, content: "Some content" },
		1
	);

	expect(isError).toBe(true);
	expect(structuredContent).toBeUndefined();
	expect(toolText).toContain("Input validation error");
	expect(toolText).toContain("create_note");
});

it("get_note empty note_id returns a recoverable validation error", async () => {
	const { toolText, structuredContent, isError } = await callTool(
		"get_note",
		{ note_id: "" },
		1
	);

	expect(isError).toBe(true);
	expect(structuredContent).toBeUndefined();
	expect(toolText).toContain("Input validation error");
	expect(toolText).toContain("get_note");
});

it("handles 20 concurrent create_note calls without leaking request-specific state", async () => {
	const count = 20;

	const requests = Array.from({ length: count }, (_, i) => {
		const title = `concurrent-note-${i + 1}`;
		return callTool("create_note", {
			title,
			content: `content-${i + 1}`,
		}, i + 1);
	});

	const responses = await Promise.all(requests);

	const ids: string[] = [];
	for (let i = 0; i < responses.length; i++) {
		const { toolText, structuredContent } = responses[i];
		expect(toolText).toContain(`Created note "concurrent-note-${i + 1}" with ID `);
		const id = extractNoteId(toolText);
		expect(ids).not.toContain(id);
		ids.push(id);
		// structuredContent must match outputSchema: { id, title, createdAt }
		expect((structuredContent as Record<string, unknown>).id).toBe(id);
		expect((structuredContent as Record<string, unknown>).title).toBe(
			`concurrent-note-${i + 1}`
		);
	}

	expect(ids).toHaveLength(count);

	// All 20 unique IDs must appear in list_notes structuredContent.
	const { toolText: listToolText, structuredContent: listStructured } =
		await callTool("list_notes", { limit: 100 }, count + 1);

	expect(listToolText).toBe(`Found ${count} note(s).`);
	const notes = (listStructured as Record<string, unknown>).notes as Array<{
		id: string;
	}>;
	expect(notes).toHaveLength(count);
	for (const id of ids) {
		expect(notes.some((n) => n.id === id)).toBe(true);
	}
});

it("tool annotations and outputSchemas are correctly advertised", async () => {
	const tools = await listTools();
	const map = toolMap(tools);

	const listNotes = map.get("list_notes");
	const getNote = map.get("get_note");
	const createNote = map.get("create_note");
	const deleteNote = map.get("delete_note");

	expect(listNotes).toBeDefined();
	expect(getNote).toBeDefined();
	expect(createNote).toBeDefined();
	expect(deleteNote).toBeDefined();

	// Annotations
	expect(listNotes!.annotations?.readOnlyHint).toBe(true);
	expect(getNote!.annotations?.readOnlyHint).toBe(true);
	expect(deleteNote!.annotations?.destructiveHint).toBe(true);
	// create_note has no annotations configured
	expect(createNote!.annotations).toBeUndefined();

	// outputSchema property names
	expect(Object.keys(listNotes!.outputSchema!.properties as Record<string, unknown>)).toEqual(
		["notes", "count", "hasMore", "nextCursor"]
	);
	expect(Object.keys(getNote!.outputSchema!.properties as Record<string, unknown>)).toEqual(
		["id", "title", "content", "createdAt", "updatedAt"]
	);
	expect(Object.keys(createNote!.outputSchema!.properties as Record<string, unknown>)).toEqual(
		["id", "title", "createdAt"]
	);
	expect(Object.keys(deleteNote!.outputSchema!.properties as Record<string, unknown>)).toEqual(
		["id", "deleted"]
	);
});
