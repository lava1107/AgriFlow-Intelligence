"""Normalized SQLAlchemy ORM schema for AgriFlow Intelligence."""

from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship
from app.database.connection import Base


def utc_now():
    return datetime.now(timezone.utc)


class TimestampMixin:
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )


class User(Base, TimestampMixin):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(64), unique=True, nullable=False, index=True)
    full_name = Column(String(120), nullable=False)
    email = Column(String(150), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(40), nullable=False, default="admin")  # admin, farmer, buyer
    farmer_id = Column(Integer, ForeignKey("farmers.id", ondelete="SET NULL"), nullable=True, index=True)
    buyer_id = Column(Integer, ForeignKey("buyers.id", ondelete="SET NULL"), nullable=True, index=True)
    is_active = Column(Boolean, default=True, nullable=False)

    farmer = relationship("Farmer")
    buyer = relationship("Buyer")


class Farmer(Base, TimestampMixin):
    __tablename__ = "farmers"

    id = Column(Integer, primary_key=True, index=True)
    farmer_code = Column(String(32), unique=True, nullable=False, index=True)
    name = Column(String(120), nullable=False, index=True)
    phone = Column(String(24), nullable=False)
    village = Column(String(100), nullable=False)
    district = Column(String(100), nullable=False, index=True)
    state = Column(String(100), nullable=False, index=True)
    farm_area_acres = Column(Float, nullable=False, default=1.0)
    main_crops = Column(String(255), nullable=False)  # Comma-separated summary

    crops = relationship("Crop", back_populates="farmer", cascade="all, delete-orphan")
    harvest_records = relationship("HarvestRecord", back_populates="farmer", cascade="all, delete-orphan")
    inventory_items = relationship("ProduceInventory", back_populates="farmer", cascade="all, delete-orphan")

    __table_args__ = (
        CheckConstraint("farm_area_acres > 0", name="ck_farmer_area_positive"),
    )


class Crop(Base, TimestampMixin):
    __tablename__ = "crops"

    id = Column(Integer, primary_key=True, index=True)
    farmer_id = Column(Integer, ForeignKey("farmers.id", ondelete="CASCADE"), nullable=False, index=True)
    crop_name = Column(String(80), nullable=False, index=True)
    crop_type = Column(String(60), nullable=False)  # Vegetable, Fruit, Grain, Spice, Pulse
    variety = Column(String(80), nullable=True)
    location = Column(String(100), nullable=False, index=True)
    planted_area_acres = Column(Float, nullable=False, default=1.0)
    expected_harvest_date = Column(Date, nullable=False, index=True)
    estimated_harvest_qty_kg = Column(Float, nullable=False)
    current_available_qty_kg = Column(Float, nullable=False, default=0.0)
    status = Column(String(40), nullable=False, default="growing")  # growing, ready, harvested

    farmer = relationship("Farmer", back_populates="crops")
    harvest_records = relationship("HarvestRecord", back_populates="crop", cascade="all, delete-orphan")

    __table_args__ = (
        CheckConstraint("estimated_harvest_qty_kg >= 0", name="ck_crop_est_qty_nonneg"),
        CheckConstraint("current_available_qty_kg >= 0", name="ck_crop_avail_qty_nonneg"),
    )


class HarvestRecord(Base, TimestampMixin):
    __tablename__ = "harvest_records"

    id = Column(Integer, primary_key=True, index=True)
    farmer_id = Column(Integer, ForeignKey("farmers.id", ondelete="CASCADE"), nullable=False, index=True)
    crop_id = Column(Integer, ForeignKey("crops.id", ondelete="SET NULL"), nullable=True, index=True)
    crop_name = Column(String(80), nullable=False, index=True)
    harvest_date = Column(Date, nullable=False, index=True)
    quantity_kg = Column(Float, nullable=False)
    quality_grade = Column(String(20), nullable=False, default="Grade A")
    location = Column(String(100), nullable=False)
    season = Column(String(40), nullable=True)
    notes = Column(Text, nullable=True)

    farmer = relationship("Farmer", back_populates="harvest_records")
    crop = relationship("Crop", back_populates="harvest_records")


