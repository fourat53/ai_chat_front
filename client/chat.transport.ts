import {
	type ChatTransport,
	DefaultChatTransport,
	TextStreamChatTransport,
} from "ai";
import { waitForIngest } from "@/client/file.client";
import type { ConvFile } from "@/types/file.type";
import type { Message } from "@/types/message.type";

type SendMessagesOptions = Parameters<
	ChatTransport<Message>["sendMessages"]
>[0];

type ChatRequestBody = { ragFiles?: ConvFile[]; mcpServerIds?: string[] };

function bodyOf(body: unknown): ChatRequestBody {
	if (typeof body !== "object" || body === null) return {};
	return body as ChatRequestBody;
}

function hasMcpSelection(body: unknown): boolean {
	const ids = bodyOf(body).mcpServerIds;
	return Array.isArray(ids) && ids.length > 0;
}

function ragFilesOf(body: unknown): ConvFile[] {
	const files = bodyOf(body).ragFiles;
	return Array.isArray(files) ? files : [];
}

class ChatProxyTransport implements ChatTransport<Message> {
	constructor(
		private readonly textTransport: ChatTransport<Message>,
		private readonly uiTransport: ChatTransport<Message>,
	) {}

	async sendMessages(options: SendMessagesOptions) {
		const ragFiles = ragFilesOf(options.body);
		let body = options.body;
		if (ragFiles.length) {
			const ingestResults = await Promise.all(
				ragFiles.map((file) => waitForIngest(file.indexId)),
			);
			if (options.abortSignal?.aborted)
				throw new DOMException("Aborted", "AbortError");
			const readyFiles = ragFiles.filter((_, index) => ingestResults[index]);
			if (!readyFiles.length) {
				throw new Error("The attached files could not be processed.");
			}
			body = { ...body, ragFiles: readyFiles };
		}

		if (hasMcpSelection(body)) {
			return this.uiTransport.sendMessages({ ...options, body });
		}
		if (!ragFiles.length) return this.textTransport.sendMessages(options);
		return this.textTransport.sendMessages({ ...options, body });
	}

	reconnectToStream(
		options: Parameters<ChatTransport<Message>["reconnectToStream"]>[0],
	) {
		if (hasMcpSelection(options.body)) {
			return this.uiTransport.reconnectToStream(options);
		}
		return this.textTransport.reconnectToStream(options);
	}
}

export function createChatTransport(): ChatTransport<Message> {
	return new ChatProxyTransport(
		new TextStreamChatTransport({ api: "/api/llm/query" }),
		new DefaultChatTransport<Message>({ api: "/api/llm/query" }),
	);
}
