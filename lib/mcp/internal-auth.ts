import "server-only";

import { createHmac } from "node:crypto";

const SIGNATURE_HEADER = "X-MCP-Signature";
const USER_HEADER = "X-MCP-User";
const TIMESTAMP_HEADER = "X-MCP-Timestamp";

type InternalAuthHeaders = {
	"X-MCP-User": string;
	"X-MCP-Timestamp": string;
	"X-MCP-Signature": string;
};

function internalSecret(): string {
	const secret = process.env.MCP_INTERNAL_SECRET;
	if (!secret) {
		throw new Error("Missing env var: MCP_INTERNAL_SECRET");
	}
	return secret;
}

function signInternalRequest(
	userId: string,
	method: string,
	pathWithQuery: string,
): InternalAuthHeaders {
	const timestamp = Math.floor(Date.now() / 1000).toString();
	const message = `${userId}.${timestamp}.${method.toUpperCase()}.${pathWithQuery}`;
	const signature = createHmac("sha256", internalSecret())
		.update(message)
		.digest("hex");
	return {
		[SIGNATURE_HEADER]: signature,
		[USER_HEADER]: userId,
		[TIMESTAMP_HEADER]: timestamp,
	};
}

export { signInternalRequest };