class ProduceInventory(Base, TimestampMixin):
    __tablename__ = "produce_inventory"

    id = Column(Integer, primary_key=True, index=True)
    lot_code = Column(String(40), unique=True, nullable=False, index=True)
    farmer_id = Column(Integer, ForeignKey("farmers.id", ondelete="CASCADE"), nullable=False, index=True)
    crop_name = Column(String(80), nullable=False, index=True)
    crop_type = Column(String(60), nullable=False, default="Vegetable")
    available_qty_kg = Column(Float, nullable=False)
    harvest_date = Column(Date, nullable=False)
    location = Column(String(100), nullable=False, index=True)
    quality_grade = Column(String(20), nullable=False, default="Grade A")
    expected_price_per_kg = Column(Float, nullable=False)
    storage_temp_c = Column(Float, nullable=False, default=25.0)
    humidity_pct = Column(Float, nullable=False, default=65.0)
    transport_delay_hours = Column(Float, nullable=False, default=0.0)
    storage_condition = Column(String(60), nullable=False, default="Ambient Shed")
    status = Column(String(40), nullable=False, default="available", index=True)  # available, matched, in_storage, dispatched, sold
    is_demo_record = Column(Boolean, default=False, nullable=False)

    farmer = relationship("Farmer", back_populates="inventory_items")
    quality_assessments = relationship("QualityAssessment", back_populates="inventory", cascade="all, delete-orphan")
    buyer_matches = relationship("BuyerMatch", back_populates="inventory", cascade="all, delete-orphan")
    storage_allocations = relationship("StorageAllocation", back_populates="inventory", cascade="all, delete-orphan")
    delivery_assignments = relationship("DeliveryAssignment", back_populates="inventory", cascade="all, delete-orphan")
    recommendations = relationship("AIRecommendation", back_populates="inventory", cascade="all, delete-orphan")

    __table_args__ = (
        CheckConstraint("available_qty_kg >= 0", name="ck_inv_qty_nonneg"),
        CheckConstraint("expected_price_per_kg >= 0", name="ck_inv_price_nonneg"),
    )


class QualityAssessment(Base, TimestampMixin):
    __tablename__ = "quality_assessments"

    id = Column(Integer, primary_key=True, index=True)
    inventory_id = Column(Integer, ForeignKey("produce_inventory.id", ondelete="SET NULL"), nullable=True, index=True)
    crop_name = Column(String(80), nullable=False, index=True)
    harvest_date = Column(Date, nullable=False)
    quantity_kg = Column(Float, nullable=False)
    storage_temp_c = Column(Float, nullable=False)
    humidity_pct = Column(Float, nullable=False)
    transport_delay_hours = Column(Float, nullable=False, default=0.0)
    quality_condition = Column(String(40), nullable=False)  # Good, Moderate, Bruised
    storage_condition = Column(String(60), nullable=False)  # Cold Storage, Ventilated Crate, Ambient Shed, Open Sun
    risk_score = Column(Float, nullable=False)  # 0 to 100
    risk_category = Column(String(20), nullable=False, index=True)  # Low, Medium, High
    handling_priority = Column(String(30), nullable=False)  # Immediate, High, Standard
    factors_json = Column(Text, nullable=False)  # JSON list of contributing factors
    suggested_action = Column(Text, nullable=False)
    model_layer_note = Column(String(255), nullable=True)

    inventory = relationship("ProduceInventory", back_populates="quality_assessments")


class Buyer(Base, TimestampMixin):
    __tablename__ = "buyers"

    id = Column(Integer, primary_key=True, index=True)
    buyer_code = Column(String(32), unique=True, nullable=False, index=True)
    name = Column(String(120), nullable=False, index=True)
    buyer_type = Column(String(60), nullable=False)  # Supermarket Chain, Wholesale Mandi, Food Processor, Export Aggregator
    contact_person = Column(String(100), nullable=False)
    phone = Column(String(24), nullable=False)
    location = Column(String(100), nullable=False, index=True)
    reliability_score = Column(Float, nullable=False, default=0.92)

    requests = relationship("BuyerRequest", back_populates="buyer", cascade="all, delete-orphan")


class BuyerRequest(Base, TimestampMixin):
    __tablename__ = "buyer_requests"

    id = Column(Integer, primary_key=True, index=True)
    request_code = Column(String(40), unique=True, nullable=False, index=True)
    buyer_id = Column(Integer, ForeignKey("buyers.id", ondelete="CASCADE"), nullable=False, index=True)
    required_crop = Column(String(80), nullable=False, index=True)
    required_qty_kg = Column(Float, nullable=False)
    preferred_location = Column(String(100), nullable=False, index=True)
    offered_price_per_kg = Column(Float, nullable=False)
    required_quality = Column(String(20), nullable=False, default="Grade A")
    delivery_deadline = Column(Date, nullable=False, index=True)
    status = Column(String(30), nullable=False, default="open", index=True)  # open, matched, fulfilled, cancelled
    is_demo_record = Column(Boolean, default=False, nullable=False)

    buyer = relationship("Buyer", back_populates="requests")
    matches = relationship("BuyerMatch", back_populates="buyer_request", cascade="all, delete-orphan")

    __table_args__ = (
        CheckConstraint("required_qty_kg > 0", name="ck_req_qty_positive"),
        CheckConstraint("offered_price_per_kg > 0", name="ck_req_price_positive"),
    )


