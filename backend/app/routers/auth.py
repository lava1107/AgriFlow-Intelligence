"""Authentication and user account management endpoints."""

from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database.connection import get_db
from app.models.entities import Buyer, Farmer, User
from app.schemas.schemas import (
    TokenResponse,
    UserAdminUpdate,
    UserLogin,
    UserOut,
    UserRegister,
)
from app.services.activity_service import log_activity
from app.utils.auth_utils import (
    create_access_token,
    get_current_user,
    hash_password,
    require_roles,
    verify_password,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


@router.post("/login", response_model=TokenResponse)
def login(payload: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == payload.username).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is deactivated. Contact an administrator.",
        )
    token = create_access_token(user)
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: UserRegister, db: Session = Depends(get_db)):
    if payload.role not in ("farmer", "buyer"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Self-registration is permitted only for 'farmer' or 'buyer' roles.",
        )
    if db.query(User).filter((User.username == payload.username) | (User.email == payload.email)).first():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username or email already registered.",
        )

    farmer_id = None
    buyer_id = None
    if payload.role == "farmer":
        code = f"FRM-{db.query(Farmer).count() + 1001}"
        while db.query(Farmer).filter(Farmer.farmer_code == code).first():
            code = f"FRM-{int(code.split('-')[1]) + 1}"
        farmer = Farmer(
            farmer_code=code,
            name=payload.full_name,
            phone="+91 90000 00000",
            village="Madurai",
            district="Madurai",
            state="Tamil Nadu",
            farm_area_acres=2.0,
            main_crops="Tomatoes",
        )
        db.add(farmer)
        db.flush()
        farmer_id = farmer.id
    elif payload.role == "buyer":
        code = f"BUY-{db.query(Buyer).count() + 1001}"
        while db.query(Buyer).filter(Buyer.buyer_code == code).first():
            code = f"BUY-{int(code.split('-')[1]) + 1}"
        buyer = Buyer(
            buyer_code=code,
            name=f"{payload.full_name} Procurement",
            buyer_type="Wholesale Mandi",
            contact_person=payload.full_name,
            phone="+91 90000 00000",
            location="Madurai",
            reliability_score=0.9,
        )
        db.add(buyer)
        db.flush()
        buyer_id = buyer.id

    user = User(
        username=payload.username,
        full_name=payload.full_name,
        email=payload.email,
        password_hash=hash_password(payload.password),
        role=payload.role,
        farmer_id=farmer_id,
        buyer_id=buyer_id,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    token = create_access_token(user)
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    return UserOut.model_validate(current_user)


@router.get("/users", response_model=List[UserOut])
def list_users(
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return db.query(User).order_by(User.id.asc()).all()


@router.patch("/users/{user_id}", response_model=UserOut)
def update_user(
    user_id: int,
    payload: UserAdminUpdate,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found.")
    if target.id == admin.id and payload.is_active is False:
        raise HTTPException(status_code=400, detail="Administrators cannot deactivate their own account.")
    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(target, field, val)
    db.commit()
    db.refresh(target)
    log_activity(
        db,
        actor=admin.username,
        module="User Management",
        action="User Updated",
        details=f"Updated user {target.username} (role={target.role}, active={target.is_active}).",
        severity="info",
    )
    return UserOut.model_validate(target)
