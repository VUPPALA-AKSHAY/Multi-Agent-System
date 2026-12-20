"""Application entry point: run uvicorn main:app from backend or backend.main:app from the root."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from backend.crewmind.routes import app
