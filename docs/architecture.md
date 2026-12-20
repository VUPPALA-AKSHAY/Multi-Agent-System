# CrewMind architecture

```mermaid
flowchart LR
  UI[Browser] -->|POST /api/run| API[FastAPI]
  API --> P[Planner]
  P -->|brief + plan| W[Writer]
  W -->|brief + plan + draft| R[Reviewer]
  R --> F[Final answer]
  P -.-> CF[Workers AI]
  W -.-> CF
  R -.-> CF
```

CrewMind separates the HTTP layer from the graph runtime. `backend/crewmind/routes.py` validates requests, streams graph updates, and serves static files. `backend/crewmind/workflow.py` owns the `Work` state, the three role prompts, the token budgets, and the compiled LangGraph. `backend/crewmind/provider.py` is the only module that knows the Workers AI URL, credentials, and response shape. The browser renders completed stages as they arrive instead of reconstructing the graph on its own.

LangGraph coordinates a fixed sequence because each role needs the previous role's work. A successful run uses exactly three inference calls. There is no supervisor model, automatic retry, or revision loop. Each role has an independent system instruction and output budget. All three roles share one hosted model to keep configuration simple, which also means the reviewer can repeat the writer's mistakes.

The `Work` state starts with `brief`. Planner adds `plan`, Writer adds `draft`, and Reviewer adds `final`. Each node returns only its new field. FastAPI forwards graph updates as newline-delimited JSON after each stage, so the browser displays completed stages while the next one runs. This is stage-level streaming.

Every request has its own state. The browser saves up to ten completed runs in local storage, visible to anyone using that browser profile. The FastAPI app exposes only the API routes and static assets from `frontend/`; credentials remain in server-side environment variables. A public deployment would need access controls, quota protection, and a privacy review.
