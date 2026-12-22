from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, get_db, require_admin
from app.models.product import Category, Product
from app.models.user import User
from app.schemas.product import CategoryCreate, CategoryOut, CategoryUpdate

router = APIRouter(prefix="/categories", tags=["categories"])


def _to_out(cat: Category, count: int) -> CategoryOut:
    return CategoryOut(id=cat.id, nama=cat.nama, deskripsi=cat.deskripsi, product_count=count)


@router.get("", response_model=List[CategoryOut])
def list_categories(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    rows = db.execute(
        select(Category, func.count(Product.id)).outerjoin(Product, Product.kategori_id == Category.id).group_by(Category.id).order_by(Category.nama)
    ).all()
    return [_to_out(cat, int(count)) for cat, count in rows]


@router.post("", response_model=CategoryOut, status_code=201)
def create_category(payload: CategoryCreate, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    nama = payload.nama.strip()
    if db.execute(select(Category.id).where(func.lower(Category.nama) == nama.lower())).first():
        raise HTTPException(status_code=409, detail="Nama kategori sudah ada")
    cat = Category(nama=nama, deskripsi=payload.deskripsi)
    db.add(cat)
    db.commit()
    db.refresh(cat)
    return _to_out(cat, 0)


@router.patch("/{category_id}", response_model=CategoryOut)
def update_category(category_id: int, payload: CategoryUpdate, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    cat = db.get(Category, category_id)
    if cat is None:
        raise HTTPException(status_code=404, detail="Kategori tidak ditemukan")
    data = payload.model_dump(exclude_unset=True)
    if data.get("nama"):
        nama = data["nama"].strip()
        dup = db.execute(select(Category.id).where(func.lower(Category.nama) == nama.lower(), Category.id != category_id)).first()
        if dup:
            raise HTTPException(status_code=409, detail="Nama kategori sudah ada")
        cat.nama = nama
    if "deskripsi" in data:
        cat.deskripsi = data["deskripsi"]
    db.commit()
    db.refresh(cat)
    count = db.execute(select(func.count()).select_from(Product).where(Product.kategori_id == category_id)).scalar_one()
    return _to_out(cat, int(count))


@router.delete("/{category_id}")
def delete_category(category_id: int, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    cat = db.get(Category, category_id)
    if cat is None:
        raise HTTPException(status_code=404, detail="Kategori tidak ditemukan")
    count = db.execute(select(func.count()).select_from(Product).where(Product.kategori_id == category_id)).scalar_one()
    if count > 0:
        raise HTTPException(status_code=409, detail="Kategori masih dipakai oleh produk dan tidak dapat dihapus")
    db.delete(cat)
    db.commit()
    return {"message": "Kategori dihapus"}
