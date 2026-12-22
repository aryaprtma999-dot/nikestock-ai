from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, get_db
from app.models.user import User
from app.services import report_service

router = APIRouter(prefix="/reports", tags=["reports"])


def _respond(report: dict, fmt: str) -> Response:
    if fmt == "csv":
        filename = report["title"].lower().replace(" ", "_").replace("&", "dan").replace("/", "_")[:60] + ".csv"
        return Response(
            content=report_service.to_csv(report),
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )
    return report


@router.get("/sales")
def sales_report(
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    group_by: str = Query("product", pattern="^(product|category|day)$"),
    fmt: str = Query("json", alias="format", pattern="^(json|csv)$"),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return _respond(report_service.sales_report(db, start_date, end_date, group_by), fmt)


@router.get("/stock-movements")
def stock_movements_report(
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    product_id: Optional[int] = None,
    fmt: str = Query("json", alias="format", pattern="^(json|csv)$"),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return _respond(report_service.stock_movements_report(db, start_date, end_date, product_id), fmt)


@router.get("/forecast")
def forecast_report(
    fmt: str = Query("json", alias="format", pattern="^(json|csv)$"),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return _respond(report_service.forecast_report(db), fmt)


@router.get("/model-performance")
def model_performance_report(
    fmt: str = Query("json", alias="format", pattern="^(json|csv)$"),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return _respond(report_service.model_performance_report(db), fmt)
