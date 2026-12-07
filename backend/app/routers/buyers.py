"""Buyers, buyer requests, and Intelligent Market Matching endpoints."""

from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.database.connection import get_db
from app.intelligence.matching_engine import generate_matches_for_inventory
from app.models.entities import Buyer, BuyerMatch, BuyerRequest, ProduceInventory
from app.schemas.schemas import (
    BuyerCreate,
    BuyerMatchOut,
    BuyerOut,
    BuyerRequestCreate,
    BuyerRequestOut,
    MatchActionRequest,
)
from app.services.activity_service import log_activity

buyers_router = APIRouter(prefix="/api/buyers", tags=["Buyers"])
matching_router = APIRouter(prefix="/api/matching", tags=["Market Matching"])


@buyers_router.get("", response_model=List[BuyerOut])
def list_buyers(db: Session = Depends(get_db)):
    return db.query(Buyer).order_by(Buyer.id.asc()).all()


@buyers_router.post("", response_model=BuyerOut, status_code=status.HTTP_201_CREATED)
def create_buyer(payload: BuyerCreate, db: Session = Depends(get_db)):
    count = db.query(Buyer).count() + 1001
    code = f"BUY-{count}"
    while db.query(Buyer).filter(Buyer.buyer_code == code).first():
        count += 1
        code = f"BUY-{count}"
    buyer = Buyer(buyer_code=code, **payload.model_dump())
    db.add(buyer)
    db.commit()
    db.refresh(buyer)
    log_activity(
        db,
        actor="Admin",
        module="Buyers",
        action="Buyer Registered",
        details=f"Registered buyer {buyer.name} ({buyer.location}).",
        severity="success",
    )
    return buyer


