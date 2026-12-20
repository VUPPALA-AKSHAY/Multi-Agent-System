"""Calls Cloudflare Workers AI and extracts a complete text reply."""
import httpx

from .settings import ACCOUNT, MODEL, TOKEN


async def complete(instruction: str, context: str, budget: int) -> str:
    if not ACCOUNT or not TOKEN:
        raise RuntimeError("Missing configuration")
    url = f"https://api.cloudflare.com/client/v4/accounts/{ACCOUNT}/ai/v1/chat/completions"
    async with httpx.AsyncClient(timeout=60) as client:
        response = await client.post(
            url,
            headers={"Authorization": f"Bearer {TOKEN}"},
            json={
                "model": MODEL,
                "max_tokens": budget,
                "temperature": 0.25,
                "messages": [
                    {"role": "system", "content": instruction},
                    {"role": "user", "content": context},
                ],
            },
        )
        response.raise_for_status()
        choice = response.json()["choices"][0]
        text = choice["message"]["content"].strip()
        if not text or choice.get("finish_reason") == "length":
            raise ValueError("Incomplete provider output")
        return text
