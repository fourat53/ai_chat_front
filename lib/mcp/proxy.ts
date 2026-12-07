import "server-only";

import { NextResponse } from "next/server";
import { signInternalRequest } from "@/lib/mcp/internal-auth";

const DEFAULT_TIMEOUT_MS = 30_000;

type ForwardMcpRequestOptions = {
	userId: string;
	method: "GET" | "POST" | "PATCH" | "DELETE";
	pathWithQuery: string;
	body?: unknown;
	signal?: AbortSignal;
	timeoutMs?: number;
	stream?: boolean;
};

function missingConfiguration(): string[] {
	const missing: string[] = [];
	if (!process.env.RAG_URL) missing.push("RAG_URL");
	if (!process.env.MCP_INTERNAL_SECRET) missing.push("MCP_INTERNAL_SECRET");
	return missing;
}

function configurationError(): NextResponse | null {
	const missing = missingConfiguration();
	if (missing.length === 0) return null;

	console.error(`MCP proxy is not configured: missing ${missing.join(", ")}`);
	return NextResponse.json(
		{ error: "MCP is not configured." },
		{ status: 503 },
	);
}

function upstreamError(error: unknown): NextResponse {
	if (error instanceof Error && error.name === "TimeoutError") {
		return NextResponse.json(
			{ error: "MCP request timed out." },
			{ status: 504 },
		);
	}
	if (error instanceof Error && error.name === "AbortError") {
		return NextResponse.json(
			{ error: "MCP request aborted." },
			{ status: 499 },
		);
	}
	console.error(
		"MCP upstream request failed:",
		error instanceof Error ? error.message : "Unknown error",
	);
	return NextResponse.json(
		{ error: "Could not reach the MCP service." },
		{ status: 502 },
	);
}

async function forwardMcpRequest({
	userId,
	method,
	pathWithQuery,
	body,
	signal,
	timeoutMs = DEFAULT_TIMEOUT_MS,
	stream = false,
}: ForwardMcpRequestOptions): Promise<Response> {
	const configuration = configurationError();
	if (configuration) return configuration;

	const timeout = AbortSignal.timeout(timeoutMs);
	const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;

	try {
		const response = await fetch(`${process.env.RAG_URL}${pathWithQuery}`, {
			method,
			headers: {
				"Content-Type": "application/json",
				...signInternalRequest(userId, method, pathWithQuery),
			},
			body: body === undefined ? undefined : JSON.stringify(body),
			cache: "no-store",
			signal: requestSignal,
		});

		if (!response.ok) {
			return new NextResponse(await response.text(), {
				status: response.status,
				headers: {
					"Content-Type":
						response.headers.get("content-type") ?? "application/json",
				},
			});
		}

		if (stream) {
			if (!response.body) {
				return NextResponse.json(
					{ error: "The MCP service returned no stream." },
					{ status: 502 },
				);
			}
			return new Response(response.body, {
				status: 200,
				headers: {
					"Cache-Control": "no-cache, no-transform",
					Connection: "keep-alive",
					"Content-Type": "text/event-stream; charset=utf-8",
					"X-Accel-Buffering": "no",
					"x-vercel-ai-ui-message-stream": "v1",
				},
			});
		}

		return new NextResponse(await response.text(), {
			status: response.status,
			headers: {
				"Content-Type":
					response.headers.get("content-type") ?? "application/json",
			},
		});
	} catch (error) {
		return upstreamError(error);
	}
}

export { forwardMcpRequest };
