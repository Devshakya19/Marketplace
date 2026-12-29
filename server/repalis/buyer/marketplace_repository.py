from uuid import UUID

from sqlalchemy import Select, func, select
from sqlalchemy.orm import joinedload, selectinload, undefer

from repalis.kit.repository import RepositoryBase
from repalis.kit.visibility import Visibility
from repalis.models import Organization, Product
from repalis.models.organization import OrganizationStatus


class MarketplaceProductRepository(RepositoryBase[Product]):
    model = Product

    def get_public_statement(
        self,
        *,
        query: str | None = None,
        organization_slug: str | None = None,
        organization_id: UUID | None = None,
    ) -> Select[Product]:
        stmt = (
            select(Product)
            .join(Organization, Product.organization_id == Organization.id)
            .where(
                Product.deleted_at.is_(None),
                Product.is_archived.is_(False),
                Product.visibility == Visibility.public,
                Organization.deleted_at.is_(None),
                Organization.status == OrganizationStatus.ACTIVE,
            )
            .options(
                joinedload(Product.organization),
                selectinload(Product.all_prices),
                selectinload(Product.product_medias),
                selectinload(Product.product_benefits),
                selectinload(Product.attached_custom_fields),
                undefer(Product.is_deletable),
            )
            .order_by(Product.created_at.desc())
        )
        if organization_id is not None:
            stmt = stmt.where(Product.organization_id == organization_id)
        if organization_slug is not None:
            stmt = stmt.where(func.lower(Organization.slug) == organization_slug.lower())
        if query:
            stmt = stmt.where(Product.name.ilike(f"%{query.strip()}%"))
        return stmt


class MarketplaceSellerRepository(RepositoryBase[Organization]):
    model = Organization

    def get_active_statement(self, *, query: str | None = None) -> Select[Organization]:
        stmt = (
            select(Organization)
            .where(
                Organization.deleted_at.is_(None),
                Organization.status == OrganizationStatus.ACTIVE,
            )
            .order_by(Organization.created_at.desc())
        )
        if query:
            stmt = stmt.where(Organization.name.ilike(f"%{query.strip()}%"))
        return stmt
