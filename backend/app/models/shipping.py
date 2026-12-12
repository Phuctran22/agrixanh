import re
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, HttpUrl, StringConstraints, TypeAdapter, field_validator

from app.models.schemas import CartItem, PaymentMethod

Code = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{1,32}$")]
EntityId = Annotated[str, StringConstraints(min_length=1, max_length=64)]
INTERNAL_EVIDENCE_RE = re.compile(r"^/api/v1/shipments/evidences/ev_[A-Za-z0-9_-]{8,64}$")
_HTTP_URL_ADAPTER = TypeAdapter(HttpUrl)


def validate_evidence_url(value: str) -> str:
    cleaned = value.strip()
    if INTERNAL_EVIDENCE_RE.fullmatch(cleaned):
        return cleaned
    return str(_HTTP_URL_ADAPTER.validate_python(cleaned))


EvidenceUrl = Annotated[str, AfterValidator(validate_evidence_url)]
Evidence = Annotated[list[EvidenceUrl], Field(max_length=6)]
Money = Annotated[int, Field(ge=0, le=1_000_000_000)]
VN_PHONE_RE = re.compile(r"^(?:0|\+84)[0-9]{9}$")


class Destination(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    recipient_name: str = Field(min_length=2, max_length=100)
    phone: str
    address_line: str = Field(min_length=5, max_length=300)
    province_code: Code
    ward_code: Code
    district: str = ""
    latitude: float | None = None
    longitude: float | None = None

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value: str) -> str:
        if not VN_PHONE_RE.fullmatch(value):
            raise ValueError("Số điện thoại không hợp lệ (cần 10 số bắt đầu bằng 0 hoặc +84, ví dụ: 0901234567)")
        return value


class QuoteRequest(BaseModel):
    items: list[CartItem] = Field(min_length=1, max_length=100)
    shipping_address: Destination
    payment_method: PaymentMethod = PaymentMethod.cod


class ShippingProfile(BaseModel):
    weight_g: int = Field(ge=1, le=50_000)
    length_cm: int = Field(ge=1, le=200)
    width_cm: int = Field(ge=1, le=200)
    height_cm: int = Field(ge=1, le=200)
    shelf_life_hours: int = Field(ge=1, le=8760)
    shipping_group: Literal["fresh", "durable", "dry"]
    requires_cold: bool = False


class PickupPoint(BaseModel):
    address: Destination
    hub_id: EntityId | None = None
    inbound_method: Literal["seller_dropoff", "linehaul", "carrier", "fleet_pickup"] = "seller_dropoff"
    inbound_hours: int = Field(default=0, ge=0, le=72)


class ShippingPolicy(BaseModel):
    minimum_subtotal: Money
    subsidy: Money


class ShipmentCreate(BaseModel):
    order_id: EntityId
    packaging_type: Literal["carton", "foam", "gel_ice", "insulated"]
    handover_method: Literal["pickup", "dropoff"] = "pickup"
    pickup_slot: str = Field(default="", max_length=64)
    evidence_urls: Evidence = Field(default_factory=list)


class HubInput(BaseModel):
    name: str = Field(min_length=2, max_length=180)
    province_code: Code
    address: str = Field(min_length=5, max_length=300)
    capacity_per_shift: int = Field(ge=1, le=10000)
    has_cold_storage: bool = False
    is_active: bool = True
    fee: Money
    cold_surcharge: Money = 0
    eta_hours: int = Field(ge=1, le=24)
    ward_codes: set[Code] = Field(min_length=1, max_length=1000)


class CourierInput(BaseModel):
    hub_id: EntityId
    vehicle_type: str = Field(min_length=2, max_length=40)
    status: Literal["on_shift", "off", "suspended"] = "off"


class ShipmentUpdate(BaseModel):
    status: Literal["picked_up", "at_hub", "in_transit", "out_for_delivery", "delivered",
                    "delivery_failed", "returning", "returned", "lost_or_damaged"]
    evidence_urls: Evidence = Field(default_factory=list)
    note: str = Field(default="", max_length=1500)
    tracking_code: str = Field(default="", max_length=64)


class IssueInput(BaseModel):
    shipment_id: EntityId
    type: Literal["failed", "damaged", "lost", "wrong_quality"]
    note: str = Field(default="", max_length=2000)
    evidence_urls: Evidence = Field(default_factory=list)


class IssueResolution(BaseModel):
    liable_party: Literal["seller", "carrier", "platform", "buyer"]
    resolution: str = Field(min_length=3, max_length=2000)
    refund_amount: Money = 0
    refund_reference: str = Field(default="", max_length=180)
