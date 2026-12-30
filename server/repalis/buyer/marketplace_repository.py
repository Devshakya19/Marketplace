from typing import Literal
from typing import Any
from uuid import UUID

from sqlalchemy import ColumnElement, Select, and_, case, func, literal, or_, select
from sqlalchemy.orm import joinedload, selectinload, undefer

from repalis.kit.repository import RepositoryBase
from repalis.kit.visibility import Visibility
from repalis.models import Organization, Product, VectorEntry
from repalis.models.organization import OrganizationStatus
from repalis.models.product_price import ProductPriceFixed


class MarketplaceProductRepository(RepositoryBase[Product]):
    model = Product

    def get_public_statement(
        self,
        *,
        query: str | None = None,
        query_embedding: list[float] | None = None,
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

        semantic_sim = (
            case(
                (
                    VectorEntry.id.is_not(None),
                    1 - VectorEntry.embedding.cosine_distance(query_embedding),
                ),
                else_=literal(0.0),
            )
            if query_embedding is not None
            else literal(0.0)
        )

        order_clauses: list[Any] = []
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
            order_clauses.extend(
                [
                    exact_boost.desc(),
                    ts_rank.desc(),
                    trgm_sim.desc(),
                    semantic_sim.desc(),
                ]
            )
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
        )
        if query_embedding is not None:
            stmt = stmt.outerjoin(
                VectorEntry,
                and_(
                    VectorEntry.entity_id == Product.id,
                    VectorEntry.namespace == "products",
                    VectorEntry.deleted_at.is_(None),
                ),
            )
        stmt = (
            stmt.where(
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
            stmt = stmt.where(price_subquery == 0)
        else:
            if min_price is not None:
                stmt = stmt.where(price_subquery >= min_price)
            if max_price is not None:
                stmt = stmt.where(price_subquery <= max_price)

        if clean_query:
            pattern = f"%{clean_query}%"
            ts_query = func.websearch_to_tsquery("english", clean_query)
            conditions: list[ColumnElement[bool]] = [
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
            if query_embedding is not None:
                conditions.append(
                    and_(
                        VectorEntry.id.is_not(None),
                        (1 - VectorEntry.embedding.cosine_distance(query_embedding))
                        >= 0.58,
                    )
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
            conditions: list[ColumnElement[bool]] = [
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
