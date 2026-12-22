import math
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.core.deps import get_current_user, get_db, require_admin
from app.models.product import Category, Product
from app.models.stock import MovementType
from app.models.user import User
from app.schemas.common import Page
from app.schemas.product import ProductCreate, ProductOut, ProductUpdate
from app.services.stock_service import apply_movement

router = APIRouter(prefix="/products", tags=["products"])


def _get_product(db: Session, product_id: int) -> Product:
    product = db.execute(select(Product).options(joinedload(Product.category)).where(Product.id == product_id)).scalars().unique().one_or_none()
    if product is None:
        raise HTTPException(status_code=404, detail="Produk tidak ditemukan")
    return product


@router.get("", response_model=Page[ProductOut])
def list_products(
    search: Optional[str] = None,
    category_id: Optional[int] = None,
    low_stock: Optional[bool] = None,
    is_active: Optional[bool] = None,
    page: int = Query(1, ge=1),
    size: int = Query(10, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    stmt = select(Product).options(joinedload(Product.category))
    count_stmt = select(func.count()).select_from(Product)
    conditions = []
    if search and search.strip():
        like = f"%{search.strip()}%"
        conditions.append(or_(Product.nama.ilike(like), Product.sku.ilike(like)))
    if category_id:
        conditions.append(Product.kategori_id == category_id)
    if low_stock is True:
        conditions.append(Product.stok <= Product.stok_minimum)
    if is_active is not None:
        conditions.append(Product.is_active.is_(is_active))
    for c in conditions:
        stmt = stmt.where(c)
        count_stmt = count_stmt.where(c)
    total = int(db.execute(count_stmt).scalar_one())
    rows = (
        db.execute(stmt.order_by(Product.nama.asc(), Product.ukuran.asc().nullsfirst()).offset((page - 1) * size).limit(size))
        .scalars()
        .unique()
        .all()
    )
    return Page[ProductOut](
        items=[ProductOut.from_orm_product(p) for p in rows],
        total=total,
        page=page,
        size=size,
        pages=max(1, math.ceil(total / size)),
    )


@router.get("/{product_id}", response_model=ProductOut)
def get_product(product_id: int, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    return ProductOut.from_orm_product(_get_product(db, product_id))


@router.post("", response_model=ProductOut, status_code=201)
def create_product(payload: ProductCreate, db: Session = Depends(get_db), user: User = Depends(require_admin)):
    sku = payload.sku.strip().upper()
    if db.execute(select(Product.id).where(func.upper(Product.sku) == sku)).first():
        raise HTTPException(status_code=409, detail="SKU sudah digunakan produk lain")
    if db.get(Category, payload.kategori_id) is None:
        raise HTTPException(status_code=400, detail="Kategori tidak ditemukan")
    product = Product(
        sku=sku,
        nama=payload.nama.strip(),
        kategori_id=payload.kategori_id,
        ukuran=payload.ukuran,
        warna=payload.warna,
        harga_jual=payload.harga_jual,
        harga_modal=payload.harga_modal,
        stok=0,
        stok_minimum=payload.stok_minimum,
        lead_time_days=payload.lead_time_days,
        is_active=payload.is_active,
    )
    db.add(product)
    db.flush()
    if payload.stok > 0:
        apply_movement(
            db,
            product_id=product.id,
            tipe=MovementType.masuk,
            jumlah=payload.stok,
            created_by=user.id,
            catatan="Saldo awal produk",
            referensi_tipe="saldo_awal",
            commit=False,
        )
    db.commit()
    return ProductOut.from_orm_product(_get_product(db, product.id))


@router.patch("/{product_id}", response_model=ProductOut)
def update_product(product_id: int, payload: ProductUpdate, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    product = _get_product(db, product_id)
    data = payload.model_dump(exclude_unset=True)
    if data.get("sku"):
        sku = data["sku"].strip().upper()
        dup = db.execute(select(Product.id).where(func.upper(Product.sku) == sku, Product.id != product_id)).first()
        if dup:
            raise HTTPException(status_code=409, detail="SKU sudah digunakan produk lain")
        product.sku = sku
    if data.get("kategori_id") is not None:
        if db.get(Category, data["kategori_id"]) is None:
            raise HTTPException(status_code=400, detail="Kategori tidak ditemukan")
        product.kategori_id = data["kategori_id"]
    for field in ("nama", "ukuran", "warna", "harga_jual", "harga_modal", "stok_minimum", "lead_time_days", "is_active"):
        if field in data and data[field] is not None:
            setattr(product, field, data[field])
    db.commit()
    return ProductOut.from_orm_product(_get_product(db, product_id))


@router.delete("/{product_id}")
def deactivate_product(product_id: int, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    product = _get_product(db, product_id)
    product.is_active = False
    db.commit()
    return {"message": "Produk dinonaktifkan"}
