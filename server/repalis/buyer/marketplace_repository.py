from typing import Literal
from uuid import UUID

from sqlalchemy import Select, case, func, or_, select
from sqlalchemy.orm import joinedload, selectinload, undefer

from repalis.kit.repository import RepositoryBase
from repalis.kit.visibility import Visibility
from repalis.models import Organization, Product
from repalis.models.organization import OrganizationStatus
from repalis.models.product_price import ProductPrice, ProductPriceFixed, ProductPriceType


class MarketplaceProductRepository(RepositoryBase[Product]):
    model = Product

    def get_public_statement(
        self,
        *,
        query: str | None = None,
        organization_slug: str | None = None,
        organization_id: UUID | None = None,
        sort: str | None = None,
        billing_type: Literal["one_time", "recurring"] | None = None,
        free_only: bool = False,
        min_price: int | None = None,
        max_price: int | None = None,
    ) -> Select[Product]:
        clean_query = query.strip() if query else ""

        price_subquery = (
            select(func.coalesce(func.min(ProductPriceFixed.price_amount), 0))
            .where(
                ProductPriceFixed.product_id == Product.id,
                ProductPriceFixed.is_archived.is_(False),
            )
            .correlate(Product)
            .scalar_subquery()
        )

        search_vector = func.to_tsvector(
            "english",
            func.concat_ws(
                " ",
                func.coalesce(Product.name, ""),
                func.coalesce(Product.description, ""),
                func.coalesce(Organization.name, ""),
            ),
        )

        order_clauses: list = []
        if clean_query and sort in (None, "", "relevance"):
            exact_boost = case(
                (func.lower(Product.name) == clean_query.lower(), 3),
                (func.lower(Product.name).like(f"{clean_query.lower()}%"), 2),
                (Product.name.ilike(f"%{clean_query}%"), 1),
                else_=0,
            )
            ts_query = func.websearch_to_tsquery("english", clean_query)
            ts_rank = func.ts_rank(search_vector, ts_query)
            trgm_sim = func.similarity(func.lower(Product.name), clean_query.lower())
            order_clauses.extend([exact_boost.desc(), ts_rank.desc(), trgm_sim.desc()])
        elif sort in ("price_asc", "price_desc"):
            order_clauses.append(
                price_subquery.asc() if sort == "price_asc" else price_subquery.desc()
            )
        else:
            order_clauses.append(
                {
                    "oldest": Product.created_at.asc(),
                    "name_asc": func.lower(Product.name).asc(),
                    "name_desc": func.lower(Product.name).desc(),
                }.get(sort or "newest", Product.created_at.desc())
            )

        order_clauses.append(Product.created_at.desc())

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
            .order_by(*order_clauses)
        )
        if organization_id is not None:
            stmt = stmt.where(Product.organization_id == organization_id)
        if organization_slug is not None:
            stmt = stmt.where(func.lower(Organization.slug) == organization_slug.lower())

        if billing_type == "one_time":
            stmt = stmt.where(Product.recurring_interval.is_(None))
        elif billing_type == "recurring":
            stmt = stmt.where(Product.recurring_interval.is_not(None))

        if free_only:
            free_price_exists = (
                select(ProductPrice.id)
                .where(
                    ProductPrice.product_id == Product.id,
                    ProductPrice.is_archived.is_(False),
                    ProductPrice.type == ProductPriceType.free,
                )
                .exists()
            )
            stmt = stmt.where(or_(free_price_exists, price_subquery == 0))
        else:
            if min_price is not None:
                stmt = stmt.where(price_subquery >= min_price)
            if max_price is not None:
                stmt = stmt.where(price_subquery <= max_price)

        if clean_query:
            pattern = f"%{clean_query}%"
            ts_query = func.websearch_to_tsquery("english", clean_query)
            conditions = [
                Product.name.ilike(pattern),
                Product.description.ilike(pattern),
                Organization.name.ilike(pattern),
                Organization.slug.ilike(pattern),
                search_vector.op("@@")(ts_query),
            ]
            if len(clean_query) >= 3:
                conditions.append(
                    func.similarity(func.lower(Product.name), clean_query.lower()) >= 0.2
                )
                conditions.append(
                    func.similarity(func.lower(Organization.name), clean_query.lower()) >= 0.25
                )
            stmt = stmt.where(or_(*conditions))
        return stmt


class MarketplaceSellerRepository(RepositoryBase[Organization]):
    model = Organization

    def get_active_statement(self, *, query: str | None = None) -> Select[Organization]:
        clean_query = query.strip() if query else ""
        stmt = (
            select(Organization)
            .where(
                Organization.deleted_at.is_(None),
                Organization.status == OrganizationStatus.ACTIVE,
            )
        )
        if clean_query:
            pattern = f"%{clean_query}%"
            conditions = [
                Organization.name.ilike(pattern),
                Organization.slug.ilike(pattern),
            ]
            if len(clean_query) >= 3:
                conditions.append(
                    func.similarity(func.lower(Organization.name), clean_query.lower()) >= 0.2
                )
            stmt = stmt.where(or_(*conditions)).order_by(
                func.similarity(func.lower(Organization.name), clean_query.lower()).desc(),
                Organization.created_at.desc(),
            )
        else:
            stmt = stmt.order_by(Organization.created_at.desc())
        return stmt
