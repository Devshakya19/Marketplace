import json
import uuid
from typing import Annotated, Literal

from fastapi import Depends, Query
from pydantic import UUID4, HttpUrl

from repalis.auth.dependencies import WebUserOrAnonymous
from repalis.auth.models import AuthSubject
from repalis.checkout.ip_geolocation import IPGeolocationClient
from repalis.checkout.repository import CheckoutRepository
from repalis.checkout.schemas import Checkout as CheckoutSchema
from repalis.checkout.schemas import CheckoutProductsCreate
from repalis.checkout.service import checkout as checkout_service
from repalis.config import settings
from repalis.customer.repository import CustomerRepository
from repalis.enums import PaymentProcessor
from repalis.exceptions import BadRequest, ResourceNotFound
from repalis.integrations.razorpay import payment as razorpay_payment
from repalis.integrations.razorpay.service import razorpay as razorpay_service
from repalis.kit.fx import convert_minor_amount, get_usd_fx_rates
from repalis.kit.pagination import ListResource, PaginationParamsQuery
from repalis.kit.schemas import Schema
from repalis.models import Customer, User
from repalis.models.checkout import CheckoutStatus
from repalis.openapi import APITag
from repalis.organization.schemas import Organization as OrganizationSchema
from repalis.payment_gateway.service import payment_gateway as payment_gateway_service
from repalis.postgres import (
    AsyncReadSession,
    AsyncSession,
    get_db_read_session,
    get_db_session,
)
from repalis.product.schemas import Product as ProductSchema
from repalis.redis import Redis, get_redis
from repalis.routing import APIRouter
from repalis.vectors import vector_service

from .marketplace_repository import (
    MarketplaceProductRepository,
    MarketplaceSellerRepository,
)

router = APIRouter(prefix="/marketplace", tags=["marketplace", APITag.private])


class MarketplaceCheckoutCreate(Schema):
    product_id: UUID4
    success_url: HttpUrl | None = None
    return_url: HttpUrl | None = None


class MarketplaceFxRates(Schema):
    base: str = "USD"
    rates: dict[str, float]
    source: Literal["live", "cache", "fallback"]
    updated_at: str


@router.get(
    "/fx-rates",
    summary="Get Live FX Rates",
    response_model=MarketplaceFxRates,
)
async def get_marketplace_fx_rates(
    redis: Redis = Depends(get_redis),
) -> MarketplaceFxRates:
    """Return cached live USD-based FX rates for all supported currencies."""
    rates, source, updated_at = await get_usd_fx_rates(redis)
    return MarketplaceFxRates(
        base="USD",
        rates=rates,
        source=source,
        updated_at=updated_at,
    )


@router.get(
    "/products",
    summary="List Marketplace Products",
    response_model=ListResource[ProductSchema],
)
async def list_marketplace_products(
    pagination: PaginationParamsQuery,
    q: Annotated[str | None, Query()] = None,
    organization_slug: Annotated[str | None, Query()] = None,
    organization_id: Annotated[UUID4 | None, Query()] = None,
    sort: Annotated[str | None, Query()] = None,
    billing_type: Annotated[Literal["one_time", "recurring"] | None, Query()] = None,
    free_only: Annotated[bool, Query()] = False,
    min_price: Annotated[int | None, Query(ge=0)] = None,
    max_price: Annotated[int | None, Query(ge=0)] = None,
    session: AsyncReadSession = Depends(get_db_read_session),
) -> ListResource[ProductSchema]:
    """List public products across all active sellers."""
    repo = MarketplaceProductRepository.from_session(session)
    query_embedding = (
        await vector_service.embed_query(q) if q and q.strip() else None
    )
    results, count = await repo.paginate(
        repo.get_public_statement(
            query=q,
            query_embedding=query_embedding,
            organization_slug=organization_slug,
            organization_id=organization_id,
            sort=sort,
            billing_type=billing_type,
            free_only=free_only,
            min_price=min_price,
            max_price=max_price,
        ),
        limit=pagination.limit,
        page=pagination.page,
    )
    return ListResource.from_paginated_results(
        [ProductSchema.model_validate(r) for r in results],
        count,
        pagination,
    )


@router.get(
    "/products/{id}",
    summary="Get Marketplace Product",
    response_model=ProductSchema,
)
async def get_marketplace_product(
    id: UUID4,
    session: AsyncReadSession = Depends(get_db_read_session),
) -> ProductSchema:
    """Get a single public product from an active seller."""
    repo = MarketplaceProductRepository.from_session(session)
    product = await repo.get_one_or_none(
        repo.get_public_statement().where(repo.model.id == id)
    )
    if product is None:
        raise ResourceNotFound()
    return ProductSchema.model_validate(product)


