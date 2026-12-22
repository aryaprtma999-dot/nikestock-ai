from typing import Any, Dict, List

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, get_db, require_admin
from app.models.user import User
from app.schemas.ml import ForecastDetail, ModelRunOut, PredictRequest, PredictResponse
from app.services import ml_service

router = APIRouter(prefix="/ml", tags=["machine-learning"])


@router.post("/train", response_model=ModelRunOut)
def train(db: Session = Depends(get_db), user: User = Depends(require_admin)):
    run = ml_service.train_and_register(db, user)
    return ml_service.run_to_out(run)


@router.get("/models", response_model=List[ModelRunOut])
def list_models(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    return [ml_service.run_to_out(r) for r in ml_service.list_model_runs(db)]


@router.get("/models/active", response_model=ModelRunOut)
def active_model(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    return ml_service.run_to_out(ml_service.get_active_run(db))


@router.post("/predict", response_model=PredictResponse)
def predict(payload: PredictRequest, db: Session = Depends(get_db), user: User = Depends(require_admin)):
    return ml_service.run_prediction(db, payload.horizon_days, user)


@router.get("/predictions", response_model=Dict[str, Any])
def predictions(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    return ml_service.get_predictions_payload(db)


@router.get("/forecast/{product_id}", response_model=ForecastDetail)
def forecast_detail(product_id: int, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    return ml_service.get_forecast_detail(db, product_id)
