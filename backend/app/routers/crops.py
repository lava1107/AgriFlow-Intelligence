"""Crops, harvest intelligence, and historical harvest records routers."""

from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database.connection import get_db
from app.intelligence.harvest_engine import compute_harvest_intelligence
from app.models.entities import Crop, Farmer, HarvestRecord
from app.schemas.schemas import CropCreate, CropOut, HarvestRecordCreate, HarvestRecordOut
from app.services.activity_service import log_activity

crops_router = APIRouter(prefix="/api/crops", tags=["Crops"])
harvests_router = APIRouter(prefix="/api/harvests", tags=["Harvest Intelligence"])


@crops_router.get("", response_model=List[CropOut])
def list_crops(db: Session = Depends(get_db)):
    return db.query(Crop).order_by(Crop.expected_harvest_date.asc()).all()


@crops_router.post("", response_model=CropOut, status_code=status.HTTP_201_CREATED)
def create_crop(payload: CropCreate, db: Session = Depends(get_db)):
    farmer = db.query(Farmer).filter(Farmer.id == payload.farmer_id).first()
    if not farmer:
        raise HTTPException(status_code=404, detail="Farmer not found.")
    crop = Crop(**payload.model_dump())
    db.add(crop)
    db.commit()
    db.refresh(crop)
    log_activity(
        db,
        actor=farmer.name,
        module="Harvest Intelligence",
        action="Crop Registered",
        details=f"Registered {crop.estimated_harvest_qty_kg:.0f} kg expected {crop.crop_name} ({crop.location}) due {crop.expected_harvest_date}.",
        severity="success",
    )
    return crop


@crops_router.delete("/{crop_id}")
def delete_crop(crop_id: int, db: Session = Depends(get_db)):
    crop = db.query(Crop).filter(Crop.id == crop_id).first()
    if not crop:
        raise HTTPException(status_code=404, detail="Crop record not found.")
    db.delete(crop)
    db.commit()
    return {"message": "Crop deleted."}


@harvests_router.get("/intelligence")
def get_harvest_intelligence(db: Session = Depends(get_db)):
    return compute_harvest_intelligence(db)


@harvests_router.get("/records", response_model=List[HarvestRecordOut])
def list_harvest_records(db: Session = Depends(get_db)):
    return db.query(HarvestRecord).order_by(HarvestRecord.harvest_date.desc()).all()


@harvests_router.post("/records", response_model=HarvestRecordOut, status_code=status.HTTP_201_CREATED)
def create_harvest_record(payload: HarvestRecordCreate, db: Session = Depends(get_db)):
    farmer = db.query(Farmer).filter(Farmer.id == payload.farmer_id).first()
    if not farmer:
        raise HTTPException(status_code=404, detail="Farmer not found.")
    rec = HarvestRecord(**payload.model_dump())
    db.add(rec)
    db.commit()
    db.refresh(rec)
    log_activity(
        db,
        actor=farmer.name,
        module="Harvest Intelligence",
        action="Harvest Logged",
        details=f"Recorded {rec.quantity_kg:.0f} kg {rec.crop_name} harvest ({rec.quality_grade}) at {rec.location}.",
        severity="info",
    )
    return rec