@router.get(
    "/sellers",
    summary="List Marketplace Sellers",
    response_model=ListResource[OrganizationSchema],
)
async def list_marketplace_sellers(
    pagination: PaginationParamsQuery,
    q: Annotated[str | None, Query()] = None,
    session: AsyncReadSession = Depends(get_db_read_session),
) -> ListResource[OrganizationSchema]:
    """List active sellers on the marketplace."""
    repo = MarketplaceSellerRepository.from_session(session)
    results, count = await repo.paginate(
        repo.get_active_statement(query=q),
        limit=pagination.limit,
        page=pagination.page,
    )
    return ListResource.from_paginated_results(
        [OrganizationSchema.model_validate(r) for r in results],
        count,
        pagination,
    )


@router.get(
    "/sellers/{slug}",
    summary="Get Marketplace Seller",
    response_model=OrganizationSchema,
)
async def get_marketplace_seller(
    slug: str,
    session: AsyncReadSession = Depends(get_db_read_session),
) -> OrganizationSchema:
    """Get a single active seller by slug."""
    repo = MarketplaceSellerRepository.from_session(session)
    seller = await repo.get_one_or_none(
        repo.get_active_statement().where(repo.model.slug == slug)
    )
    if seller is None:
        raise ResourceNotFound()
    return OrganizationSchema.model_validate(seller)


@router.post(
    "/checkouts",
    summary="Create Marketplace Checkout",
    response_model=CheckoutSchema,
    status_code=201,
)
async def create_marketplace_checkout(
    body: MarketplaceCheckoutCreate,
    auth_subject: WebUserOrAnonymous,
    ip_geolocation_client: IPGeolocationClient,
    session: AsyncSession = Depends(get_db_session),
) -> CheckoutSchema:
    """Create a Repalis Checkout session (Stripe + Razorpay) for a public product."""
    repo = MarketplaceProductRepository.from_session(session)
    product = await repo.get_one_or_none(
        repo.get_public_statement().where(repo.model.id == body.product_id)
    )
    if product is None:
        raise ResourceNotFound()

    user = (
        auth_subject.subject
        if isinstance(auth_subject.subject, User)
        else None
    )
    checkout_create = CheckoutProductsCreate(
        products=[product.id],
        success_url=body.success_url,
        return_url=body.return_url,
        customer_email=user.email if user is not None else None,
        customer_name=user.full_name if user is not None else None,
    )
    checkout = await checkout_service.create(
        session,
        checkout_create,
        AuthSubject(subject=product.organization, scopes=set(), session=None),
        ip_geolocation_client,
    )
    return CheckoutSchema.model_validate(checkout)


_CART_BUNDLE_PREFIX = "repalis:cart_checkout:v1"
_CART_BUNDLE_TTL_SECONDS = 24 * 60 * 60


class MarketplaceCartCheckoutCreate(Schema):
    product_ids: list[UUID4]
    presentment_currency: str = "INR"
    customer_email: str | None = None
    customer_name: str | None = None
    success_url: HttpUrl | None = None
    return_url: HttpUrl | None = None


class MarketplaceCartCheckoutItem(Schema):
    checkout_id: UUID4
    client_secret: str
    product_id: UUID4
    product_name: str
    seller_name: str
    native_currency: str
    native_amount: int
    converted_amount: int
    fx_rate: float


class MarketplaceCartCheckoutResponse(Schema):
    bundle_id: str
    presentment_currency: str
    total_amount: int
    fx_source: Literal["live", "cache", "fallback"]
    fx_updated_at: str
    razorpay_order_id: str
    razorpay_key_id: str
    items: list[MarketplaceCartCheckoutItem]


class MarketplaceCartCheckoutConfirm(Schema):
    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str
    customer_name: str | None = None
    customer_email: str | None = None


class MarketplaceCartCheckoutConfirmResponse(Schema):
    bundle_id: str
    status: Literal["succeeded"]
    order_count: int


