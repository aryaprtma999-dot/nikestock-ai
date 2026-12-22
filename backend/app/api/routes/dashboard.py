from typing import List

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, get_db
from app.models.user import User
from app.schemas.dashboard import (
    CategoryStock,
    DashboardResponse,
    DashboardSummary,
    LowStockProduct,
    SalesTrendPoint,
    TopProduct,
)
from app.services import dashboard_service

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/overview", response_model=DashboardResponse)
def overview(days: int = Query(30, ge=7, le=365), db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    return dashboard_service.get_overview(db, days)


@router.get("/summary", response_model=DashboardSummary)
def summary(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    return dashboard_service.get_summary(db)


@router.get("/sales-trend", response_model=List[SalesTrendPoint])
def sales_trend(days: int = Query(30, ge=7, le=365), db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    return dashboard_service.get_sales_trend(db, days)


@router.get("/top-products", response_model=List[TopProduct])
def top_products(limit: int = Query(5, ge=1, le=20), db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    return dashboard_service.get_top_products(db, limit)


@router.get("/stock-by-category", response_model=List[CategoryStock])
def stock_by_category(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    return dashboard_service.get_stock_by_category(db)


@router.get("/low-stock", response_model=List[LowStockProduct])
def low_stock(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    return dashboard_service.get_low_stock_products(db)