@buyers_router.get("/requests", response_model=List[BuyerRequestOut])
def list_buyer_requests(
    status_filter: Optional[str] = Query(None, alias="status"),
    crop: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    q = db.query(BuyerRequest)
    if status_filter:
        q = q.filter(BuyerRequest.status == status_filter)
    if crop:
        q = q.filter(BuyerRequest.required_crop.ilike(f"%{crop}%"))
    rows = q.order_by(BuyerRequest.created_at.desc()).all()
    return [
        BuyerRequestOut(
            id=r.id,
            request_code=r.request_code,
            buyer_id=r.buyer_id,
            required_crop=r.required_crop,
            required_qty_kg=r.required_qty_kg,
            preferred_location=r.preferred_location,
            offered_price_per_kg=r.offered_price_per_kg,
            required_quality=r.required_quality,
            delivery_deadline=r.delivery_deadline,
            status=r.status,
            is_demo_record=r.is_demo_record,
            buyer_name=r.buyer.name if r.buyer else None,
            buyer_type=r.buyer.buyer_type if r.buyer else None,
            created_at=r.created_at,
        )
        for r in rows
    ]


@buyers_router.post("/requests", response_model=BuyerRequestOut, status_code=status.HTTP_201_CREATED)
def create_buyer_request(payload: BuyerRequestCreate, db: Session = Depends(get_db)):
    buyer = db.query(Buyer).filter(Buyer.id == payload.buyer_id).first()
    if not buyer:
        raise HTTPException(status_code=404, detail="Buyer not found.")
    count = db.query(BuyerRequest).count() + 2001
    code = f"REQ-{count}"
    while db.query(BuyerRequest).filter(BuyerRequest.request_code == code).first():
        count += 1
        code = f"REQ-{count}"

    req = BuyerRequest(request_code=code, **payload.model_dump())
    db.add(req)
    db.commit()
    db.refresh(req)

    log_activity(
        db,
        actor=buyer.name,
        module="Buyers",
        action="Buyer Request Created",
        details=f"{buyer.name} requested {req.required_qty_kg:.0f} kg {req.required_crop} at ₹{req.offered_price_per_kg:.2f}/kg ({req.preferred_location}).",
        severity="info",
    )
    return BuyerRequestOut(
        id=req.id,
        request_code=req.request_code,
        buyer_id=req.buyer_id,
        required_crop=req.required_crop,
        required_qty_kg=req.required_qty_kg,
        preferred_location=req.preferred_location,
        offered_price_per_kg=req.offered_price_per_kg,
        required_quality=req.required_quality,
        delivery_deadline=req.delivery_deadline,
        status=req.status,
        is_demo_record=req.is_demo_record,
        buyer_name=buyer.name,
        buyer_type=buyer.buyer_type,
        created_at=req.created_at,
    )


@buyers_router.patch("/requests/{request_id}/cancel")
def cancel_buyer_request(request_id: int, db: Session = Depends(get_db)):
    req = db.query(BuyerRequest).filter(BuyerRequest.id == request_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Buyer request not found.")
    req.status = "cancelled"
    for m in db.query(BuyerMatch).filter(BuyerMatch.buyer_request_id == req.id).all():
        m.status = "cancelled"
    db.commit()
    log_activity(
        db,
        actor="Buyer Portal",
        module="Buyers",
        action="Buyer Request Cancelled",
        details=f"Request {req.request_code} ({req.required_crop}) cancelled.",
        severity="warning",
    )
    return {"message": f"Buyer request {req.request_code} cancelled."}


@matching_router.get("/inventory/{inventory_id}", response_model=List[BuyerMatchOut])
def get_or_compute_matches(inventory_id: int, refresh: bool = True, db: Session = Depends(get_db)):
    inv = db.query(ProduceInventory).filter(ProduceInventory.id == inventory_id).first()
    if not inv:
        raise HTTPException(status_code=404, detail="Produce inventory lot not found.")
    if refresh:
        generate_matches_for_inventory(db, inv, persist=True)

    rows = (
        db.query(BuyerMatch)
        .filter(BuyerMatch.inventory_id == inventory_id)
        .order_by(BuyerMatch.match_score.desc())
        .all()
    )
    return [
        BuyerMatchOut(
            id=m.id,
            inventory_id=m.inventory_id,
            buyer_request_id=m.buyer_request_id,
            buyer_name=m.buyer_request.buyer.name if m.buyer_request and m.buyer_request.buyer else None,
            buyer_location=m.buyer_request.preferred_location if m.buyer_request else None,
            required_crop=m.buyer_request.required_crop if m.buyer_request else None,
            requested_qty_kg=m.buyer_request.required_qty_kg if m.buyer_request else None,
            matched_qty_kg=m.matched_qty_kg,
            offered_price_per_kg=m.offered_price_per_kg,
            estimated_distance_km=m.estimated_distance_km,
            estimated_transport_cost=m.estimated_transport_cost,
            other_costs=m.other_costs,
            estimated_net_return=m.estimated_net_return,
            match_score=m.match_score,
            reason=m.reason,
            status=m.status,
            created_at=m.created_at,
        )
        for m in rows
    ]


@matching_router.post("/{match_id}/action")
def act_on_match(match_id: int, payload: MatchActionRequest, db: Session = Depends(get_db)):
    match = db.query(BuyerMatch).filter(BuyerMatch.id == match_id).first()
    if not match:
        raise HTTPException(status_code=404, detail="Match record not found.")

    action_map = {
        "accept": "accepted",
        "reject": "rejected",
        "send_for_confirmation": "pending_confirmation",
    }
    new_status = action_map[payload.action]
    match.status = new_status

    if new_status == "accepted":
        if match.inventory:
            match.inventory.status = "matched"
        if match.buyer_request:
            match.buyer_request.status = "matched"

    db.commit()
    buyer_name = match.buyer_request.buyer.name if match.buyer_request and match.buyer_request.buyer else "Buyer"
    log_activity(
        db,
        actor=payload.actor or "Manager",
        module="Market Matching",
        action=f"Match {new_status.replace('_', ' ').title()}",
        details=f"Match #{match.id} with {buyer_name} (Net Return ₹{match.estimated_net_return:,.0f}) marked '{new_status}'.",
        severity="success" if new_status == "accepted" else "info",
    )
    return {"id": match.id, "status": match.status, "message": f"Match updated to {new_status}."}
