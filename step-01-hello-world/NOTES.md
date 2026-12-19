https://learn-mcp-step-01.learn-mcp-rehan.workers.dev/mcp

## Running, testing, and deploying

### Local development

```
npm run dev
```

Runs `cf dev` and serves the MCP endpoint at `/mcp` locally (typically `http://localhost:5173/mcp`).

### Run tests

```
npm test
```

Runs Vitest with Cloudflare's Vitest plugin (`@cloudflare/vitest-plugin`) in the Workers runtime.

### Type-check

```
npm run typecheck
```

Runs `cf workers types && tsc`.

### Deploy

```
npm run deploy
```

Runs `cf deploy` and publishes the Worker to Cloudflare.

## Practice answers (original attempt)

1-D, 2-D, 3-A, 4-A, 5-A, 6-C, 7-B, 8-A, 9-B, 10-B, 11-D, 12-C, 13-B, 14-A, 15-A

Practice score: 9/15

Incorrect questions: 1, 4, 8, 10, 13, 15

## Reflection

1. What I learned?

I learned how to create an MCP server, how to run commands, which commands to use, and where to run them. I also learned how to test and connect my MCP server with different AI clients.

2. What was hard and how I got past it?

Nothing felt particularly difficult during this step. I followed ChatGPT's step-by-step guidance and completed each task one by one.

3. What I will learn next on my own?

I want to learn how to use MCP to build practical solutions that solve real-world problems and help people in their daily lives.
