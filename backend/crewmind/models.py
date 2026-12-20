"""Request model and validation limits for the writing workflow."""
from typing import Annotated

from pydantic import BaseModel, StringConstraints

from .settings import MAX_BRIEF_LENGTH

Brief = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=MAX_BRIEF_LENGTH)]


class Task(BaseModel):
    brief: Brief