@router.post(
    "/cart-checkouts",
    summary="Create Unified Multi-Seller Cart Checkout",
    response_model=MarketplaceCartCheckoutResponse,
    status_code=201,
)
async def create_marketplace_cart_checkout(
    body: MarketplaceCartCheckoutCreate,
    auth_subject: WebUserOrAnonymous,
    ip_geolocation_client: IPGeolocationClient,
    session: AsyncSession = Depends(get_db_session),
    redis: Redis = Depends(get_redis),
) -> MarketplaceCartCheckoutResponse:
    """Create a unified single-payment checkout bundle across multiple sellers/currencies."""
    unique_ids = list(dict.fromkeys(body.product_ids))
    if not unique_ids:
        raise BadRequest("At least one product_id is required.")

    repo = MarketplaceProductRepository.from_session(session)
    user = auth_subject.subject if isinstance(auth_subject.subject, User) else None
    customer_email = body.customer_email or (user.email if user is not None else None)
    customer_name = body.customer_name or (user.full_name if user is not None else None)

    target_currency = body.presentment_currency.upper()
    usd_rates, fx_source, fx_updated_at = await get_usd_fx_rates(redis)

    bundle_items: list[dict[str, object]] = []
    response_items: list[MarketplaceCartCheckoutItem] = []
    total_converted = 0

    for pid in unique_ids:
        product = await repo.get_one_or_none(
            repo.get_public_statement().where(repo.model.id == pid)
        )
        if product is None:
            raise ResourceNotFound(f"Product {pid} not found.")

        checkout_create = CheckoutProductsCreate(
            products=[product.id],
            success_url=body.success_url,
            return_url=body.return_url,
            customer_email=customer_email,
            customer_name=customer_name,
        )
        checkout = await checkout_service.create(
            session,
            checkout_create,
            AuthSubject(subject=product.organization, scopes=set(), session=None),
            ip_geolocation_client,
        )
        native_amount = int(checkout.total_amount or 0)
        native_currency = str(checkout.currency or "USD").upper()
        converted_amount, fx_rate = convert_minor_amount(
            native_amount,
            native_currency,
            target_currency,
            usd_rates,
        )
        total_converted += converted_amount

        seller_name = getattr(product.organization, "name", None) or "Repalis Seller"
        item_payload = {
            "checkout_id": str(checkout.id),
            "client_secret": checkout.client_secret,
            "product_id": str(product.id),
            "product_name": product.name,
            "seller_name": seller_name,
            "native_currency": native_currency,
            "native_amount": native_amount,
            "converted_amount": converted_amount,
            "fx_rate": fx_rate,
        }
        bundle_items.append(item_payload)
        response_items.append(
            MarketplaceCartCheckoutItem(
                checkout_id=checkout.id,
                client_secret=checkout.client_secret,
                product_id=product.id,
                product_name=product.name,
                seller_name=seller_name,
                native_currency=native_currency,
                native_amount=native_amount,
                converted_amount=converted_amount,
                fx_rate=fx_rate,
            )
        )

    bundle_id = f"bundle_{uuid.uuid4().hex}"
    rzp_creds = await payment_gateway_service.get_effective_credentials(
        session, PaymentProcessor.razorpay
    )
    razorpay_order = await razorpay_service.create_order(
        amount=total_converted,
        currency=target_currency,
        receipt=bundle_id,
        notes={
            "cart_bundle_id": bundle_id,
            "item_count": str(len(bundle_items)),
        },
        credentials=rzp_creds,
    )
    razorpay_order_id = str(razorpay_order.get("id") or "")
    if not razorpay_order_id:
        raise BadRequest("Unable to initialize Razorpay order for cart checkout.")

    await redis.set(
        f"{_CART_BUNDLE_PREFIX}:{bundle_id}",
        json.dumps(
            {
                "bundle_id": bundle_id,
                "presentment_currency": target_currency,
                "total_amount": total_converted,
                "razorpay_order_id": razorpay_order_id,
                "status": "pending",
                "items": bundle_items,
            }
        ),
        ex=_CART_BUNDLE_TTL_SECONDS,
    )

    return MarketplaceCartCheckoutResponse(
        bundle_id=bundle_id,
        presentment_currency=target_currency,
        total_amount=total_converted,
        fx_source=fx_source,
        fx_updated_at=fx_updated_at,
        razorpay_order_id=razorpay_order_id,
        razorpay_key_id=rzp_creds.get("key_id", settings.RAZORPAY_KEY_ID).strip(),
        items=response_items,
    )


