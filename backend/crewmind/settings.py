"""Loads Cloudflare settings from the environment and .env file."""
import os
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[2]
load_dotenv(ROOT / ".env")

ACCOUNT = os.getenv("CLOUDFLARE_ACCOUNT_ID", "").strip()
TOKEN = os.getenv("CLOUDFLARE_API_TOKEN", "").strip()
MODEL = os.getenv("CLOUDFLARE_MODEL") or "@cf/ibm-granite/granite-4.0-h-micro"
MAX_BRIEF_LENGTH = 2500