class BuyerMatch(Base, TimestampMixin):
    __tablename__ = "buyer_matches"

    id = Column(Integer, primary_key=True, index=True)
    inventory_id = Column(Integer, ForeignKey("produce_inventory.id", ondelete="CASCADE"), nullable=False, index=True)
    buyer_request_id = Column(Integer, ForeignKey("buyer_requests.id", ondelete="CASCADE"), nullable=False, index=True)
    matched_qty_kg = Column(Float, nullable=False)
    offered_price_per_kg = Column(Float, nullable=False)
    estimated_distance_km = Column(Float, nullable=False)
    estimated_transport_cost = Column(Float, nullable=False)
    other_costs = Column(Float, nullable=False, default=0.0)
    estimated_net_return = Column(Float, nullable=False)
    match_score = Column(Float, nullable=False)
    reason = Column(Text, nullable=False)
    status = Column(String(30), nullable=False, default="recommended", index=True)  # recommended, pending_confirmation, accepted, rejected, cancelled

    inventory = relationship("ProduceInventory", back_populates="buyer_matches")
    buyer_request = relationship("BuyerRequest", back_populates="matches")

    __table_args__ = (
        UniqueConstraint("inventory_id", "buyer_request_id", name="uq_inv_buyer_req"),
    )


class StorageFacility(Base, TimestampMixin):
    __tablename__ = "storage_facilities"

    id = Column(Integer, primary_key=True, index=True)
    facility_code = Column(String(32), unique=True, nullable=False, index=True)
    name = Column(String(120), nullable=False, index=True)
    location = Column(String(100), nullable=False, index=True)
    storage_type = Column(String(60), nullable=False)  # Cold Storage, Controlled Atmosphere, Ventilated Warehouse, Dry Silo
    total_capacity_kg = Column(Float, nullable=False)
    occupied_capacity_kg = Column(Float, nullable=False, default=0.0)
    supported_crops = Column(String(255), nullable=False)
    temp_range_c = Column(String(40), nullable=False)  # e.g. "10-15°C"
    humidity_range_pct = Column(String(40), nullable=False)  # e.g. "80-90%"
    cost_per_ton_day = Column(Float, nullable=False, default=180.0)
    condition_status = Column(String(40), nullable=False, default="Optimal")  # Optimal, Maintenance, Warning

    allocations = relationship("StorageAllocation", back_populates="facility", cascade="all, delete-orphan")

    __table_args__ = (
        CheckConstraint("total_capacity_kg > 0", name="ck_storage_total_pos"),
        CheckConstraint("occupied_capacity_kg >= 0", name="ck_storage_occ_nonneg"),
    )


class StorageAllocation(Base, TimestampMixin):
    __tablename__ = "storage_allocations"

    id = Column(Integer, primary_key=True, index=True)
    facility_id = Column(Integer, ForeignKey("storage_facilities.id", ondelete="CASCADE"), nullable=False, index=True)
    inventory_id = Column(Integer, ForeignKey("produce_inventory.id", ondelete="CASCADE"), nullable=False, index=True)
    allocated_qty_kg = Column(Float, nullable=False)
    storage_condition_note = Column(String(255), nullable=True)
    is_suitable = Column(Boolean, default=True, nullable=False)
    status = Column(String(30), nullable=False, default="active")  # active, released

    facility = relationship("StorageFacility", back_populates="allocations")
    inventory = relationship("ProduceInventory", back_populates="storage_allocations")


class TransportVehicle(Base, TimestampMixin):
    __tablename__ = "transport_vehicles"

    id = Column(Integer, primary_key=True, index=True)
    vehicle_code = Column(String(32), unique=True, nullable=False, index=True)
    vehicle_number = Column(String(40), unique=True, nullable=False)
    vehicle_type = Column(String(60), nullable=False)  # Refrigerated Reefer, Insulated Van, Open Pickup, Mini Truck
    capacity_kg = Column(Float, nullable=False)
    current_location = Column(String(100), nullable=False, index=True)
    cost_per_km = Column(Float, nullable=False)
    is_refrigerated = Column(Boolean, default=False, nullable=False)
    availability_status = Column(String(30), nullable=False, default="available", index=True)  # available, assigned, unavailable, maintenance
    driver_name = Column(String(100), nullable=False)
    driver_phone = Column(String(24), nullable=False)

    deliveries = relationship("DeliveryAssignment", back_populates="vehicle", cascade="all, delete-orphan")

    __table_args__ = (
        CheckConstraint("capacity_kg > 0", name="ck_vehicle_cap_pos"),
        CheckConstraint("cost_per_km > 0", name="ck_vehicle_cost_pos"),
    )


