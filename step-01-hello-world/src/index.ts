import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";

// Create the handler once at module level. No request-specific data lives here.
const handler = createMcpHandler(createServer);

// Factory: builds a fresh McpServer for every request — stateless by design.
function createServer(): McpServer {
	const server = new McpServer({
		name: "learn-mcp-step-01",
		version: "1.0.0",
	});

	// greet tool: required name parameter, returns a friendly greeting
	server.registerTool(
		"greet",
		{
			description: "Send a friendly greeting to a user by name",
			inputSchema: z.object({
				name: z.string().describe("The name of the person to greet"),
			}),
		},
		async ({ name }) => ({
			content: [{ type: "text", text: `Hello, ${name}!` }],
		})
	);

	// get_time tool: optional IANA timezone parameter, returns current time
	server.registerTool(
		"get_time",
		{
			description: "Get the current time, optionally in a specific IANA timezone",
			inputSchema: z.object({
				timezone: z
					.string()
					.optional()
					.describe("IANA timezone name, e.g. 'America/New_York'"),
			}),
		},
		async ({ timezone }) => {
			let now: string;
			if (timezone) {
				try {
					now = new Date().toLocaleString("en-US", { timeZone: timezone });
				} catch {
					now = `Invalid timezone: ${timezone}`;
				}
			} else {
				now = new Date().toISOString();
			}
			return {
				content: [{ type: "text", text: now }],
			};
		}
	);

	return server;
}

// Worker default export: a fetch-shaped object that delegates to the handler.
// Cloudflare Workers call export.default.fetch(request, env, ctx) on each request.
// The handler returned by createMcpHandler is itself callable with
// (request, env, ctx), so we delegate directly — preserving the Worker's
// (request, env, ctx) signature while the handler handles MCP protocol framing.
export default {
	async fetch(
		request: Request,
		env: unknown,
		ctx: ExecutionContext
	): Promise<Response> {
		return handler(request, env, ctx);
	},
};
