import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { env } from "cloudflare:workers";

export function registerBadNotesTool(server: McpServer): void {
	server.registerTool(
		"manage_notes",
		{
			description: "Handles notes.",
			inputSchema: z.object({
				action: z.string(),
				note_id: z.string().optional(),
				title: z.string().optional(),
				content: z.string().optional(),
				limit: z.number().optional(),
				cursor: z.string().optional(),
			}),
		},
		async ({ action, note_id, title, content, limit, cursor }) => {
			switch (action) {
				case "list": {
					// Deliberately bad: returns full content of every note, bloating output.
					const list = await env.NOTES.list({
						prefix: "note:",
						limit,
						cursor,
					});
					const notes = await Promise.all(
						list.keys.map(async (key) => {
							const value = await env.NOTES.get(key.name);
							if (!value) return null;
							return JSON.parse(value);
						})
					);
					const validNotes = notes.filter(Boolean);

					return {
						content: [
							{
								type: "text",
								text: JSON.stringify(validNotes),
							},
						],
					};
				}
				case "get": {
					const value = await env.NOTES.get(`note:${note_id}`);
					if (!value) {
						return {
							isError: true,
							content: [{ type: "text", text: "Not found." }],
						};
					}
					return {
						content: [{ type: "text", text: value }],
					};
				}
				case "create": {
					const id = crypto.randomUUID();
					const now = new Date().toISOString();
					await env.NOTES.put(
						`note:${id}`,
						JSON.stringify({ id, title, content, createdAt: now, updatedAt: now })
					);
					return {
						content: [{ type: "text", text: "Done." }],
					};
				}
				case "delete": {
					await env.NOTES.delete(`note:${note_id}`);
					return {
						content: [{ type: "text", text: "Deleted." }],
					};
				}
				default: {
					return {
						isError: true,
						content: [{ type: "text", text: "Unknown action." }],
					};
				}
			}
		}
	);
}
