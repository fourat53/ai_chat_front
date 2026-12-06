import { type NextRequest, NextResponse } from "next/server";
import { getUserIdOrNull } from "@/lib/auth/session";
import { forwardMcpRequest } from "@/lib/mcp/proxy";
import { findMcpRoute, type McpMethod } from "@/lib/mcp/routes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
	params: Promise<{ path?: string[] }>;
};

async function handleRequest(
	request: NextRequest,
	context: RouteContext,
	method: McpMethod,
): Promise<Response> {
	const { path = [] } = await context.params;
	if (path.length === 0) {
		return NextResponse.json({ error: "Not found" }, { status: 404 });
	}

	const userId = await getUserIdOrNull();
	if (!userId) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	const route = findMcpRoute(method, path);
	if (!route) {
		return NextResponse.json({ error: "Not found" }, { status: 404 });
	}

	let body: unknown;
	if (route.body) {
		const raw = await request.json().catch(() => undefined);
		const parsed = route.body.safeParse(raw);
		if (!parsed.success) {
			return NextResponse.json(
				{ error: "Invalid request body" },
				{ status: 400 },
			);
		}
		body = parsed.data;
	}

	const encodedPath = path
		.map((segment) => encodeURIComponent(segment))
		.join("/");
	const pathWithQuery = `/mcp/${encodedPath}${request.nextUrl.search}`;

	return forwardMcpRequest({
		userId,
		method,
		pathWithQuery,
		body,
		signal: request.signal,
		timeoutMs: route.timeoutMs,
	});
}

function GET(request: NextRequest, context: RouteContext) {
	return handleRequest(request, context, "GET");
}

function POST(request: NextRequest, context: RouteContext) {
	return handleRequest(request, context, "POST");
}

function PATCH(request: NextRequest, context: RouteContext) {
	return handleRequest(request, context, "PATCH");
}

function DELETE(request: NextRequest, context: RouteContext) {
	return handleRequest(request, context, "DELETE");
}

export { DELETE, GET, PATCH, POST };
