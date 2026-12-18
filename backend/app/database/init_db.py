"""Idempotent database initialization and realistic Indian agricultural sample data seeding."""

from datetime import date, timedelta
import logging
from sqlalchemy import inspect, text
from sqlalchemy.orm import Session
from app.config import get_settings
from app.database.connection import Base, SessionLocal, engine
from app.intelligence.decision_engine import generate_orchestrated_decision
from app.intelligence.quality_engine import evaluate_spoilage_risk
from app.models.entities import (
    ActivityLog,
    Buyer,
    BuyerRequest,
    Crop,
    DeliveryAssignment,
    Farmer,
    HarvestRecord,
    LogisticsRoute,
    ProduceInventory,
    QualityAssessment,
    StorageAllocation,
    StorageFacility,
    TransportVehicle,
    User,
)
from app.utils.auth_utils import hash_password
from app.utils.geo_network import SAMPLE_EDGES
import json

logger = logging.getLogger(__name__)
settings = get_settings()


def _ensure_user_ownership_columns() -> None:
    """Safely add farmer_id / buyer_id columns if upgrading an existing database."""
    insp = inspect(engine)
    if "users" not in insp.get_table_names():
        return
    cols = {c["name"] for c in insp.get_columns("users")}
    with engine.begin() as conn:
        if "farmer_id" not in cols:
            conn.execute(text("ALTER TABLE users ADD COLUMN farmer_id INTEGER REFERENCES farmers(id) ON DELETE SET NULL"))
        if "buyer_id" not in cols:
            conn.execute(text("ALTER TABLE users ADD COLUMN buyer_id INTEGER REFERENCES buyers(id) ON DELETE SET NULL"))


def init_database() -> None:
    """Create all tables and seed sample data safely if not already seeded."""
    Base.metadata.create_all(bind=engine)
    _ensure_user_ownership_columns()
    db = SessionLocal()
    try:
        seed_all(db)
        _link_demo_user_accounts(db)
    finally:
        db.close()


def _link_demo_user_accounts(db: Session) -> None:
    """Ensure demo farmer and buyer user accounts are linked to their domain entities."""
    ravi_user = db.query(User).filter(User.username == "ravi.farmer").first()
    if ravi_user and ravi_user.farmer_id is None:
        ravi_farmer = db.query(Farmer).filter(Farmer.farmer_code == "FRM-1001").first()
        if ravi_farmer:
            ravi_user.farmer_id = ravi_farmer.id

    buyer_user = db.query(User).filter(User.username == "buyer.demo").first()
    if buyer_user and buyer_user.buyer_id is None:
        buyer_org = db.query(Buyer).filter(Buyer.buyer_code == "BUY-1003").first()
        if buyer_org:
            buyer_user.buyer_id = buyer_org.id

    db.commit()