class LogisticsRoute(Base, TimestampMixin):
    __tablename__ = "logistics_routes"

    id = Column(Integer, primary_key=True, index=True)
    origin = Column(String(100), nullable=False, index=True)
    destination = Column(String(100), nullable=False, index=True)
    distance_km = Column(Float, nullable=False)
    estimated_hours = Column(Float, nullable=False)
    route_path = Column(String(255), nullable=False)
    road_condition = Column(String(40), nullable=False, default="Good")
    is_simulated = Column(Boolean, default=True, nullable=False)

    __table_args__ = (
        UniqueConstraint("origin", "destination", name="uq_route_origin_dest"),
    )


class DeliveryAssignment(Base, TimestampMixin):
    __tablename__ = "delivery_assignments"

    id = Column(Integer, primary_key=True, index=True)
    assignment_code = Column(String(40), unique=True, nullable=False, index=True)
    inventory_id = Column(Integer, ForeignKey("produce_inventory.id", ondelete="CASCADE"), nullable=False, index=True)
    buyer_request_id = Column(Integer, ForeignKey("buyer_requests.id", ondelete="SET NULL"), nullable=True, index=True)
    vehicle_id = Column(Integer, ForeignKey("transport_vehicles.id", ondelete="SET NULL"), nullable=True, index=True)
    origin = Column(String(100), nullable=False)
    destination = Column(String(100), nullable=False)
    route_sequence = Column(String(255), nullable=False)
    assigned_qty_kg = Column(Float, nullable=False)
    estimated_distance_km = Column(Float, nullable=False)
    estimated_cost = Column(Float, nullable=False)
    priority = Column(String(20), nullable=False, default="High")  # Immediate, High, Normal
    status = Column(String(30), nullable=False, default="planned", index=True)  # planned, in_transit, completed, disrupted, reassigned
    explanation = Column(Text, nullable=True)

    inventory = relationship("ProduceInventory", back_populates="delivery_assignments")
    vehicle = relationship("TransportVehicle", back_populates="deliveries")


class AIRecommendation(Base, TimestampMixin):
    __tablename__ = "ai_recommendations"

    id = Column(Integer, primary_key=True, index=True)
    recommendation_code = Column(String(40), unique=True, nullable=False, index=True)
    inventory_id = Column(Integer, ForeignKey("produce_inventory.id", ondelete="SET NULL"), nullable=True, index=True)
    module_source = Column(String(60), nullable=False, index=True)
    situation_summary = Column(Text, nullable=False)
    detected_issue = Column(Text, nullable=False)
    supporting_data_json = Column(Text, nullable=False)
    recommended_action = Column(Text, nullable=False)
    expected_benefit = Column(Text, nullable=False)
    priority = Column(String(20), nullable=False, default="High", index=True)
    confidence_note = Column(String(120), nullable=False)
    reasoning = Column(Text, nullable=False)
    approval_status = Column(String(30), nullable=False, default="pending", index=True)  # pending, approved, rejected, superseded
    approved_by = Column(String(100), nullable=True)
    is_demo_record = Column(Boolean, default=False, nullable=False)

    inventory = relationship("ProduceInventory", back_populates="recommendations")


class DisruptionEvent(Base, TimestampMixin):
    __tablename__ = "disruption_events"

    id = Column(Integer, primary_key=True, index=True)
    event_code = Column(String(40), unique=True, nullable=False, index=True)
    event_type = Column(String(60), nullable=False, index=True)  # buyer_cancellation, vehicle_unavailable, storage_overload
    entity_type = Column(String(40), nullable=False)
    entity_id = Column(Integer, nullable=False)
    description = Column(Text, nullable=False)
    impact_summary = Column(Text, nullable=False)
    resolution_summary = Column(Text, nullable=False)
    status = Column(String(30), nullable=False, default="resolved")


class ActivityLog(Base, TimestampMixin):
    __tablename__ = "activity_logs"

    id = Column(Integer, primary_key=True, index=True)
    actor = Column(String(100), nullable=False, default="System")
    module = Column(String(60), nullable=False, index=True)
    action = Column(String(80), nullable=False)
    details = Column(Text, nullable=False)
    severity = Column(String(20), nullable=False, default="info")  # info, success, warning, critical

    __table_args__ = (
        Index("ix_activity_created_at", "created_at"),
    )
