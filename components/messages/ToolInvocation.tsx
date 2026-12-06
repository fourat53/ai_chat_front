import {
	IconAlertCircle,
	IconCheck,
	IconChevronDown,
	IconLoader2,
	IconTool,
	IconX,
} from "@tabler/icons-react";
import type { DynamicToolUIPart } from "ai";
import { cn } from "@/lib/utils";

const STATE_LABELS: Record<DynamicToolUIPart["state"], string> = {
	"input-streaming": "Preparing",
	"input-available": "Running",
	"approval-requested": "Approval required",
	"approval-responded": "Approval recorded",
	"output-available": "Completed",
	"output-error": "Failed",
	"output-denied": "Denied",
};

function formatToolName(name: string): string {
	const separator = name.indexOf("__");
	const toolName = separator >= 0 ? name.slice(separator + 2) : name;
	return toolName
		.split("_")
		.filter(Boolean)
		.map((part) => part.charAt(0).toUpperCase() + part.slice(1))
		.join(" ");
}

function formatValue(value: unknown): string {
	if (value === undefined) return "";
	if (typeof value === "string") return value;
	try {
		return JSON.stringify(value, null, 2) ?? String(value);
	} catch {
		return String(value);
	}
}

function StatusIcon({ state }: { state: DynamicToolUIPart["state"] }) {
	if (state === "input-streaming" || state === "input-available") {
		return (
			<IconLoader2
				size={14}
				className="shrink-0 animate-spin text-muted-foreground"
			/>
		);
	}
	if (state === "output-available") {
		return <IconCheck size={14} className="shrink-0 text-emerald-500" />;
	}
	if (state === "output-error" || state === "output-denied") {
		return <IconX size={14} className="shrink-0 text-destructive" />;
	}
	if (state === "approval-requested") {
		return <IconAlertCircle size={14} className="shrink-0 text-amber-500" />;
	}
	return <IconTool size={14} className="shrink-0 text-muted-foreground" />;
}

export default function ToolInvocation({ part }: { part: DynamicToolUIPart }) {
	const input = formatValue(part.input);
	const output = "output" in part ? formatValue(part.output) : "";
	const errorText = "errorText" in part ? part.errorText : "";

	return (
		<details className="group/tool rounded-xl border bg-sidebar/40 text-xs">
			<summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2">
				<StatusIcon state={part.state} />
				<span className="font-medium">{formatToolName(part.toolName)}</span>
				<span
					className={cn(
						"text-muted-foreground",
						part.state === "output-error" && "text-destructive",
					)}
				>
					{STATE_LABELS[part.state]}
				</span>
				<IconChevronDown
					size={14}
					className="ml-auto shrink-0 text-muted-foreground transition-transform group-open/tool:rotate-180"
				/>
			</summary>
			<div className="space-y-2 border-t px-3 py-2">
				{input ? (
					<div>
						<p className="mb-1 font-medium text-muted-foreground">Input</p>
						<pre className="max-h-40 overflow-auto whitespace-pre-wrap wrap-break-words rounded-lg bg-background/60 p-2 text-[11px] leading-4">
							{input}
						</pre>
					</div>
				) : null}
				{output ? (
					<div>
						<p className="mb-1 font-medium text-muted-foreground">Output</p>
						<pre className="max-h-52 overflow-auto whitespace-pre-wrap wrap-break-words rounded-lg bg-background/60 p-2 text-[11px] leading-4">
							{output}
						</pre>
					</div>
				) : null}
				{errorText ? (
					<div>
						<p className="mb-1 font-medium text-destructive">Error</p>
						<pre className="max-h-40 overflow-auto whitespace-pre-wrap wrap-break-words rounded-lg bg-destructive/5 p-2 text-[11px] leading-4 text-destructive">
							{errorText}
						</pre>
					</div>
				) : null}
			</div>
		</details>
	);
}
