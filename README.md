# Agent Application

An AI Agent application built with TypeScript, Node.js, Express, and DeepSeek. The project explores core Agent capabilities, including tool calling, conversation persistence, context management, and streaming responses.

## Features

- **LLM Integration** — Integrate DeepSeek API using the OpenAI-compatible SDK.
- **Tool Calling** — Allow the model to invoke application tools such as time retrieval and mathematical calculations.
- **Agent Loop** — Execute multiple rounds of tool calls until the model produces a final response.
- **Conversation Persistence** — Store conversations and messages in Supabase.
- **Context Management** — Estimate token usage and trim conversation history to fit the context budget.
- **Streaming Responses** — Stream model responses using Server-Sent Events (SSE).

## Tech Stack

| Category | Technology |
|---|---|
| Language | TypeScript |
| Runtime | Node.js |
| Backend | Express |
| LLM | DeepSeek API |
| SDK | OpenAI Node.js SDK |
| Database | Supabase |
| Streaming | Server-Sent Events (SSE) |

## Project Structure

```text
src/
├── agent/
│   └── agent.ts
├── lib/
│   └── supabase.ts
├── repositories/
│   └── conversationRepository.ts
├── tools/
│   └── index.ts
├── chat.ts
├── context.ts
├── conversations.ts
└── index.ts
```

## Getting Started

### 1. Requirements

- Node.js
- npm
- A DeepSeek API key
- A Supabase project

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Copy `.env.example` to `.env`.

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

On macOS or Linux:

```bash
cp .env.example .env
```

Configure the following variables in `.env`:

| Variable | Description |
|---|---|
| `DEEPSEEK_API_KEY` | DeepSeek API key |
| `DEEPSEEK_BASE_URL` | DeepSeek API endpoint |
| `DEEPSEEK_MODEL` | Model name |
| `APP_TIME_ZONE` | Application timezone |
| `PORT` | Backend server port |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SECRET_KEY` | Supabase secret key |
| `MAX_CONTEXT_TOKENS` | Maximum context token budget |

### 4. Run the Backend

Start the development server:

```bash
npm run dev
```

Build the project:

```bash
npm run build
```

Start the production server:

```bash
npm start
```

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/conversations` | Create a conversation |
| POST | `/chat` | Send a message and receive a complete response |
| POST | `/chat/stream` | Send a message and receive a streamed response via SSE |

## Architecture Overview

1. The client sends a message to the backend.
2. The backend loads conversation history from Supabase.
3. The context manager prepares messages within the token budget.
4. The Agent sends messages to the LLM.
5. The LLM may request tool execution.
6. The Agent executes tools and sends their results back to the LLM.
7. The final response is returned to the client and persisted in Supabase.

## Development Roadmap

- [x] LLM API integration
- [x] Conversation persistence
- [x] Tool calling
- [x] Agent execution loop
- [x] Context management
- [x] Backend streaming responses
- [ ] React chat interface
- [ ] ReAct and planning
- [ ] Agent memory
- [ ] RAG integration
- [ ] MCP integration
- [ ] Evaluation and observability
- [ ] Production hardening

## Security Notes

- Never commit `.env` or files containing credentials.
- Use `.env.example` as a configuration template.
- Protect Supabase secret keys and LLM API keys.
- Authentication and production access control are future improvements.

## License

To be determined.
