from typing import Annotated, Literal

from fastapi import Depends, Query
from pydantic import UUID4, HttpUrl

from repalis.auth.dependencies import WebUserOrAnonymous
from repalis.auth.models import AuthSubject
from repalis.checkout.schemas import Checkout as CheckoutSchema
from repalis.checkout.schemas import CheckoutProductsCreate
from repalis.checkout.service import checkout as checkout_service
from repalis.exceptions import ResourceNotFound
from repalis.checkout.ip_geolocation import IPGeolocationClient
from repalis.kit.fx import get_usd_fx_rates
from repalis.kit.pagination import ListResource, PaginationParamsQuery
from repalis.kit.schemas import Schema
from repalis.models import User
from repalis.openapi import APITag
from repalis.organization.schemas import Organization as OrganizationSchema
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
