"""Pydantic v2 request and response schemas for AgriFlow Intelligence."""

from datetime import date, datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict, Field


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# --- Auth & Users ---
class UserLogin(BaseModel):
    username: str = Field(..., min_length=2, max_length=64)
    password: str = Field(..., min_length=4, max_length=128)


class UserRegister(BaseModel):
    username: str = Field(..., min_length=2, max_length=64)
    full_name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=5, max_length=150)
    password: str = Field(..., min_length=6, max_length=128)
    role: str = Field(default="farmer")


class UserOut(ORMModel):
    id: int
    username: str
    full_name: str
    email: str
    role: str
    farmer_id: Optional[int] = None
    buyer_id: Optional[int] = None
    is_active: bool


class UserAdminUpdate(BaseModel):
    role: Optional[str] = Field(None, pattern="^(admin|farmer|buyer)$")
    is_active: Optional[bool] = None
    farmer_id: Optional[int] = None
    buyer_id: Optional[int] = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# --- Farmers ---
class FarmerBase(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    phone: str = Field(..., min_length=8, max_length=24)
    village: str = Field(..., min_length=2, max_length=100)
    district: str = Field(..., min_length=2, max_length=100)
    state: str = Field(..., min_length=2, max_length=100)
    farm_area_acres: float = Field(..., gt=0, le=5000)
    main_crops: str = Field(..., min_length=2, max_length=255)


class FarmerCreate(FarmerBase):
    farmer_code: Optional[str] = None


class FarmerUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=120)
    phone: Optional[str] = Field(None, min_length=8, max_length=24)
    village: Optional[str] = Field(None, min_length=2, max_length=100)
    district: Optional[str] = Field(None, min_length=2, max_length=100)
    state: Optional[str] = Field(None, min_length=2, max_length=100)
    farm_area_acres: Optional[float] = Field(None, gt=0, le=5000)
    main_crops: Optional[str] = Field(None, min_length=2, max_length=255)


class FarmerOut(FarmerBase, ORMModel):
    id: int
    farmer_code: str
    created_at: datetime
    updated_at: datetime


# --- Crops & Harvests ---
class CropCreate(BaseModel):
    farmer_id: int
    crop_name: str = Field(..., min_length=2, max_length=80)
    crop_type: str = Field(..., min_length=2, max_length=60)
    variety: Optional[str] = None
    location: str = Field(..., min_length=2, max_length=100)
    planted_area_acres: float = Field(default=1.0, gt=0)
    expected_harvest_date: date
    estimated_harvest_qty_kg: float = Field(..., ge=0)
    current_available_qty_kg: float = Field(default=0.0, ge=0)
    status: str = Field(default="growing")


class CropOut(CropCreate, ORMModel):
    id: int
    created_at: datetime


class HarvestRecordCreate(BaseModel):
    farmer_id: int
    crop_id: Optional[int] = None
    crop_name: str = Field(..., min_length=2, max_length=80)
    harvest_date: date
    quantity_kg: float = Field(..., gt=0)
    quality_grade: str = Field(default="Grade A")
    location: str = Field(..., min_length=2, max_length=100)
    season: Optional[str] = "Rabi"
    notes: Optional[str] = None


class HarvestRecordOut(HarvestRecordCreate, ORMModel):
    id: int
    created_at: datetime


# --- Produce Inventory ---
class InventoryCreate(BaseModel):
    farmer_id: int
    crop_name: str = Field(..., min_length=2, max_length=80)
    crop_type: str = Field(default="Vegetable")
    available_qty_kg: float = Field(..., gt=0)
    harvest_date: date
    location: str = Field(..., min_length=2, max_length=100)
    quality_grade: str = Field(default="Grade A")
    expected_price_per_kg: float = Field(..., gt=0)
    storage_temp_c: float = Field(default=25.0, ge=-5, le=55)
    humidity_pct: float = Field(default=65.0, ge=0, le=100)
    transport_delay_hours: float = Field(default=0.0, ge=0, le=120)
    storage_condition: str = Field(default="Ambient Shed")


class InventoryOut(InventoryCreate, ORMModel):
    id: int
    lot_code: str
    status: str
    is_demo_record: bool
    farmer_name: Optional[str] = None
    created_at: datetime


# --- Quality & Spoilage ---
class QualityEvaluateRequest(BaseModel):
    inventory_id: Optional[int] = None
    crop_name: str = Field(..., min_length=2, max_length=80)
    harvest_date: date
    quantity_kg: float = Field(..., gt=0)
    storage_temp_c: float = Field(..., ge=-5, le=55)
    humidity_pct: float = Field(..., ge=0, le=100)
    transport_delay_hours: float = Field(default=0.0, ge=0, le=120)
    quality_condition: str = Field(default="Good")
    storage_condition: str = Field(default="Ambient Shed")
    save_record: bool = True


class QualityAssessmentOut(ORMModel):
    id: int
    inventory_id: Optional[int]
    crop_name: str
    harvest_date: date
    quantity_kg: float
    storage_temp_c: float
    humidity_pct: float
    transport_delay_hours: float
    quality_condition: str
    storage_condition: str
    risk_score: float
    risk_category: str
    handling_priority: str
    factors: List[str] = []
    suggested_action: str
    model_layer_note: Optional[str]
    created_at: datetime


