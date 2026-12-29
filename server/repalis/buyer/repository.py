from typing import Any
from uuid import UUID

from sqlalchemy import Select, and_, func, or_, select
from sqlalchemy.orm import joinedload, selectinload

from repalis.kit.repository import Options, RepositoryBase
from repalis.models import (
    Benefit,
    BenefitGrant,
    Customer,
    CustomerMeter,
    Order,
    OrderItem,
    PaymentMethod,
    Product,
    ProductPrice,
    Subscription,
    User,
    Wallet,
)


def buyer_customer_ids_subquery(user: User) -> Select[UUID]:
    """
    Resolve all Customer IDs belonging to a verified User across all sellers.

    Matches both explicitly linked customers (`user_id == user.id`) and unlinked
    legacy/guest customers with the same verified email (`user_id IS NULL`).
    """
    condition: Any = Customer.user_id == user.id
    if user.email_verified and user.email:
        condition = or_(
            condition,
            and_(
                Customer.user_id.is_(None),
                func.lower(Customer.email) == user.email.lower(),
            ),
        )
    return select(Customer.id).where(condition, Customer.deleted_at.is_(None))


class BuyerOrderRepository(RepositoryBase[Order]):
    model = Order

    def get_for_user_statement(self, user: User) -> Select[Order]:
        return (
            select(Order)
            .where(
                Order.deleted_at.is_(None),
                Order.customer_id.in_(buyer_customer_ids_subquery(user)),
            )
            .options(*self.get_eager_options())
            .order_by(Order.created_at.desc())
        )

    def get_eager_options(self) -> Options:
        return (
            joinedload(Order.customer),
            joinedload(Order.organization),
            joinedload(Order.discount),
            joinedload(Order.subscription).joinedload(Subscription.customer),
            joinedload(Order.product).options(
                selectinload(Product.product_medias),
                joinedload(Product.organization),
            ),
            selectinload(Order.items)
            .joinedload(OrderItem.product_price)
            .joinedload(ProductPrice.product),
        )


class BuyerSubscriptionRepository(RepositoryBase[Subscription]):
    model = Subscription

    def get_for_user_statement(self, user: User) -> Select[Subscription]:
        return (
            select(Subscription)
            .where(
                Subscription.deleted_at.is_(None),
                Subscription.customer_id.in_(buyer_customer_ids_subquery(user)),
            )
            .options(
                joinedload(Subscription.customer),
                joinedload(Subscription.product).options(
                    selectinload(Product.product_medias),
                    joinedload(Product.organization),
                ),
            )
            .order_by(Subscription.created_at.desc())
        )


class BuyerBenefitGrantRepository(RepositoryBase[BenefitGrant]):
    model = BenefitGrant

    def get_for_user_statement(self, user: User) -> Select[BenefitGrant]:
        return (
            select(BenefitGrant)
            .where(
                BenefitGrant.deleted_at.is_(None),
                BenefitGrant.customer_id.in_(buyer_customer_ids_subquery(user)),
            )
            .options(
                joinedload(BenefitGrant.customer),
                joinedload(BenefitGrant.benefit).joinedload(Benefit.organization),
            )
            .order_by(BenefitGrant.granted_at.desc().nullslast())
        )


class BuyerMeterRepository(RepositoryBase[CustomerMeter]):
    model = CustomerMeter

    def get_for_user_statement(self, user: User) -> Select[CustomerMeter]:
        return (
            select(CustomerMeter)
            .where(
                CustomerMeter.deleted_at.is_(None),
                CustomerMeter.customer_id.in_(buyer_customer_ids_subquery(user)),
            )
            .options(
                joinedload(CustomerMeter.customer),
                joinedload(CustomerMeter.meter),
            )
            .order_by(CustomerMeter.created_at.desc())
        )


class BuyerWalletRepository(RepositoryBase[Wallet]):
    model = Wallet

    def get_for_user_statement(self, user: User) -> Select[Wallet]:
        return (
            select(Wallet)
            .where(
                Wallet.deleted_at.is_(None),
                Wallet.customer_id.in_(buyer_customer_ids_subquery(user)),
            )
            .options(joinedload(Wallet.customer))
            .order_by(Wallet.created_at.desc())
        )


class BuyerPaymentMethodRepository(RepositoryBase[PaymentMethod]):
    model = PaymentMethod

    def get_for_user_statement(self, user: User) -> Select[PaymentMethod]:
        return (
            select(PaymentMethod)
            .where(
                PaymentMethod.deleted_at.is_(None),
                PaymentMethod.customer_id.in_(buyer_customer_ids_subquery(user)),
            )
            .options(joinedload(PaymentMethod.customer))
            .order_by(PaymentMethod.created_at.desc())
        )
