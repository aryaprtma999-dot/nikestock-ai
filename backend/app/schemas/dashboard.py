from typing import List, Optional

from pydantic import BaseModel


class DashboardSummary(BaseModel):
    total_products: int
    total_stock_units: int
    inventory_value: float
    low_stock_count: int
    sales_30d_units: int
    sales_30d_revenue: float
    sales_prev_30d_revenue: float
    revenue_growth_pct: Optional[float] = None
    pending_recommendations: int
    active_model_mape: Optional[float] = None
    active_model_version: Optional[str] = None
    active_model_name: Optional[str] = None
    last_forecast_horizon: Optional[int] = None


class SalesTrendPoint(BaseModel):
    date: str
    units: int
    revenue: float


class TopProduct(BaseModel):
    product_id: int
    sku: str
    nama: str
    units_sold: int
    revenue: float


class CategoryStock(BaseModel):
    category_id: int
    category_name: str
    total_stock: int
    product_count: int
    inventory_value: float


class LowStockProduct(BaseModel):
    product_id: int
    sku: str
    nama: str
    stok: int
    stok_minimum: int
    lead_time_days: int


class DashboardResponse(BaseModel):
    summary: DashboardSummary
    sales_trend: List[SalesTrendPoint]
    top_products: List[TopProduct]
    stock_by_category: List[CategoryStock]
    low_stock_products: List[LowStockProduct]