@router.post(
    "/cart-checkouts/{bundle_id}/confirm",
    summary="Confirm Unified Multi-Seller Cart Checkout",
    response_model=MarketplaceCartCheckoutConfirmResponse,
)
async def confirm_marketplace_cart_checkout(
    bundle_id: str,
    body: MarketplaceCartCheckoutConfirm,
    session: AsyncSession = Depends(get_db_session),
    redis: Redis = Depends(get_redis),
) -> MarketplaceCartCheckoutConfirmResponse:
    """Verify the single Razorpay payment and split-fulfill every child seller checkout."""
    raw_bundle = await redis.get(f"{_CART_BUNDLE_PREFIX}:{bundle_id}")
    if not raw_bundle:
        raise ResourceNotFound("Cart checkout bundle not found or expired.")

    bundle = json.loads(raw_bundle)
    if bundle.get("status") == "succeeded":
        return MarketplaceCartCheckoutConfirmResponse(
            bundle_id=bundle_id,
            status="succeeded",
            order_count=len(bundle.get("items") or []),
        )

    expected_order_id = str(bundle.get("razorpay_order_id") or "")
    if expected_order_id and body.razorpay_order_id != expected_order_id:
        raise BadRequest("Razorpay order ID mismatch.")

    rzp_creds = await payment_gateway_service.get_effective_credentials(
        session, PaymentProcessor.razorpay
    )
    if not razorpay_service.verify_payment_signature(
        razorpay_order_id=body.razorpay_order_id,
        razorpay_payment_id=body.razorpay_payment_id,
        razorpay_signature=body.razorpay_signature,
        credentials=rzp_creds,
    ):
        raise BadRequest("Invalid Razorpay payment signature.")

    try:
        payment_info = await razorpay_service.get_payment(
            body.razorpay_payment_id, credentials=rzp_creds
        )
    except Exception:
        payment_info = {}

    checkout_repo = CheckoutRepository.from_session(session)
    customer_repo = CustomerRepository.from_session(session)
    items = bundle.get("items") or []

    for idx, item in enumerate(items):
        checkout_id = uuid.UUID(str(item["checkout_id"]))
        checkout = await checkout_repo.get_by_id(
            checkout_id, options=checkout_repo.get_eager_options()
        )
        if checkout is None:
            continue

        if checkout.status == CheckoutStatus.succeeded:
            continue

        resolved_email = (
            body.customer_email
            or checkout.customer_email
            or (
                str(payment_info.get("email"))
                if payment_info.get("email")
                else None
            )
        )
        resolved_name = body.customer_name or checkout.customer_name

        customer = checkout.customer
        if customer is None and resolved_email:
            customer = await customer_repo.get_by_email_and_organization(
                resolved_email, checkout.organization_id
            )
            if customer is None:
                customer = Customer(
                    email=resolved_email,
                    name=resolved_name,
                    email_verified=False,
                    stripe_customer_id=None,
                    organization=checkout.organization,
                    user_metadata={},
                )
                session.add(customer)
                await session.flush()

        update_dict: dict[str, object] = {
            "status": CheckoutStatus.confirmed,
            "payment_processor_metadata": {
                **(checkout.payment_processor_metadata or {}),
                "cart_bundle_id": bundle_id,
                "master_razorpay_payment_id": body.razorpay_payment_id,
                "master_razorpay_order_id": body.razorpay_order_id,
                "locked_fx_rate": str(item.get("fx_rate") or 1.0),
            },
        }
        if customer is not None:
            update_dict["customer_id"] = customer.id
        if resolved_name:
            update_dict["customer_name"] = resolved_name
        if resolved_email:
            update_dict["customer_email"] = resolved_email

        checkout = await checkout_repo.update(checkout, update_dict=update_dict)

        split_processor_id = (
            f"{body.razorpay_payment_id}:{idx}"
            if len(items) > 1
            else body.razorpay_payment_id
        )
        child_payment_data = {
            "id": split_processor_id,
            "order_id": body.razorpay_order_id,
            "amount": int(checkout.total_amount or 0),
            "currency": str(checkout.currency or "USD").upper(),
            "status": "captured",
            "method": payment_info.get("method") or "card",
            "email": body.customer_email or payment_info.get("email"),
            "fee": 0,
            "tax": 0,
            "notes": {
                "checkout_id": str(checkout.id),
                "cart_bundle_id": bundle_id,
                "master_payment_id": body.razorpay_payment_id,
                "fx_rate": str(item.get("fx_rate") or 1.0),
            },
        }
        await razorpay_payment.handle_success(
            session, child_payment_data, checkout=checkout
        )

    bundle["status"] = "succeeded"
    await redis.set(
        f"{_CART_BUNDLE_PREFIX}:{bundle_id}",
        json.dumps(bundle),
        ex=_CART_BUNDLE_TTL_SECONDS,
    )

    return MarketplaceCartCheckoutConfirmResponse(
        bundle_id=bundle_id,
        status="succeeded",
        order_count=len(items),
    )
