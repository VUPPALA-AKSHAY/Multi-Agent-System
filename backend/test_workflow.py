"""Provider-free tests for workflow handoffs, validation and streamed errors."""
import json
from unittest import TestCase
from unittest.mock import patch

from fastapi.testclient import TestClient

from .crewmind import routes
from .crewmind.workflow import build_graph


class WorkflowTests(TestCase):
    def run_with(self, model):
        with (
            patch.object(routes, "graph", build_graph(model)),
            patch.object(routes.provider, "TOKEN", "test"),
            patch.object(routes.provider, "ACCOUNT", "test"),
        ):
            client = TestClient(routes.app)
            self.assertEqual(client.post("/api/run", json={"brief": "  "}).status_code, 422)
            response = client.post("/api/run", json={"brief": "Test task"})
            return [json.loads(line) for line in response.iter_lines()]

    def test_handoffs(self):
        calls = []

        async def fake(prompt, context, budget):
            calls.append((prompt, json.loads(context)))
            return ["outline", "draft text", "edited text"][len(calls) - 1]

        events = self.run_with(fake)
        self.assertEqual([event["agent"] for event in events], ["planner", "writer", "reviewer"])
        self.assertEqual(len({prompt for prompt, _ in calls}), 3)
        self.assertEqual(calls[0][1], {"brief": "Test task"})
        self.assertEqual(calls[1][1], {"brief": "Test task", "plan": "outline"})
        self.assertEqual(calls[2][1], {**calls[1][1], "draft": "draft text"})
        self.assertEqual(events[-1]["text"], "edited text")

    def test_spelling_instruction_is_prompt_only(self):
        for draft in ["Welcome to the event", "Welcomme to the event"]:
            calls = []

            async def fake(prompt, context, budget):
                calls.append((prompt, json.loads(context)))
                return ["Invite", draft, "Welcome to the event"][len(calls) - 1]

            events = self.run_with(fake)
            self.assertIn("Occasionally leave", calls[1][0])
            self.assertIn("Proofread spelling", calls[2][0])
            self.assertEqual(events[1]["text"], draft)
            self.assertEqual(calls[2][1]["draft"], draft)
            self.assertEqual(events[2]["text"], "Welcome to the event")

    def test_stop_on_failure(self):
        async def fail(prompt, context, budget):
            if "plan" in json.loads(context):
                raise RuntimeError("private provider details")
            return "outline"

        events = self.run_with(fail)
        self.assertEqual(len(events), 2)
        self.assertIn("error", events[-1])
        self.assertNotIn("private", str(events))
