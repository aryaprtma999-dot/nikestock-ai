from datetime import datetime
from typing import Any, Dict, List

from pydantic import BaseModel


class ReportColumn(BaseModel):
    key: str
    label: str


class ReportResponse(BaseModel):
    title: str
    columns: List[ReportColumn]
    rows: List[Dict[str, Any]]
    generated_at: datetime
