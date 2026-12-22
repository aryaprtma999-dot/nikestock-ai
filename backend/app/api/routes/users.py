from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.deps import get_db, require_admin
from app.core.security import hash_password
from app.models.user import User
from app.schemas.auth import UserOut
from app.schemas.user import UserCreate, UserUpdate

router = APIRouter(prefix="/users", tags=["users"])


@router.get("", response_model=List[UserOut])
def list_users(db: Session = Depends(get_db), _: User = Depends(require_admin)):
    return db.execute(select(User).order_by(User.id)).scalars().all()


@router.post("", response_model=UserOut, status_code=201)
def create_user(payload: UserCreate, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    email = payload.email.strip().lower()
    exists = db.execute(select(User.id).where(func.lower(User.email) == email)).first()
    if exists:
        raise HTTPException(status_code=409, detail="Email sudah terdaftar")
    user = User(nama=payload.nama.strip(), email=email, password_hash=hash_password(payload.password), role=payload.role, is_active=True)
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.patch("/{user_id}", response_model=UserOut)
def update_user(user_id: int, payload: UserUpdate, db: Session = Depends(get_db), current: User = Depends(require_admin)):
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Pengguna tidak ditemukan")
    if user.id == current.id:
        if payload.is_active is False:
            raise HTTPException(status_code=400, detail="Anda tidak dapat menonaktifkan akun sendiri")
        if payload.role is not None and payload.role.value != "admin":
            raise HTTPException(status_code=400, detail="Anda tidak dapat mengubah role akun sendiri")
    data = payload.model_dump(exclude_unset=True)
    if "nama" in data and data["nama"] is not None:
        user.nama = data["nama"].strip()
    if "role" in data and data["role"] is not None:
        user.role = data["role"]
    if "is_active" in data and data["is_active"] is not None:
        user.is_active = data["is_active"]
    if data.get("password"):
        user.password_hash = hash_password(data["password"])
    db.commit()
    db.refresh(user)
    return user
