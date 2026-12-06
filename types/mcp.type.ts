import { z } from "zod";

const mcpTransport = z.enum(["builtin", "streamable_http", "stdio"]);
const mcpAuthType = z.enum(["none", "oauth"]);

const MAX_MCP_SERVERS_PER_CHAT = 5;

const mcpServerSummary = z.object({
	id: z.string(),
	name: z.string(),
	description: z.string().nullable(),
	transport: mcpTransport,
	auth_type: mcpAuthType,
	builtin: z.boolean(),
	enabled: z.boolean(),
	requires_approval: z.boolean(),
});

const mcpServerListResponse = z.object({
	servers: z.array(mcpServerSummary),
});

type MCPServerSummary = z.infer<typeof mcpServerSummary>;

export {
	MAX_MCP_SERVERS_PER_CHAT,
	type MCPServerSummary,
	mcpServerListResponse,
};
