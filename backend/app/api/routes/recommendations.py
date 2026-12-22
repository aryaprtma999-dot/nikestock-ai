from typing import List, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, get_db, require_admin, require_manager
from app.models.user import User
from app.schemas.recommendation import GenerateResponse, RecommendationOut, RejectRequest
from app.services import recommendation_service

router = APIRouter(prefix="/recommendations", tags=["recommendations"])


@router.get("", response_model=List[RecommendationOut])
def list_recommendations(
    status: Optional[str] = None,
    urgensi: Optional[str] = None,
    product_id: Optional[int] = None,
    active_only: bool = Query(True),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    recs = recommendation_service.list_recommendations(db, status, urgensi, product_id, active_only)
    return [recommendation_service.recommendation_to_out(r) for r in recs]


@router.post("/generate", response_model=GenerateResponse)
def generate(db: Session = Depends(get_db), _: User = Depends(require_admin)):
    return recommendation_service.generate_from_latest(db)


@router.post("/{rec_id}/approve", response_model=RecommendationOut)
def approve(rec_id: int, db: Session = Depends(get_db), user: User = Depends(require_manager)):
    return recommendation_service.recommendation_to_out(recommendation_service.approve_recommendation(db, rec_id, user))


@router.post("/{rec_id}/reject", response_model=RecommendationOut)
def reject(rec_id: int, payload: Optional[RejectRequest] = None, db: Session = Depends(get_db), user: User = Depends(require_manager)):
    note = payload.catatan if payload else None
    return recommendation_service.recommendation_to_out(recommendation_service.reject_recommendation(db, rec_id, user, note))


@router.post("/{rec_id}/receive", response_model=RecommendationOut)
def receive(rec_id: int, db: Session = Depends(get_db), user: User = Depends(require_admin)):
    return recommendation_service.recommendation_to_out(recommendation_service.receive_recommendation(db, rec_id, user))
