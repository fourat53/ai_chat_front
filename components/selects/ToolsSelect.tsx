"use client";

import { IconAlertCircle, IconLoader2, IconTool } from "@tabler/icons-react";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { useShallow } from "zustand/react/shallow";
import { getMcpServers } from "@/client/mcp.client";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuCheckboxItem,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuLabel,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSession } from "@/lib/auth/auth-client";
import { useChatStore } from "@/store/useChatStore";

export default function ToolsSelect() {
	const { data: session } = useSession();
	const {
		mcpServers,
		setMcpServers,
		selectedMcpServerIds,
		setSelectedMcpServerIds,
		toggleMcpServer,
	} = useChatStore(
		useShallow((state) => ({
			mcpServers: state.mcpServers,
			setMcpServers: state.setMcpServers,
			selectedMcpServerIds: state.selectedMcpServerIds,
			setSelectedMcpServerIds: state.setSelectedMcpServerIds,
			toggleMcpServer: state.toggleMcpServer,
		})),
	);

	const signedIn = Boolean(session?.user);
	const { data, isLoading, error } = useQuery({
		queryKey: ["mcp-servers", session?.user?.id ?? null],
		queryFn: getMcpServers,
		enabled: signedIn,
		staleTime: 60_000,
	});

	useEffect(() => {
		if (data) setMcpServers(data);
	}, [data, setMcpServers]);

	useEffect(() => {
		if (!data) return;
		const available = new Set(
			data.filter((server) => server.enabled).map((server) => server.id),
		);
		const next = selectedMcpServerIds.filter((id) => available.has(id));
		if (next.length !== selectedMcpServerIds.length) {
			setSelectedMcpServerIds(next);
		}
	}, [data, selectedMcpServerIds, setSelectedMcpServerIds]);

	if (!signedIn) return null;

	if (isLoading) {
		return (
			<div className="flex size-8 items-center justify-center sm:size-9">
				<IconLoader2 size={16} className="animate-spin text-muted-foreground" />
			</div>
		);
	}

	if (error) {
		return (
			<Button
				variant="ghost"
				size="icon"
				title="Tools could not be loaded"
				disabled
				className="rounded-full size-8 sm:size-9 text-muted-foreground"
				icon={<IconAlertCircle />}
			/>
		);
	}

	const servers = mcpServers.filter((server) => server.enabled);
	if (servers.length === 0) return null;

	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={
					<Button
						variant="ghost"
						size="icon"
						title="Tools"
						className="rounded-full size-8 sm:size-9 text-muted-foreground hover:text-foreground"
						icon={<IconTool />}
					/>
				}
			/>
			<DropdownMenuContent
				side="top"
				align="start"
				className="w-72 border-border/60 p-2 shadow-xl backdrop-blur-md"
			>
				<DropdownMenuGroup>
					<DropdownMenuLabel className="mb-1 px-2 py-1.5 text-xs font-medium text-muted-foreground">
						Tools
					</DropdownMenuLabel>
					<div className="max-h-60 space-y-0.5 overflow-y-auto">
						{servers.map((server) => (
							<DropdownMenuCheckboxItem
								key={server.id}
								checked={selectedMcpServerIds.includes(server.id)}
								onCheckedChange={() => toggleMcpServer(server.id)}
								closeOnClick={false}
								className="items-start gap-2 rounded-lg py-2 pr-8 pl-2"
							>
								<span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg border bg-background/50 text-muted-foreground">
									<IconTool size={14} />
								</span>
								<span className="min-w-0 flex-1">
									<span className="block truncate text-xs font-medium">
										{server.name}
									</span>
									{server.description ? (
										<span className="line-clamp-2 block text-[11px] leading-4 text-muted-foreground">
											{server.description}
										</span>
									) : null}
								</span>
							</DropdownMenuCheckboxItem>
						))}
					</div>
				</DropdownMenuGroup>
				<p className="px-2 pb-1 pt-2 text-[11px] leading-4 text-muted-foreground">
					{selectedMcpServerIds.length > 0
						? "The assistant will use the selected tools when helpful."
						: "Select a tool to let the assistant use it."}
				</p>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
