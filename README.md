# CrewMind - Multi-Agent Writing System

CrewMind is the third technical evaluation project, built for **L3-01: Multi-Agent System with LangGraph**. It turns a short writing brief into a plan, a first draft, and an edited answer using three role-specialised agents in a fixed LangGraph workflow. The browser shows each handoff as it completes and lets you compare the reviewer's edits with the writer's original draft.

The default model provider is Cloudflare Workers AI. No local model or database is used.

## Live demo

[Open CrewMind on Vercel](https://multi-agent-system-wine-ten.vercel.app/)

Hosted runs use the project owner's Workers AI quota. **View recorded example** opens a completed run without making model calls.

## What the project demonstrates

- A LangGraph `StateGraph` with three role-specialised agent nodes and explicit handoffs
- A shared typed `Work` state that grows from brief to plan, draft, and final answer
- Role-specific system instructions and independent output token budgets
- Asynchronous Cloudflare Workers AI inference through its OpenAI-compatible endpoint
- Pydantic request validation before any provider call
- Stage-level streaming over newline-delimited JSON as each graph update completes
- A browser-only review comparison that highlights additions and removals between draft and final
- Local task history, a recorded example, responsive layout, and light/dark themes

## Graph architecture

```mermaid
flowchart LR
    START([START]) --> ingest[Ingest brief]
    ingest --> validate{Valid brief?}
    validate -->|no| reject[HTTP 422]
    validate -->|yes| planner[Planner]
    planner -->|brief + plan| writer[Writer]
    writer -->|brief + plan + draft| reviewer[Reviewer]
    reviewer -->|final| respond[Stream event]
    respond --> END([END])
    planner -.->|provider error| failure[Error event]
    writer -.->|provider error| failure
    reviewer -.->|provider error| failure
```

The compiled LangGraph contains three agent nodes — `planner`, `writer`, and `reviewer` — connected in a fixed linear sequence. Ingest, validation, event streaming, and browser rendering wrap that graph in the FastAPI and frontend layers. The flow has six stages:

1. **Ingest** receives `POST /api/run` with a writing brief.
2. **Validate** trims the brief and enforces the 1–2,500 character limit. Invalid requests stop at HTTP 422 before inference.
3. **Planner** reads the brief and returns a short work plan covering audience, required content, and constraints.
4. **Writer** receives the brief and plan, then produces the first draft.
5. **Reviewer** receives the brief, plan, and draft, then proofreads and edits against the original request.
6. **Stream** yields one JSON line per completed graph update so the browser can display each agent's contribution while the next agent runs. A provider failure produces an error line and stops the workflow.

A successful run makes exactly three inference calls. There is no supervisor model, automatic retry, or revision loop.

### Modules

The project is split into `backend/` (Python) and `frontend/` (UI). The Python code is organised as a small package under `backend/crewmind/`:

| Module | Responsibility |
| --- | --- |
| `settings.py` | Loads `.env`, Cloudflare credentials, model name, and brief length limit |
| `models.py` | Pydantic `Task` request model and validation constraint |
| `provider.py` | Calls Cloudflare Workers AI and extracts a complete reply |
| `workflow.py` | Defines `Work`, role prompts, budgets, handoffs, and the compiled LangGraph |
| `routes.py` | FastAPI routes, NDJSON streaming, error events, and static frontend serving |
| `__init__.py` | Marks the CrewMind package |

`backend/main.py` is the entry point. It supports both `uvicorn main:app` from `backend/` and `uvicorn backend.main:app` from the project root.

## State, memory and settings

`backend/crewmind/workflow.py` defines the shared `Work` state:

| Field | Type | Added by |
| --- | --- | --- |
| `brief` | `str` | Incoming request |
| `plan` | `str` | Planner |
| `draft` | `str` | Writer |
| `final` | `str` | Reviewer |

Each node receives the current state as JSON and returns only its new field. The handoff chain is therefore:

| Stage | Input state | Output field | Token budget |
| --- | --- | --- | --- |
| Planner | `brief` | `plan` | 200 |
| Writer | `brief`, `plan` | `draft` | 600 |
| Reviewer | `brief`, `plan`, `draft` | `final` | 700 |

The Writer prompt asks for an occasional minor spelling mistake in ordinary prose so the Reviewer has something to catch; most drafts should be clean, and facts, names, numbers, dates, quoted text, links, and code must never be altered. Because all three roles share one model, the Reviewer can also repeat the Writer's mistakes.

The server is stateless. Every request starts with its own `Work` state. The browser keeps up to ten completed runs in `localStorage` under `crewmind.history`, and stores the theme preference under `crewmind.theme`. Nothing from a previous run is sent back to the model unless it is part of the current brief.

Environment settings are read from `.env` in the project root:

| Variable | Purpose |
| --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account that owns Workers AI access |
| `CLOUDFLARE_API_TOKEN` | API token with Workers AI inference permission |
| `CLOUDFLARE_MODEL` | Optional model override; defaults to `@cf/ibm-granite/granite-4.0-h-micro` |

`backend/.env.example` is the template. Keep `.env` private and never commit real credentials.

## API

### `GET /api/health`

Reports the configured model and whether Cloudflare credentials are present. It does not call Workers AI.

```json
{"configured":true,"model":"@cf/ibm-granite/granite-4.0-h-micro"}
```

### `POST /api/run`

Starts a workflow run.

```json
{"brief":"Write a friendly launch email for StudyNest, a student app for organizing class notes."}
```

The response is streamed as `application/x-ndjson` with one JSON object per completed stage:

```json
{"agent":"planner","text":"- **Audience:** Students\n- **Goal:** Introduce StudyNest..."}
{"agent":"writer","text":"Subject: Meet StudyNest..."}
{"agent":"reviewer","text":"Subject: Meet StudyNest..."}
```

Validation failures return HTTP 422. Missing configuration returns HTTP 503. If a provider call fails after streaming has started, the response emits an error line and stops; results from completed stages stay visible in the browser.

The static frontend is served from the same FastAPI app. `/example.json` supplies the recorded workflow so the comparison and history views work without inference. FastAPI also exposes interactive API documentation at `/docs` while the server is running.

Run `python -m unittest backend.test_workflow -v` using an environment with the backend dependencies installed. The tests use a fake provider to verify handoffs, prompt separation, validation, and streamed failure handling.

## Design decisions

- **Fixed pipeline instead of a supervisor:** Each role needs the previous role's output, so a linear graph is easier to inspect and cheaper to run than an open-ended agent loop. The trade-off is a maximum of one review pass.
- **Explicit typed state:** `Work` is a small `TypedDict` that names every handoff field. Each node writes only its assigned field, keeping responsibilities visible in code and tests.
- **Role prompts and budgets:** Separate instructions and token limits keep planning short, writing bounded, and review focused. Sharing one hosted model keeps configuration simple while still demonstrating role specialisation.
- **Stage-level streaming:** `graph.astream(..., stream_mode="updates")` sends output as soon as each node finishes. This shows the multi-agent handoffs clearly, though the first result appears only after the Planner completes.
- **Single provider boundary:** Only `provider.py` knows the Workers AI URL, authentication, and response shape. The workflow calls a small `complete(instruction, context, budget)` function and the tests replace it with a fake.
- **Stateless server, browser-owned history:** No database is needed. Each run is isolated on the server; history and the draft comparison live in the browser and disappear when storage is cleared.
- **Recorded example and local comparison:** The demo can be evaluated without credentials or inference quota. The diff uses a longest-common-subsequence comparison in the browser, so **Compare edits** makes no model calls.
- **Deployment:** `vercel.json` builds `backend/main.py` with `@vercel/python` and routes all paths to it. Cloudflare credentials are set as Vercel environment variables and excluded from Git.

## Project structure

```text
L3-01/
├── backend/
│   ├── main.py
│   ├── requirements.txt
│   ├── .env.example
│   ├── __init__.py
│   ├── test_workflow.py
│   └── crewmind/
│       ├── __init__.py
│       ├── settings.py
│       ├── models.py
│       ├── provider.py
│       ├── workflow.py
│       └── routes.py
├── frontend/
│   ├── index.html
│   ├── styles.css
│   ├── chat.js
│   └── example.json
├── docs/
│   ├── architecture.md
│   └── sample_execution_trace.md
├── README.md
├── vercel.json
├── .python-version
├── .gitignore
└── .vercelignore
```

### Backend

| File | Responsibility |
| --- | --- |
| `backend/main.py` | Application entry point; supports both `main:app` and `backend.main:app` |
| `backend/requirements.txt` | Pinned Python dependencies |
| `backend/.env.example` | Environment variable template |
| `backend/__init__.py` | Marks the backend package |
| `backend/test_workflow.py` | Provider-free tests for handoffs, validation, prompts, and failure handling |
| `backend/crewmind/__init__.py` | Marks the CrewMind package |
| `backend/crewmind/settings.py` | Loads `.env`, model name, and length limit |
| `backend/crewmind/models.py` | Pydantic request model with brief constraints |
| `backend/crewmind/provider.py` | Workers AI request, reply extraction, and completeness check |
| `backend/crewmind/workflow.py` | LangGraph nodes, role prompts, budgets, state, and handoffs |
| `backend/crewmind/routes.py` | FastAPI routes, streamed NDJSON events, and static UI serving |

### Frontend

| File | Responsibility |
| --- | --- |
| `frontend/index.html` | Workspace markup, templates, workflow panel, result view, and history dialog |
| `frontend/styles.css` | Responsive layout and light/dark theme styles |
| `frontend/chat.js` | API client, stage rendering, history, copy, and draft comparison |
| `frontend/example.json` | Recorded three-stage run used by the demo and history dialog |

### Docs

| File | Purpose |
| --- | --- |
| `docs/architecture.md` | Runtime flow, handoffs, state, and deployment notes |
| `docs/sample_execution_trace.md` | Real three-stage run used for the recorded example |

### Project root

| File | Purpose |
| --- | --- |
| `README.md` | Project documentation |
| `vercel.json` | `@vercel/python` build and catch-all route to `backend/main.py` |
| `.python-version` | Pins Python 3.12 for Vercel builds |
| `.gitignore` | Keeps `.env`, virtual environments, caches, and Vercel files out of Git |
| `.vercelignore` | Keeps local-only files, docs, and tests out of Vercel deployments |
