from fastapi import APIRouter

from app.api.routes import auth, categories, dashboard, ml, products, recommendations, reports, sales, stock, users

api_router = APIRouter(prefix="/api")
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(categories.router)
api_router.include_router(products.router)
api_router.include_router(stock.router)
api_router.include_router(sales.router)
api_router.include_router(dashboard.router)
api_router.include_router(ml.router)
api_router.include_router(recommendations.router)
api_router.include_router(reports.router)
