import { type MCPServerSummary, mcpServerListResponse } from "@/types/mcp.type";

async function getMcpServers(): Promise<MCPServerSummary[]> {
	const response = await fetch("/api/mcp/servers", {
		cache: "no-store",
	});
	if (!response.ok) {
		throw new Error("Could not load MCP servers.");
	}
	const data = await response.json();
	return mcpServerListResponse.parse(data).servers;
}

export { getMcpServers };
