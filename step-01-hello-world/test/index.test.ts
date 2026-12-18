import { exports } from "cloudflare:workers";
import { expect, it } from "vite-plus/test";

it("handles 20 concurrent greet calls with request isolation", async () => {
	const names = Array.from({ length: 20 }, (_, i) => `user-${i + 1}`);

	const requests = names.map((name, id) => {
		const mcpRequest = {
			jsonrpc: "2.0",
			id,
			method: "tools/call",
			params: {
				name: "greet",
				arguments: { name },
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

		return exports.default.fetch(request);
	});

	const responses = await Promise.all(requests);

	for (let i = 0; i < responses.length; i++) {
		const response = responses[i];
		expect(response.status).toBe(200);
		const text = await response.text();
		const dataLine = text.split("\n").find((line) => line.startsWith("data: "));
		const body = JSON.parse(dataLine!.slice(6)) as {
			jsonrpc: string;
			id: number;
			result: { content: Array<{ type: string; text: string }> };
		};
		expect(body.jsonrpc).toBe("2.0");
		expect(body.id).toBe(i);
		expect(body.result.content).toHaveLength(1);
		expect(body.result.content[0].type).toBe("text");
		expect(body.result.content[0].text).toBe(`Hello, ${names[i]}!`);
	}
});
