import secrets
from datetime import date
from decimal import Decimal

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models.product import Product
from app.models.sale import Sale
from app.models.stock import MovementType
from app.models.user import User
from app.schemas.sale import SaleCreate
from app.services.stock_service import apply_movement


def _generate_invoice(db: Session, tanggal: date) -> str:
    for _ in range(8):
        candidate = f"INV-{tanggal:%Y%m%d}-{secrets.token_hex(2).upper()}"
        exists = db.execute(select(Sale.id).where(Sale.invoice_no == candidate)).first()
        if not exists:
            return candidate
    raise HTTPException(status_code=500, detail="Gagal membuat nomor invoice unik")


def create_sale(db: Session, payload: SaleCreate, user: User) -> Sale:
    if payload.tanggal > date.today():
        raise HTTPException(status_code=400, detail="Tanggal transaksi tidak boleh di masa depan")

    product = db.execute(select(Product).where(Product.id == payload.product_id)).scalar_one_or_none()
    if product is None:
        raise HTTPException(status_code=404, detail="Produk tidak ditemukan")
    if not product.is_active:
        raise HTTPException(status_code=400, detail="Produk tidak aktif")

    unit_price = Decimal(str(payload.harga_satuan)) if payload.harga_satuan is not None else Decimal(product.harga_jual)
    total = (unit_price * payload.jumlah).quantize(Decimal("0.01"))
    invoice = _generate_invoice(db, payload.tanggal)

    sale = Sale(
        invoice_no=invoice,
        product_id=product.id,
        user_id=user.id,
        tanggal=payload.tanggal,
        jumlah=payload.jumlah,
        harga_satuan=unit_price,
        total_harga=total,
        is_promo=payload.is_promo,
        keterangan=payload.keterangan,
    )
    db.add(sale)
    db.flush()

    try:
        apply_movement(
            db,
            product_id=product.id,
            tipe=MovementType.penjualan,
            jumlah=payload.jumlah,
            created_by=user.id,
            catatan=f"Penjualan {invoice}",
            referensi_tipe="sale",
            referensi_id=sale.id,
            commit=False,
        )
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    db.refresh(sale)
    return sale


def sale_to_out(sale: Sale) -> dict:
    return {
        "id": sale.id,
        "invoice_no": sale.invoice_no,
        "product_id": sale.product_id,
        "product_name": sale.product.nama if sale.product else "",
        "product_sku": sale.product.sku if sale.product else "",
        "tanggal": sale.tanggal,
        "jumlah": sale.jumlah,
        "harga_satuan": float(sale.harga_satuan),
        "total_harga": float(sale.total_harga),
        "is_promo": sale.is_promo,
        "keterangan": sale.keterangan,
        "user_name": sale.user.nama if sale.user else "",
        "created_at": sale.created_at,
    }


def list_sales(db: Session, start_date, end_date, product_id, search, page: int, size: int):
    from sqlalchemy import func, or_

    stmt = select(Sale).join(Product, Product.id == Sale.product_id).options(joinedload(Sale.product), joinedload(Sale.user))
    count_stmt = select(func.count()).select_from(Sale).join(Product, Product.id == Sale.product_id)
    conditions = []
    if start_date:
        conditions.append(Sale.tanggal >= start_date)
    if end_date:
        conditions.append(Sale.tanggal <= end_date)
    if product_id:
        conditions.append(Sale.product_id == product_id)
    if search:
        like = f"%{search.strip()}%"
        conditions.append(or_(Sale.invoice_no.ilike(like), Product.nama.ilike(like), Product.sku.ilike(like)))
    for c in conditions:
        stmt = stmt.where(c)
        count_stmt = count_stmt.where(c)
    total = db.execute(count_stmt).scalar_one()
    rows = (
        db.execute(stmt.order_by(Sale.tanggal.desc(), Sale.id.desc()).offset((page - 1) * size).limit(size))
        .scalars()
        .unique()
        .all()
    )
    return rows, total
