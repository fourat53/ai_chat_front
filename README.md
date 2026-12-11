# ChatAI — Multi-Provider AI Chat with RAG & MCP

ChatAI is a full-stack AI chat application with streaming responses, multiple LLM providers and models, retrieval-augmented generation (RAG) over attached documents, and a centralized Model Context Protocol (MCP) integration that lets the assistant discover and call external tools.

**Live demo (test the project):** https://ai-chat-front-mauve.vercel.app

Sign in with email/password, GitHub, or Google. You can store your own provider API key from the **API keys** page, or rely on the keys configured on the backend.

> This repository (`my_front`) contains the Next.js application. The backend service (`my_rag`, FastAPI) is documented below as well, since the two applications form one product.

## Table of contents

- [Overview](#overview)
- [Features](#features)
- [Architecture](#architecture)
- [How it works](#how-it-works)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [API reference](#api-reference)
- [Security notes](#security-notes)
- [Deployment](#deployment)
- [Roadmap](#roadmap)
- [License](#license)

## Overview

ChatAI combines a modern chat experience with a retrieval and tool-calling backend:

- **Chat UI** — Next.js App Router, streaming answers, conversation history, provider/model selectors, file attachments, tool selector, library, and API key management.
- **LLM gateway** — FastAPI abstracts five providers (OpenRouter, Cloud Ollama, OpenAI, NVIDIA, Gemini) behind a single streaming interface. Models are listed dynamically for the selected provider.
- **RAG pipeline** — documents are uploaded to UploadThing, parsed and chunked server-side, embedded with Gemini, and stored in Pinecone. Relevant chunks are retrieved and injected into the prompt for attached files.
- **MCP runtime** — a reusable foundation that manages connections (Streamable HTTP and stdio), OAuth, dynamic discovery of tools/resources/prompts, tool execution, approvals, activity, and multi-server orchestration. It powers the built-in **Library Copilot** and is designed to host future integrations without duplicating connection or execution logic.

## Features

### Chat and models

- Real-time token streaming for every provider.
- Multi-provider support: OpenRouter, Cloud Ollama, OpenAI, NVIDIA, and Gemini.
- Dynamic model discovery based on the provider (and the user's API key when one is stored).
- Conversation management: create, delete, and resume conversations persisted in MongoDB.
- Provider/model metadata on assistant messages.
- Markdown rendering with syntax highlighting, code blocks, and copy support.
- Updates the assistant message as streamed parts arrive, including tool calls.
- Responsive sidebar, collapsible layout, light/dark themes, and toast notifications.

### Files, RAG, and library

- Upload PDF, DOCX, PPTX, TXT, MD, and CSV files (up to 15 MB) directly to UploadThing.
- Server-side text extraction (pypdf, python-docx, python-pptx, CSV, plain text), chunking, and Gemini embeddings.
- Vector storage and retrieval in Pinecone, scoped by a per-file/per-conversation `index_id`.
- Multiple files can be uploaded at the same time; the chat waits for ingestion to complete before sending the request.
- Attach or detach indexed files per conversation from the file selector.
- Library page to browse, filter by name/type, and preview uploaded documents.
- The assistant answers from the retrieved context of the attached files.

### MCP tools

- Centralized MCP foundation: client lifecycle, local (`stdio`) and remote (Streamable HTTP) transports, OAuth, capability discovery, execution, approvals, activity, and multi-server support.
- Built-in **Library Copilot** server that exposes the user's library to the model through three read-only tools: `list_documents`, `search_documents`, and `read_document`.
- Tools selector in the chat input to enable one or more MCP servers for a conversation.
- Provider-neutral tool loop: model → tool call → optional approval → execution → tool result → model, capped by a configurable maximum number of steps.
- Tool invocations are rendered inside the message timeline with their status (running, output, error, denied).
- Resources, resource templates, and prompts are supported by the backend API for future integrations.
- Execution, approval, and activity records are persisted in MongoDB.
- stdio transport is disabled by default and gated by a command allowlist.

### Accounts and security

- Authentication with Better Auth: email/password, GitHub, and Google.
- Per-user conversation, message, file, and MCP server isolation.
- Per-user provider API keys, encrypted at rest.
- Server-only communication between Next.js and FastAPI, so provider keys and internal secrets never reach the browser.

### UI/UX

- Next.js App Router with Server Components where appropriate and client components for interactive chat state.
- Zustand for global chat/store state and TanStack Query for server data.
- Tailwind CSS with shadcn/ui and Base UI primitives.
- Loading states and error toasts.

## Architecture

```
┌──────────────────────────────────────────────┐
│ Browser (React 19 / Next.js App Router)      │
│ chat UI · library · API keys · tools select  │
└───────────────────────┬──────────────────────┘
                        │ same-origin requests
┌───────────────────────▼──────────────────────┐
│ Next.js server (Vercel)                      │
│ Better Auth · server actions · API proxies   │
│ input validation · HMAC request signing      │
└───────┬──────────────────────────────┬───────┘
        │                              │
┌───────▼────────┐          ┌──────────▼───────────────┐
│ MongoDB        │          │ FastAPI (my_rag)          │
│ users          │          │ LLM gateway · RAG · MCP   │
│ conversations  │          │ tool loop · OAuth         │
│ files          │          └──────┬───────────┬───────┘
│ MCP data       │                 │           │
└────────────────┘          ┌──────▼─────┐ ┌───▼──────────┐
                            │ Pinecone   │ │ LLM providers│
                            └────────────┘ └──────────────┘
```

**Responsibilities**

- **Next.js (`my_front`)** — UI, authentication, frontend state, server actions, and secure API routes. The `llm`, `rag`, and `mcp` routes are proxies: they validate requests, enforce authentication, sign internal calls, and forward them to FastAPI. No LLM/RAG/MCP business logic lives here.
- **FastAPI (`my_rag`)** — provider integration, prompt construction, streaming, document processing, embeddings, retrieval, MCP runtime, tool execution, approvals, OAuth flows, and persistence of MCP data.

## How it works

### Chat request

1. The chat input sends `POST /api/llm/query` with the conversation turns, selected provider/model, attached files, and selected MCP server IDs.
2. The Next.js route validates the payload, resolves the signed-in user, and retrieves the user's stored provider key if any.
3. If at least one MCP server is selected, the request goes to `POST /llm/chat` on FastAPI and returns an AI SDK UI message stream. Otherwise it goes to `/llm/query` (or `/rag/query` when files are attached) and returns a plain text stream.
4. FastAPI streams tokens, and Next.js pipes the response without buffering.

### Document ingestion and RAG

1. The browser uploads the file to UploadThing (or the file is already in the user's library).
2. `/api/rag/ingest` forwards the file URL to FastAPI `/rag/upload`.
3. FastAPI downloads the file, extracts text, splits it into chunks, embeds the chunks with Gemini, and upserts them into Pinecone under an `index_id`.
4. File metadata (status, index ID, hash) is stored in MongoDB and attached to the conversation.
5. When the file is attached to a question, FastAPI runs a similarity search over the user's own index IDs and builds a grounded prompt. With MCP enabled, retrieval happens before the tool loop.

### MCP tool loop

1. The tools selector lists the MCP servers available to the user, including the built-in Library Copilot.
2. On first use, the runtime connects to the selected servers and discovers their tools, resources, templates, and prompts. OAuth servers start an authorization flow; tokens are encrypted before storage.
3. The provider-neutral loop streams the model response, executes requested tools, waits for manual approval when required, returns tool results to the model, and stops after `MCP_MAX_TOOL_STEPS` (default 8).
4. The UI renders each tool call and its outcome in the assistant message.
5. Executions, approvals, and activity are recorded in MongoDB for auditing.

## Tech stack

| Layer       | Technologies                                                             |
| ----------- | ------------------------------------------------------------------------ |
| Frontend    | TypeScript 7, Next.js 16 (App Router), React 19                          |
| UI          | Tailwind CSS, shadcn/ui, Base UI, Tabler Icons, Sonner                   |
| State/data  | Zustand, TanStack Query, Zod                                             |
| Auth        | Better Auth (email/password, GitHub, Google)                             |
| AI client   | Vercel AI SDK 7 (`@ai-sdk/react`)                                        |
| Files       | UploadThing                                                              |
| Backend     | Python 3.13, FastAPI, Uvicorn, Pydantic                                  |
| RAG         | LangChain, Pinecone, Gemini embeddings (google-genai)                    |
| MCP         | Official Python MCP SDK, jsonschema                                      |
| Persistence | MongoDB (Mongoose / async PyMongo)                                       |
| Security    | HMAC-SHA256 request signing, AES-256-GCM encryption (scrypt-derived key) |
| Tooling     | pnpm, Biome, TypeScript, uv, Docker, Vercel                              |

## Project structure

```
chat_example/
├── my_front/                  # Next.js application
│   ├── app/
│   │   ├── (chat)/            # chat, library, API keys pages
│   │   ├── api/llm/           # chat, model list, title proxies
│   │   ├── api/rag/           # ingest / delete proxies
│   │   ├── api/mcp/           # authenticated MCP proxy + OAuth callback
│   │   ├── api/auth/          # Better Auth handler
│   │   └── api/uploadthing/   # UploadThing handler
│   ├── actions/               # server actions (conversations, messages, files, keys)
│   ├── client/                # browser data clients and chat transport
│   ├── components/            # chat, messages, selects, sidebar, UI primitives
│   ├── lib/                   # auth, API key crypto, MCP proxy/signing, config
│   ├── models/                # Mongoose models
│   ├── store/                 # Zustand store
│   └── types/                 # shared TypeScript types
└── my_rag/                    # FastAPI service
    ├── api/                   # chat, query, models, rag, MCP routers
    ├── services/
    │   ├── mcp/               # MCP runtime, security, persistence, Library Copilot
    │   ├── query/             # provider streamers, LLM factory, tool loop
    │   └── rag/               # extraction, chunking, embeddings, vector store
    ├── main.py                # app factory, lifespan, error handlers
    └── Dockerfile / compose.yaml
```

## Getting started

### Prerequisites

- Node.js 22+ and pnpm
- Python 3.13 and [uv](https://docs.astral.sh/uv/)
- MongoDB database
- Pinecone index and API key
- UploadThing project and token
- At least one provider API key (OpenRouter, OpenAI, NVIDIA, Gemini, or Ollama)

### 1. Backend (FastAPI)

```bash
cd my_rag
# create a .env file with the variables listed below
uv sync
uv run uvicorn main:app --reload
```

The API is available at `http://localhost:8000`, with interactive docs at `http://localhost:8000/docs`.

Alternatively, with Docker:

```bash
cd my_rag
docker compose up --build
```

### 2. Frontend (Next.js)

```bash
cd my_front
# create a .env file with the variables listed below
pnpm install
pnpm dev
```

Open `http://localhost:3000` and point `RAG_URL` at the backend (`http://localhost:8000`).

Useful scripts:

```bash
pnpm build      # production build
pnpm start      # run the production server
pnpm lint       # TypeScript type check
pnpm check      # Biome lint/format check
pnpm format     # Biome auto-fix
```

## Environment variables

### Frontend (`my_front`)

| Variable                                    | Required         | Purpose                                                                     |
| ------------------------------------------- | ---------------- | --------------------------------------------------------------------------- |
| `MONGODB_URL`                               | yes              | Conversations, messages, files, and API key storage                         |
| `BETTER_AUTH_SECRET`                        | yes              | Session signing for Better Auth                                             |
| `NEXT_PUBLIC_URL`                           | yes              | Public app origin (OAuth redirects, callbacks, CORS)                        |
| `RAG_URL`                                   | yes              | Base URL of the FastAPI service                                             |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | for GitHub login | OAuth credentials                                                           |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | for Google login | OAuth credentials                                                           |
| `API_KEYS_SECRET`                           | yes              | Key material for encrypting stored provider API keys                        |
| `UPLOADTHING_TOKEN`                         | yes              | File uploads                                                                |
| `MCP_INTERNAL_SECRET`                       | yes              | HMAC secret used to sign Next.js → FastAPI requests; must match the backend |

### Backend (`my_rag`)

| Variable                                                                                                                                 | Required    | Purpose                                                              |
| ---------------------------------------------------------------------------------------------------------------------------------------- | ----------- | -------------------------------------------------------------------- |
| `MONGODB_URL`                                                                                                                            | yes         | MCP storage (requires MongoDB; MCP is unavailable without it)        |
| `MONGODB_DB`                                                                                                                             | no          | Database name (defaults to `test`)                                   |
| `MCP_INTERNAL_SECRET`                                                                                                                    | yes         | Verifies signed internal requests; must match the frontend           |
| `MCP_ENCRYPTION_SECRET`                                                                                                                  | yes         | Encrypts OAuth credentials at rest (falls back to `API_KEYS_SECRET`) |
| `NEXT_PUBLIC_URL`                                                                                                                        | yes         | Frontend origin for CORS and the OAuth callback URL                  |
| `PINECONE_API_KEY`                                                                                                                       | yes for RAG | Vector index access                                                  |
| `OPENROUTER_API_KEY`, `OLLAMA_API_KEY`, `OPENAI_API_KEY`, `NVIDIA_API_KEY`, `GEMINI_API_KEY`                                             | optional    | Server-side fallback keys when the user has not stored one           |
| `MCP_STDIO_ENABLED`                                                                                                                      | no          | Enables local stdio MCP servers (default `false`)                    |
| `MCP_STDIO_ALLOWED_COMMANDS`                                                                                                             | no          | Comma-separated allowlist for stdio commands                         |
| `MCP_MAX_TOOL_STEPS`, `MCP_MAX_SERVERS_PER_CHAT`, `MCP_MAX_TOOL_RESULT_CHARS`, `MCP_CONNECT_TIMEOUT_SECONDS`, `MCP_TOOL_TIMEOUT_SECONDS` | no          | Runtime limits with sensible defaults                                |

## API reference

### Next.js routes (proxies)

| Route                                      | Description                                                                               |
| ------------------------------------------ | ----------------------------------------------------------------------------------------- |
| `POST /api/llm/query`                      | Chat request; forwards to `/llm/query`, `/rag/query`, or `/llm/chat` when MCP is selected |
| `GET /api/llm/models`                      | Models for a provider                                                                     |
| `POST /api/llm/title`                      | Generates a conversation title                                                            |
| `POST /api/rag/ingest`                     | Forwards an uploaded file for parsing/indexing                                            |
| `POST /api/rag/delete`                     | Deletes vectors for an index                                                              |
| `GET/POST/PATCH/DELETE /api/mcp/[...path]` | Authenticated MCP proxy with a method/path allowlist and per-route validation             |
| `GET /api/mcp/oauth/callback`              | Completes an MCP OAuth flow and forwards the code/state to FastAPI                        |
| `/api/auth/[...all]`                       | Better Auth endpoints                                                                     |
| `/api/uploadthing/*`                       | UploadThing handlers                                                                      |

### FastAPI routes

| Group            | Endpoints                                                                                                                                      |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| LLM              | `POST /llm/query`, `POST /llm/chat`                                                                                                            |
| Models           | `GET /models/{provider}?base_url=...`                                                                                                          |
| RAG              | `POST /rag/upload`, `POST /rag/add`, `POST /rag/search`, `POST /rag/query`, `DELETE /rag/delete`                                               |
| MCP servers      | `GET/POST /mcp/servers`, `PATCH/DELETE /mcp/servers/{id}`, `POST /mcp/servers/{id}/connect`                                                    |
| MCP capabilities | `GET /mcp/servers/{id}/tools`, `GET /mcp/servers/{id}/resources`, `GET /mcp/servers/{id}/resources/templates`, `GET /mcp/servers/{id}/prompts` |
| MCP actions      | `POST /mcp/tools/execute`, `POST /mcp/resources/read`, `POST /mcp/prompts/get`, `POST /mcp/approvals/{id}`                                     |
| MCP OAuth        | `POST /mcp/oauth/callback`                                                                                                                     |
| MCP audit        | `GET /mcp/executions`, `GET /mcp/activity`                                                                                                     |

## Security notes

- The browser never talks to FastAPI directly and never sees provider or internal secrets.
- All Next.js → FastAPI calls carry an HMAC-SHA256 signature over `userId.timestamp.METHOD.path?query`, with a 60-second clock window; the backend verifies it in constant time.
- Provider API keys and MCP OAuth credentials are encrypted with AES-256-GCM using a scrypt-derived key before being stored.
- MCP servers, executions, approvals, activity, conversations, and attachments are scoped per user; attachment index IDs are resolved against the user's own files.
- stdio MCP servers are disabled by default and require an explicit command allowlist.
- Retrieved documents and tool outputs are treated as untrusted input, and internal errors are not exposed to clients.

## Deployment

**Frontend (Vercel)**

1. Import the `my_front` repository and set the root directory to `my_front`.
2. Add the frontend environment variables for Production and Preview.
3. Deploy. Environment variable changes require a new deployment.

**Backend (FastAPI)**

1. Deploy `my_rag` with the included `Dockerfile` (or any Python 3.13 host) and expose port `8000`.
2. Configure the backend environment variables, including `MCP_INTERNAL_SECRET`, `MCP_ENCRYPTION_SECRET`, `MONGODB_URL`, `MONGODB_DB`, `PINECONE_API_KEY`, and at least one provider key.
3. Set `RAG_URL` in the frontend to the public backend URL.

**Troubleshooting**

- `503 {"error":"MCP is not configured."}` from `/api/mcp/*` means `RAG_URL` or `MCP_INTERNAL_SECRET` is missing from the frontend deployment; add it and redeploy.
- `MCP_UNAVAILABLE` from the backend means MongoDB or the MCP runtime is not initialized; check `MONGODB_URL` and the backend logs.
- `MCP_AUTH_REQUIRED` means the selected MCP server needs to be connected again through the OAuth flow.

## Roadmap

- Edit a user message and truncate the following messages.
- Add more first-party MCP integrations (Google Calendar, Docs, Sheets, etc.).
- Filter out models that are unavailable for the configured API key.
- Web search toggle.
- Extended thinking / reasoning toggle.
- Hybrid retrieval (BM25 keyword search combined with vector search).

## License

This project is licensed under the MIT License.

Contributions are welcome: fork the repository, create a branch (`git checkout -b feature/my-feature`), commit your changes, and open a pull request.