def seed_all(db: Session) -> None:
    # 1. Users (Idempotent bootstrap: never overwrite existing accounts or use default prod passwords)
    if db.query(User).count() == 0:
        users = []
        admin_pwd = (settings.initial_admin_password or "").strip()
        if not admin_pwd and not settings.is_production:
            admin_pwd = "admin123"

        if admin_pwd:
            users.append(
                User(
                    username=settings.initial_admin_username or "admin",
                    full_name="Dr. Arjun Veerappan",
                    email="admin@agriflow.app",
                    password_hash=hash_password(admin_pwd),
                    role="admin",
                )
            )
        else:
            logger.warning(
                "No admin user seeded: set INITIAL_ADMIN_PASSWORD in production environment to bootstrap the initial admin account."
            )

        seed_demos = settings.seed_demo_accounts or (not settings.is_production)
        if seed_demos:
            farmer_pwd = (settings.initial_farmer_password or ("" if settings.is_production else "farmer123")).strip()
            buyer_pwd = (settings.initial_buyer_password or ("" if settings.is_production else "buyer123")).strip()
            if farmer_pwd:
                users.append(
                    User(
                        username="ravi.farmer",
                        full_name="Ravi Sundaram",
                        email="ravi@agriflow.app",
                        password_hash=hash_password(farmer_pwd),
                        role="farmer",
                    )
                )
            if buyer_pwd:
                users.append(
                    User(
                        username="buyer.demo",
                        full_name="Priya Menon",
                        email="priya@agriflow.app",
                        password_hash=hash_password(buyer_pwd),
                        role="buyer",
                    )
                )

        if users:
            db.add_all(users)
            db.commit()

    # Skip main domain seeding if farmers already exist (never erase existing data)
    if db.query(Farmer).count() > 0:
        return
    if settings.is_production and not settings.seed_sample_data:
        logger.info("Production empty DB initialized without synthetic sample records (SEED_SAMPLE_DATA=false).")
        return

    today = date.today()

    # 2. Farmers (Tamil Nadu & Karnataka agricultural belts)
    farmers_data = [
        ("FRM-1001", "Ravi Sundaram", "+91 98421 55102", "Alanganallur", "Madurai", "Tamil Nadu", 6.5, "Tomatoes, Okra, Brinjal"),
        ("FRM-1002", "Meenakshi Devi", "+91 97890 44218", "Oddanchatram", "Dindigul", "Tamil Nadu", 8.0, "Tomatoes, Onions, Chillies"),
        ("FRM-1003", "Karthik Velusamy", "+91 94432 61209", "Periyakulam", "Theni", "Tamil Nadu", 11.2, "Bananas, Mangoes, Grapes"),
        ("FRM-1004", "Muthuvel Pandian", "+91 98654 33019", "Lalgudi", "Trichy", "Tamil Nadu", 9.5, "Bananas, Rice, Tomatoes"),
        ("FRM-1005", "Lakshmi Narayanan", "+91 94425 78412", "Kinathukadavu", "Pollachi", "Tamil Nadu", 7.4, "Okra, Bananas, Coconut"),
        ("FRM-1006", "Subramanian K", "+91 98427 90811", "Gobichettipalayam", "Erode", "Tamil Nadu", 12.0, "Turmeric, Onions, Bananas"),
        ("FRM-1007", "Anitha Rajagopal", "+91 99441 12398", "Attur", "Salem", "Tamil Nadu", 5.8, "Mangoes, Tomatoes, Potatoes"),
    ]
    farmers = []
    for code, name, phone, village, district, state, area, crops_str in farmers_data:
        f = Farmer(
            farmer_code=code,
            name=name,
            phone=phone,
            village=village,
            district=district,
            state=state,
            farm_area_acres=area,
            main_crops=crops_str,
        )
        db.add(f)
        farmers.append(f)
    db.flush()

    # 3. Crops & Upcoming Harvests
    crops_data = [
        (farmers[0].id, "Tomatoes", "Vegetable", "PKM-1", "Madurai", 2.5, today + timedelta(days=3), 1200.0, 1000.0, "ready"),
        (farmers[1].id, "Onions", "Vegetable", "Bellary Red", "Dindigul", 4.0, today + timedelta(days=5), 2400.0, 1600.0, "ready"),
        (farmers[2].id, "Bananas", "Fruit", "Nendran", "Theni", 5.5, today + timedelta(days=7), 3200.0, 1800.0, "growing"),
        (farmers[3].id, "Tomatoes", "Vegetable", "Sankranthi", "Trichy", 3.0, today + timedelta(days=6), 1450.0, 750.0, "growing"),
        (farmers[4].id, "Okra", "Vegetable", "Arka Anamika", "Pollachi", 2.2, today + timedelta(days=2), 900.0, 620.0, "ready"),
        (farmers[5].id, "Turmeric", "Spice", "Erode Local", "Erode", 6.0, today + timedelta(days=14), 4100.0, 2200.0, "growing"),
        (farmers[6].id, "Mangoes", "Fruit", "Alphonso", "Salem", 4.5, today + timedelta(days=9), 2100.0, 950.0, "growing"),
        (farmers[6].id, "Potatoes", "Vegetable", "Kufri Jyoti", "Salem", 2.0, today + timedelta(days=11), 1500.0, 1100.0, "growing"),
    ]
    crop_objs = []
    for fid, cname, ctype, var, loc, area, hdate, est_q, avail_q, status in crops_data:
        c = Crop(
            farmer_id=fid,
            crop_name=cname,
            crop_type=ctype,
            variety=var,
            location=loc,
            planted_area_acres=area,
            expected_harvest_date=hdate,
            estimated_harvest_qty_kg=est_q,
            current_available_qty_kg=avail_q,
            status=status,
        )
        db.add(c)
        crop_objs.append(c)
    db.flush()

    # 4. Historical Harvest Records (for charts & Scikit-learn baseline regression)
    hist_specs = [
        (farmers[0].id, crop_objs[0].id, "Tomatoes", today - timedelta(days=150), 920.0, "Grade A", "Madurai", "Kharif"),
        (farmers[0].id, crop_objs[0].id, "Tomatoes", today - timedelta(days=95), 1080.0, "Grade A", "Madurai", "Kharif"),
        (farmers[3].id, crop_objs[3].id, "Tomatoes", today - timedelta(days=60), 1310.0, "Grade A", "Trichy", "Rabi"),
        (farmers[1].id, crop_objs[1].id, "Onions", today - timedelta(days=120), 2100.0, "Grade A", "Dindigul", "Kharif"),
        (farmers[1].id, crop_objs[1].id, "Onions", today - timedelta(days=45), 2350.0, "Grade A", "Dindigul", "Rabi"),
        (farmers[2].id, crop_objs[2].id, "Bananas", today - timedelta(days=80), 2900.0, "Grade A+", "Theni", "Kharif"),
        (farmers[2].id, crop_objs[2].id, "Bananas", today - timedelta(days=30), 3050.0, "Grade A", "Theni", "Rabi"),
        (farmers[5].id, crop_objs[5].id, "Turmeric", today - timedelta(days=110), 3800.0, "Grade A", "Erode", "Kharif"),
        (farmers[6].id, crop_objs[6].id, "Mangoes", today - timedelta(days=20), 1850.0, "Grade A", "Salem", "Rabi"),
        (farmers[4].id, crop_objs[4].id, "Okra", today - timedelta(days=15), 780.0, "Grade A", "Pollachi", "Rabi"),
    ]
    for fid, cid, cname, hdate, qty, grade, loc, season in hist_specs:
        db.add(
            HarvestRecord(
                farmer_id=fid,
                crop_id=cid,
                crop_name=cname,
                harvest_date=hdate,
                quantity_kg=qty,
                quality_grade=grade,
                location=loc,
                season=season,
                notes="Verified collection center weighbridge log",
            )
        )

    # 5. Storage Facilities
    facilities_spec = [
        ("STR-201", "Madurai AgriCold Hub", "Madurai", "Cold Storage", 18000.0, 9200.0, "Tomatoes, Okra, Brinjal, Mangoes, Perishables", "10-14°C", "82-90%", 210.0, "Optimal"),
        ("STR-202", "Oddanchatram Controlled Chamber", "Dindigul", "Controlled Atmosphere", 25000.0, 14500.0, "Tomatoes, Onions, Chillies, All Vegetables", "12-16°C", "75-85%", 195.0, "Optimal"),
        ("STR-203", "Cauvery Ventilated Silo & Packhouse", "Trichy", "Ventilated Warehouse", 30000.0, 16000.0, "Onions, Potatoes, Turmeric, Bananas", "18-24°C", "65-75%", 125.0, "Optimal"),
        ("STR-204", "Kongu Cold Chain Terminal", "Coimbatore", "Cold Storage", 22000.0, 11800.0, "Tomatoes, Mangoes, Bananas, Perishables", "8-13°C", "85-92%", 230.0, "Optimal"),
        ("STR-205", "Salem Dry Spice & Tuber Depot", "Salem", "Dry Silo", 28000.0, 12000.0, "Turmeric, Potatoes, Onions", "20-26°C", "55-68%", 110.0, "Optimal"),
    ]
    facility_objs = []
    for code, name, loc, stype, tot, occ, supp, trange, hrange, cost, cond in facilities_spec:
        fac = StorageFacility(
            facility_code=code,
            name=name,
            location=loc,
            storage_type=stype,
            total_capacity_kg=tot,
            occupied_capacity_kg=occ,
            supported_crops=supp,
            temp_range_c=trange,
            humidity_range_pct=hrange,
            cost_per_ton_day=cost,
            condition_status=cond,
        )
        db.add(fac)
        facility_objs.append(fac)
    db.flush()

    # 6. Transport Vehicles
    vehicles_spec = [
        ("VEH-101", "TN-58-AF-4412", "Refrigerated Reefer", 2500.0, "Madurai", 26.0, True, "available", "Murugan S", "+91 98420 11001"),
        ("VEH-102", "TN-57-BK-7821", "Insulated Van", 1800.0, "Dindigul", 21.0, True, "available", "Karthikeyan R", "+91 98420 11002"),
        ("VEH-103", "TN-58-CM-3309", "Mini Truck", 1500.0, "Madurai", 16.5, False, "available", "Pandian M", "+91 98420 11003"),
        ("VEH-104", "TN-45-DQ-9014", "Refrigerated Reefer", 4000.0, "Trichy", 29.0, True, "available", "Selvam P", "+91 98420 11004"),
        ("VEH-105", "TN-37-ET-5540", "Insulated Van", 2200.0, "Coimbatore", 22.0, True, "available", "Ramesh V", "+91 98420 11005"),
        ("VEH-106", "TN-30-FP-6190", "Open Pickup", 3000.0, "Salem", 15.0, False, "assigned", "Dinesh K", "+91 98420 11006"),
    ]
    vehicle_objs = []
    for code, num, vtype, cap, loc, cost, reef, avail, dname, dphone in vehicles_spec:
        veh = TransportVehicle(
            vehicle_code=code,
            vehicle_number=num,
            vehicle_type=vtype,
            capacity_kg=cap,
            current_location=loc,
            cost_per_km=cost,
            is_refrigerated=reef,
            availability_status=avail,
            driver_name=dname,
            driver_phone=dphone,
        )
        db.add(veh)
        vehicle_objs.append(veh)
    db.flush()

    # 7. Logistics Routes (from geo_network)
    for u, v, dist, hrs in SAMPLE_EDGES:
        db.add(
            LogisticsRoute(
                origin=u,
                destination=v,
                distance_km=dist,
                estimated_hours=hrs,
                route_path=f"{u} -> {v}",
                road_condition="Good",
                is_simulated=True,
            )
        )

    # 8. Buyers & Buyer Requests
    buyers_spec = [
        ("BUY-1001", "Madurai FreshMart Retail", "Supermarket Chain", "Kavitha Rajan", "+91 94430 11220", "Madurai", 0.96),
        ("BUY-1002", "Trichy Agro Wholesale Mandi", "Wholesale Mandi", "Senthil Nathan", "+91 94431 22334", "Trichy", 0.92),
        ("BUY-1003", "Coimbatore Farm2Plate Superstore", "Supermarket Chain", "Priya Menon", "+91 98940 77889", "Coimbatore", 0.95),
        ("BUY-1004", "Chennai Metro Produce Hub", "Export Aggregator", "Arvind Krishnan", "+91 98400 99112", "Chennai", 0.89),
        ("BUY-1005", "Salem Spice & Veg Aggregator", "Food Processor", "Nandini Balasubramanian", "+91 97870 55443", "Salem", 0.93),
    ]
    buyer_objs = []
    for code, name, btype, contact, phone, loc, rel in buyers_spec:
        b = Buyer(
            buyer_code=code,
            name=name,
            buyer_type=btype,
            contact_person=contact,
            phone=phone,
            location=loc,
            reliability_score=rel,
        )
        db.add(b)
        buyer_objs.append(b)
    db.flush()

    reqs_spec = [
        ("REQ-DEMO-TOM-1", buyer_objs[2].id, "Tomatoes", 1000.0, "Coimbatore", 34.5, "Grade A", today + timedelta(days=2), "open", True),
        ("REQ-DEMO-TOM-2", buyer_objs[0].id, "Tomatoes", 1000.0, "Madurai", 30.0, "Grade A", today + timedelta(days=1), "open", True),
        ("REQ-DEMO-TOM-3", buyer_objs[1].id, "Tomatoes", 1000.0, "Trichy", 32.0, "Grade A", today + timedelta(days=2), "open", True),
        ("REQ-DEMO-TOM-4", buyer_objs[3].id, "Tomatoes", 1000.0, "Chennai", 36.0, "Grade A", today + timedelta(days=3), "open", True),
        ("REQ-2001", buyer_objs[3].id, "Onions", 1500.0, "Chennai", 28.0, "Grade A", today + timedelta(days=5), "open", False),
        ("REQ-2002", buyer_objs[2].id, "Bananas", 1800.0, "Coimbatore", 42.0, "Grade A", today + timedelta(days=3), "open", False),
        ("REQ-2003", buyer_objs[4].id, "Turmeric", 2000.0, "Salem", 118.0, "Grade A", today + timedelta(days=8), "open", False),
        ("REQ-2004", buyer_objs[0].id, "Okra", 600.0, "Madurai", 38.0, "Grade A", today + timedelta(days=1), "open", False),
        ("REQ-2005", buyer_objs[3].id, "Mangoes", 1200.0, "Chennai", 88.0, "Grade A", today + timedelta(days=4), "open", False),
    ]
    req_objs = []
    for rcode, bid, crop, qty, loc, price, qual, ddate, status, is_demo in reqs_spec:
        r = BuyerRequest(
            request_code=rcode,
            buyer_id=bid,
            required_crop=crop,
            required_qty_kg=qty,
            preferred_location=loc,
            offered_price_per_kg=price,
            required_quality=qual,
            delivery_deadline=ddate,
            status=status,
            is_demo_record=is_demo,
        )
        db.add(r)
        req_objs.append(r)
    db.flush()

    # 9. Produce Inventory Lots (including Ravi's 1,000 kg Tomato Demo Lot)
    inv_spec = [
        ("LOT-DEMO-TOMATO-1000", farmers[0].id, "Tomatoes", "Vegetable", 1000.0, today, "Madurai", "Grade A", 29.0, 28.0, 75.0, 3.0, "Ambient Shed", "available", True),
        ("LOT-2026-ONN-02", farmers[1].id, "Onions", "Vegetable", 1600.0, today - timedelta(days=2), "Dindigul", "Grade A", 25.0, 23.0, 64.0, 0.0, "Ventilated Crate", "available", False),
        ("LOT-2026-BAN-03", farmers[2].id, "Bananas", "Fruit", 1800.0, today - timedelta(days=1), "Theni", "Grade A+", 39.0, 15.0, 84.0, 1.0, "Cold Storage", "in_storage", False),
        ("LOT-2026-OKR-04", farmers[4].id, "Okra", "Vegetable", 620.0, today - timedelta(days=1), "Pollachi", "Grade A", 35.0, 29.0, 78.0, 4.5, "Ambient Shed", "available", False),
        ("LOT-2026-TUR-05", farmers[5].id, "Turmeric", "Spice", 2200.0, today - timedelta(days=5), "Erode", "Grade A", 112.0, 24.0, 60.0, 0.0, "Dry Silo", "in_storage", False),
        ("LOT-2026-MNG-06", farmers[6].id, "Mangoes", "Fruit", 950.0, today - timedelta(days=1), "Salem", "Grade A", 82.0, 26.0, 72.0, 2.0, "Ventilated Crate", "available", False),
    ]
    inv_objs = []
    for lcode, fid, cname, ctype, qty, hdate, loc, qual, price, temp, hum, delay, scond, status, is_demo in inv_spec:
        inv = ProduceInventory(
            lot_code=lcode,
            farmer_id=fid,
            crop_name=cname,
            crop_type=ctype,
            available_qty_kg=qty,
            harvest_date=hdate,
            location=loc,
            quality_grade=qual,
            expected_price_per_kg=price,
            storage_temp_c=temp,
            humidity_pct=hum,
            transport_delay_hours=delay,
            storage_condition=scond,
            status=status,
            is_demo_record=is_demo,
        )
        db.add(inv)
        inv_objs.append(inv)
    db.flush()

    # 10. Quality Assessments for initial lots
    for inv in inv_objs:
        risk = evaluate_spoilage_risk(
            crop_name=inv.crop_name,
            harvest_date=inv.harvest_date,
            quantity_kg=inv.available_qty_kg,
            storage_temp_c=inv.storage_temp_c,
            humidity_pct=inv.humidity_pct,
            transport_delay_hours=inv.transport_delay_hours,
            quality_condition="Good",
            storage_condition=inv.storage_condition,
        )
        db.add(
            QualityAssessment(
                inventory_id=inv.id,
                crop_name=inv.crop_name,
                harvest_date=inv.harvest_date,
                quantity_kg=inv.available_qty_kg,
                storage_temp_c=inv.storage_temp_c,
                humidity_pct=inv.humidity_pct,
                transport_delay_hours=inv.transport_delay_hours,
                quality_condition="Good",
                storage_condition=inv.storage_condition,
                risk_score=risk["risk_score"],
                risk_category=risk["risk_category"],
                handling_priority=risk["handling_priority"],
                factors_json=json.dumps(risk["factors"]),
                suggested_action=risk["suggested_action"],
                model_layer_note=risk["model_layer_note"],
            )
        )

    # 11. Sample Storage Allocations & Completed/In-Transit Deliveries
    db.add(
        StorageAllocation(
            facility_id=facility_objs[2].id,
            inventory_id=inv_objs[2].id,
            allocated_qty_kg=1800.0,
            storage_condition_note="15°C ventilated rack; optimal for Nendran bananas",
            is_suitable=True,
            status="active",
        )
    )
    db.add(
        StorageAllocation(
            facility_id=facility_objs[4].id,
            inventory_id=inv_objs[4].id,
            allocated_qty_kg=2200.0,
            storage_condition_note="Dry cured turmeric storage at 60% RH",
            is_suitable=True,
            status="active",
        )
    )

    db.add(
        DeliveryAssignment(
            assignment_code="DLV-HIST-001",
            inventory_id=inv_objs[1].id,
            buyer_request_id=req_objs[4].id,
            vehicle_id=vehicle_objs[5].id,
            origin="Dindigul",
            destination="Chennai",
            route_sequence="Dindigul -> Trichy -> Chennai",
            assigned_qty_kg=1500.0,
            estimated_distance_km=434.0,
            estimated_cost=6510.0,
            priority="Normal",
            status="completed",
            explanation="Completed Onion dispatch from Dindigul to Chennai Metro Produce Hub.",
        )
    )
    db.add(
        DeliveryAssignment(
            assignment_code="DLV-HIST-002",
            inventory_id=inv_objs[2].id,
            buyer_request_id=req_objs[5].id,
            vehicle_id=vehicle_objs[4].id,
            origin="Theni",
            destination="Coimbatore",
            route_sequence="Theni -> Pollachi -> Coimbatore",
            assigned_qty_kg=1800.0,
            estimated_distance_km=177.0,
            estimated_cost=3894.0,
            priority="High",
            status="completed",
            explanation="Completed refrigerated Banana dispatch from Theni to Coimbatore.",
        )
    )

    db.add(
        ActivityLog(
            actor="System Seed",
            module="Platform",
            action="Initial Seed Completed",
            details="Loaded 7 Tamil Nadu farmers, 6 produce lots, 5 buyers, 5 storage hubs, and 6 vehicles.",
            severity="success",
        )
    )
    db.commit()

    # 12. Generate initial AI recommendations for top perishable lots
    generate_orchestrated_decision(db, inv_objs[0], module_source="Demo Scenario (1,000 kg Tomatoes)", is_demo=True)
    generate_orchestrated_decision(db, inv_objs[3], module_source="Quality & Market Watch", is_demo=False)
