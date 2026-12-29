from fastapi import Depends

from repalis.authz.dependencies import AuthorizeWebUserRead
from repalis.customer_portal.schemas.benefit_grant import (
    CustomerBenefitGrant,
    CustomerBenefitGrantAdapter,
)
from repalis.customer_portal.schemas.customer_meter import (
    CustomerCustomerMeter as CustomerMeterSchema,
)
from repalis.customer_portal.schemas.order import CustomerOrder
from repalis.customer_portal.schemas.subscription import CustomerSubscription
from repalis.customer_portal.schemas.wallet import CustomerWallet
from repalis.exceptions import ResourceNotFound
from repalis.kit.pagination import ListResource, PaginationParamsQuery
from repalis.openapi import APITag
from repalis.order.schemas import OrderID
from repalis.postgres import AsyncReadSession, get_db_read_session
from repalis.routing import APIRouter

from .repository import (
    BuyerBenefitGrantRepository,
    BuyerMeterRepository,
    BuyerOrderRepository,
    BuyerSubscriptionRepository,
    BuyerWalletRepository,
)

router = APIRouter(prefix="/buyer", tags=["buyer", APITag.private])


@router.get(
    "/orders",
    summary="List Global Buyer Orders",
    response_model=ListResource[CustomerOrder],
)
async def list_orders(
    auth_subject: AuthorizeWebUserRead,
    pagination: PaginationParamsQuery,
    session: AsyncReadSession = Depends(get_db_read_session),
) -> ListResource[CustomerOrder]:
    """List orders across all sellers for the authenticated global buyer."""
    repo = BuyerOrderRepository.from_session(session)
    results, count = await repo.paginate(
        repo.get_for_user_statement(auth_subject.subject),
        limit=pagination.limit,
        page=pagination.page,
    )
    return ListResource.from_paginated_results(
        [CustomerOrder.model_validate(r) for r in results],
        count,
        pagination,
    )


@router.get(
    "/orders/{id}",
    summary="Get Global Buyer Order",
    response_model=CustomerOrder,
)
async def get_order(
    id: OrderID,
    auth_subject: AuthorizeWebUserRead,
    session: AsyncReadSession = Depends(get_db_read_session),
) -> CustomerOrder:
    """Get a single order belonging to the authenticated global buyer."""
    repo = BuyerOrderRepository.from_session(session)
    statement = repo.get_for_user_statement(auth_subject.subject).where(
        repo.model.id == id
    )
    order = await repo.get_one_or_none(statement)
    if order is None:
        raise ResourceNotFound()
    return CustomerOrder.model_validate(order)


@router.get(
    "/subscriptions",
    summary="List Global Buyer Subscriptions",
    response_model=ListResource[CustomerSubscription],
)
async def list_subscriptions(
    auth_subject: AuthorizeWebUserRead,
    pagination: PaginationParamsQuery,
    session: AsyncReadSession = Depends(get_db_read_session),
) -> ListResource[CustomerSubscription]:
    """List subscriptions across all sellers for the authenticated global buyer."""
    repo = BuyerSubscriptionRepository.from_session(session)
    results, count = await repo.paginate(
        repo.get_for_user_statement(auth_subject.subject),
        limit=pagination.limit,
        page=pagination.page,
    )
    return ListResource.from_paginated_results(
        [CustomerSubscription.model_validate(r) for r in results],
        count,
        pagination,
    )


@router.get(
    "/benefit-grants",
    summary="List Global Buyer Benefit Grants",
    response_model=ListResource[CustomerBenefitGrant],
)
async def list_benefit_grants(
    auth_subject: AuthorizeWebUserRead,
    pagination: PaginationParamsQuery,
    session: AsyncReadSession = Depends(get_db_read_session),
) -> ListResource[CustomerBenefitGrant]:
    """List granted digital benefits (downloads, license keys, etc.) across all sellers."""
    repo = BuyerBenefitGrantRepository.from_session(session)
    results, count = await repo.paginate(
        repo.get_for_user_statement(auth_subject.subject),
        limit=pagination.limit,
        page=pagination.page,
    )
    return ListResource.from_paginated_results(
        [CustomerBenefitGrantAdapter.validate_python(r) for r in results],
        count,
        pagination,
    )


@router.get(
    "/meters",
    summary="List Global Buyer Usage Meters",
    response_model=ListResource[CustomerMeterSchema],
)
async def list_meters(
    auth_subject: AuthorizeWebUserRead,
    pagination: PaginationParamsQuery,
    session: AsyncReadSession = Depends(get_db_read_session),
) -> ListResource[CustomerMeterSchema]:
    """List metered usage across all sellers for the authenticated global buyer."""
    repo = BuyerMeterRepository.from_session(session)
    results, count = await repo.paginate(
        repo.get_for_user_statement(auth_subject.subject),
        limit=pagination.limit,
        page=pagination.page,
    )
    return ListResource.from_paginated_results(
        [CustomerMeterSchema.model_validate(r) for r in results],
        count,
        pagination,
    )


@router.get(
    "/wallets",
    summary="List Global Buyer Wallets",
    response_model=ListResource[CustomerWallet],
)
async def list_wallets(
    auth_subject: AuthorizeWebUserRead,
    pagination: PaginationParamsQuery,
    session: AsyncReadSession = Depends(get_db_read_session),
) -> ListResource[CustomerWallet]:
    """List wallets across all sellers for the authenticated global buyer."""
    repo = BuyerWalletRepository.from_session(session)
    results, count = await repo.paginate(
        repo.get_for_user_statement(auth_subject.subject),
        limit=pagination.limit,
        page=pagination.page,
    )
    return ListResource.from_paginated_results(
        [CustomerWallet.model_validate(r) for r in results],
        count,
        pagination,
    )
