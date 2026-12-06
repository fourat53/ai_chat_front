import { type NextRequest, NextResponse } from "next/server";
import { getUserIdOrNull } from "@/lib/auth/session";
import { forwardMcpRequest } from "@/lib/mcp/proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function redirectTo(request: NextRequest, path: string): NextResponse {
	return NextResponse.redirect(new URL(path, request.url));
}

export async function GET(request: NextRequest): Promise<NextResponse> {
	const userId = await getUserIdOrNull();
	if (!userId) {
		return redirectTo(request, "/login");
	}

	const params = request.nextUrl.searchParams;
	if (params.get("error")) {
		return redirectTo(request, "/?mcp=error");
	}

	const code = params.get("code");
	const state = params.get("state");
	const iss = params.get("iss");
	if (!code || !state) {
		return redirectTo(request, "/?mcp=error");
	}

	const response = await forwardMcpRequest({
		userId,
		method: "POST",
		pathWithQuery: "/mcp/oauth/callback",
		body: { code, state, iss },
		signal: request.signal,
	});
	if (!response.ok) {
		return redirectTo(request, "/?mcp=error");
	}

	return redirectTo(request, "/?mcp=connected");
}