# --- Buyers & Market Matching ---
class BuyerCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    buyer_type: str = Field(default="Wholesale Mandi")
    contact_person: str = Field(..., min_length=2, max_length=100)
    phone: str = Field(..., min_length=8, max_length=24)
    location: str = Field(..., min_length=2, max_length=100)
    reliability_score: float = Field(default=0.9, ge=0, le=1.0)


class BuyerOut(BuyerCreate, ORMModel):
    id: int
    buyer_code: str
    created_at: datetime


class BuyerRequestCreate(BaseModel):
    buyer_id: int
    required_crop: str = Field(..., min_length=2, max_length=80)
    required_qty_kg: float = Field(..., gt=0)
    preferred_location: str = Field(..., min_length=2, max_length=100)
    offered_price_per_kg: float = Field(..., gt=0)
    required_quality: str = Field(default="Grade A")
    delivery_deadline: date


class BuyerRequestOut(BuyerRequestCreate, ORMModel):
    id: int
    request_code: str
    status: str
    is_demo_record: bool
    buyer_name: Optional[str] = None
    buyer_type: Optional[str] = None
    created_at: datetime


class MatchActionRequest(BaseModel):
    action: str = Field(..., pattern="^(accept|reject|send_for_confirmation)$")
    actor: Optional[str] = "Supply Chain Manager"


class BuyerMatchOut(ORMModel):
    id: int
    inventory_id: int
    buyer_request_id: int
    buyer_name: Optional[str] = None
    buyer_location: Optional[str] = None
    required_crop: Optional[str] = None
    requested_qty_kg: Optional[float] = None
    matched_qty_kg: float
    offered_price_per_kg: float
    estimated_distance_km: float
    estimated_transport_cost: float
    other_costs: float
    estimated_net_return: float
    match_score: float
    reason: str
    status: str
    created_at: datetime


# --- Storage ---
class StorageFacilityCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    location: str = Field(..., min_length=2, max_length=100)
    storage_type: str = Field(..., min_length=2, max_length=60)
    total_capacity_kg: float = Field(..., gt=0)
    occupied_capacity_kg: float = Field(default=0.0, ge=0)
    supported_crops: str = Field(..., min_length=2, max_length=255)
    temp_range_c: str = Field(default="10-15°C")
    humidity_range_pct: str = Field(default="80-90%")
    cost_per_ton_day: float = Field(default=180.0, gt=0)
    condition_status: str = Field(default="Optimal")


class StorageCapacityUpdate(BaseModel):
    occupied_capacity_kg: float = Field(..., ge=0)
    condition_status: Optional[str] = None


class StorageFacilityOut(StorageFacilityCreate, ORMModel):
    id: int
    facility_code: str
    available_capacity_kg: float
    utilization_pct: float
    created_at: datetime


class StorageAssignRequest(BaseModel):
    facility_id: int
    inventory_id: int
    allocated_qty_kg: float = Field(..., gt=0)


# --- Vehicles & Logistics ---
class VehicleCreate(BaseModel):
    vehicle_number: str = Field(..., min_length=4, max_length=40)
    vehicle_type: str = Field(..., min_length=2, max_length=60)
    capacity_kg: float = Field(..., gt=0)
    current_location: str = Field(..., min_length=2, max_length=100)
    cost_per_km: float = Field(..., gt=0)
    is_refrigerated: bool = False
    availability_status: str = Field(default="available")
    driver_name: str = Field(..., min_length=2, max_length=100)
    driver_phone: str = Field(..., min_length=8, max_length=24)


class VehicleOut(VehicleCreate, ORMModel):
    id: int
    vehicle_code: str
    created_at: datetime


class LogisticsPlanRequest(BaseModel):
    inventory_id: int
    buyer_request_id: Optional[int] = None
    destination: str = Field(..., min_length=2, max_length=100)
    vehicle_id: Optional[int] = None
    assign: bool = True


class DeliveryAssignmentOut(ORMModel):
    id: int
    assignment_code: str
    inventory_id: int
    buyer_request_id: Optional[int]
    vehicle_id: Optional[int]
    vehicle_number: Optional[str] = None
    vehicle_type: Optional[str] = None
    vehicle_capacity_kg: Optional[float] = None
    origin: str
    destination: str
    route_sequence: str
    assigned_qty_kg: float
    estimated_distance_km: float
    estimated_cost: float
    priority: str
    status: str
    explanation: Optional[str]
    created_at: datetime


# --- AI Decisions & Disruptions ---
class DecisionApprovalRequest(BaseModel):
    status: str = Field(..., pattern="^(approved|rejected)$")
    approved_by: str = Field(default="Supply Chain Administrator")


class AIRecommendationOut(ORMModel):
    id: int
    recommendation_code: str
    inventory_id: Optional[int]
    module_source: str
    situation_summary: str
    detected_issue: str
    supporting_data: Dict[str, Any] = {}
    recommended_action: str
    expected_benefit: str
    priority: str
    confidence_note: str
    reasoning: str
    approval_status: str
    approved_by: Optional[str]
    is_demo_record: bool
    created_at: datetime


class DisruptionSimulationRequest(BaseModel):
    disruption_type: str = Field(..., pattern="^(buyer_cancellation|vehicle_unavailable)$")
    target_id: Optional[int] = None
    inventory_id: Optional[int] = None
    reason: Optional[str] = None


class ActivityLogOut(ORMModel):
    id: int
    actor: str
    module: str
    action: str
    details: str
    severity: str
    created_at: datetime
