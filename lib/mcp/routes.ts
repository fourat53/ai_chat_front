import { z } from "zod";

const ID_PATTERN = /^[A-Za-z0-9_-]{1,200}$/;

const stringMap = z
	.record(z.string().min(1).max(200), z.string().max(4000))
	.refine((value) => Object.keys(value).length <= 64, {
		message: "At most 64 entries are allowed.",
	});

const createServerBody = z
	.object({
		name: z.string().min(1).max(100),
		description: z.string().max(500).nullable().optional(),
		transport: z.enum(["streamable_http", "stdio"]),
		url: z.string().max(2000).nullable().optional(),
		command: z.string().max(500).nullable().optional(),
		args: z.array(z.string().max(1000)).max(32).optional(),
		env: stringMap.optional(),
		headers: stringMap.optional(),
		auth_type: z.enum(["none", "oauth"]).optional(),
		client_metadata_url: z.string().max(2000).nullable().optional(),
		requires_approval: z.boolean().optional(),
		enabled: z.boolean().optional(),
	})
	.strict();

const updateServerBody = z
	.object({
		name: z.string().min(1).max(100).optional(),
		description: z.string().max(500).nullable().optional(),
		url: z.string().max(2000).nullable().optional(),
		command: z.string().max(500).nullable().optional(),
		args: z.array(z.string().max(1000)).max(32).optional(),
		env: stringMap.optional(),
		headers: stringMap.optional(),
		auth_type: z.enum(["none", "oauth"]).optional(),
		client_metadata_url: z.string().max(2000).nullable().optional(),
		requires_approval: z.boolean().optional(),
		enabled: z.boolean().optional(),
	})
	.strict();

const executeToolBody = z
	.object({
		server_id: z.string().min(1).max(200),
		tool: z.string().min(1).max(200),
		arguments: z.record(z.string(), z.unknown()).optional(),
		approval_id: z.string().max(200).nullable().optional(),
	})
	.strict();

const approvalDecisionBody = z
	.object({
		approved: z.boolean(),
	})
	.strict();

const readResourceBody = z
	.object({
		server_id: z.string().min(1).max(200),
		uri: z.string().min(1).max(4000),
	})
	.strict();

const getPromptBody = z
	.object({
		server_id: z.string().min(1).max(200),
		name: z.string().min(1).max(200),
		arguments: z.record(z.string().max(200), z.string().max(4000)).optional(),
	})
	.strict();

type McpMethod = "GET" | "POST" | "PATCH" | "DELETE";

type McpRoute = {
	method: McpMethod;
	matches: (segments: string[]) => boolean;
	body?: z.ZodType;
	timeoutMs?: number;
};

const isId = (value: string | undefined): value is string =>
	typeof value === "string" && ID_PATTERN.test(value);

const routes: McpRoute[] = [
	{
		method: "GET",
		matches: (segments) => segments.length === 1 && segments[0] === "servers",
	},
	{
		method: "POST",
		matches: (segments) => segments.length === 1 && segments[0] === "servers",
		body: createServerBody,
	},
	{
		method: "PATCH",
		matches: (segments) =>
			segments.length === 2 && segments[0] === "servers" && isId(segments[1]),
		body: updateServerBody,
	},
	{
		method: "DELETE",
		matches: (segments) =>
			segments.length === 2 && segments[0] === "servers" && isId(segments[1]),
	},
	{
		method: "GET",
		matches: (segments) =>
			segments.length === 3 &&
			segments[0] === "servers" &&
			isId(segments[1]) &&
			segments[2] === "tools",
	},
	{
		method: "POST",
		matches: (segments) =>
			segments.length === 3 &&
			segments[0] === "servers" &&
			isId(segments[1]) &&
			segments[2] === "connect",
		timeoutMs: 60_000,
	},
	{
		method: "POST",
		matches: (segments) =>
			segments.length === 2 &&
			segments[0] === "tools" &&
			segments[1] === "execute",
		body: executeToolBody,
		timeoutMs: 150_000,
	},
	{
		method: "POST",
		matches: (segments) =>
			segments.length === 2 && segments[0] === "approvals" && isId(segments[1]),
		body: approvalDecisionBody,
	},
	{
		method: "GET",
		matches: (segments) =>
			segments.length === 3 &&
			segments[0] === "servers" &&
			isId(segments[1]) &&
			segments[2] === "resources",
	},
	{
		method: "GET",
		matches: (segments) =>
			segments.length === 4 &&
			segments[0] === "servers" &&
			isId(segments[1]) &&
			segments[2] === "resources" &&
			segments[3] === "templates",
	},
	{
		method: "POST",
		matches: (segments) =>
			segments.length === 2 &&
			segments[0] === "resources" &&
			segments[1] === "read",
		body: readResourceBody,
	},
	{
		method: "GET",
		matches: (segments) =>
			segments.length === 3 &&
			segments[0] === "servers" &&
			isId(segments[1]) &&
			segments[2] === "prompts",
	},
	{
		method: "POST",
		matches: (segments) =>
			segments.length === 2 &&
			segments[0] === "prompts" &&
			segments[1] === "get",
		body: getPromptBody,
	},
	{
		method: "GET",
		matches: (segments) =>
			segments.length === 1 && segments[0] === "executions",
	},
	{
		method: "GET",
		matches: (segments) => segments.length === 1 && segments[0] === "activity",
	},
];

function findMcpRoute(method: McpMethod, segments: string[]): McpRoute | null {
	return (
		routes.find(
			(route) => route.method === method && route.matches(segments),
		) ?? null
	);
}

export { findMcpRoute, type McpMethod };
