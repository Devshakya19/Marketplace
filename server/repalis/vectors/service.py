import asyncio
import hashlib
from typing import Any
from uuid import UUID

import structlog
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import joinedload, selectinload

from repalis.kit.visibility import Visibility
from repalis.models import Organization, Product, VectorEntry
from repalis.models.organization import OrganizationStatus
from repalis.postgres import AsyncReadSession, AsyncSession

log = structlog.get_logger()

DEFAULT_MODEL_NAME = "BAAI/bge-small-en-v1.5"
PRODUCTS_NAMESPACE = "products"


class VectorService:
    def __init__(self, model_name: str = DEFAULT_MODEL_NAME) -> None:
        self._model_name = model_name
        self._embedder: Any = None
        self._load_lock = asyncio.Lock()

    async def _get_embedder(self) -> Any | None:
        if self._embedder is not None:
            return self._embedder
        async with self._load_lock:
            if self._embedder is not None:
                return self._embedder
            try:
                from fastembed import TextEmbedding

                self._embedder = await asyncio.to_thread(
                    TextEmbedding, model_name=self._model_name
                )
            except Exception as exc:
                log.warning(
                    "vectors.embedder_unavailable",
                    model=self._model_name,
                    error=str(exc),
                )
                return None
            return self._embedder

    async def embed_text(self, text: str) -> list[float] | None:
        clean = text.strip()
        if not clean:
            return None
        embedder = await self._get_embedder()
        if embedder is None:
            return None

        def _run() -> list[float]:
            vectors = list(embedder.embed([clean]))
            return [float(x) for x in vectors[0].tolist()]

        try:
            return await asyncio.to_thread(_run)
        except Exception as exc:
            log.warning("vectors.embed_failed", error=str(exc))
            return None

    async def embed_query(self, query: str) -> list[float] | None:
        clean = query.strip()
        if len(clean) < 2:
            return None
        return await self.embed_text(f"query: {clean}")

    @staticmethod
    def build_product_document(product: Product) -> str:
        parts = [product.name]
        if product.description:
            parts.append(product.description)
        if product.organization and product.organization.name:
            parts.append(f"Seller: {product.organization.name}")
        for pb in getattr(product, "product_benefits", []) or []:
            benefit = getattr(pb, "benefit", None)
            if benefit and getattr(benefit, "description", None):
                parts.append(benefit.description)
        return "\n".join(p.strip() for p in parts if p and p.strip())

    async def upsert_entry(
        self,
        session: AsyncSession,
        *,
        namespace: str,
        entity_id: UUID,
        text: str,
        meta: dict[str, Any] | None = None,
    ) -> bool:
        clean = text.strip()
        if not clean:
            return False

        content_hash = hashlib.sha256(clean.encode("utf-8")).hexdigest()
        existing_hash = (
            await session.execute(
                select(VectorEntry.content_hash).where(
                    VectorEntry.namespace == namespace,
                    VectorEntry.entity_id == entity_id,
                    VectorEntry.deleted_at.is_(None),
                )
            )
        ).scalar_one_or_none()
        if existing_hash == content_hash:
            return False

        embedding = await self.embed_text(clean)
        if embedding is None:
            return False

        stmt = (
            pg_insert(VectorEntry)
            .values(
                namespace=namespace,
                entity_id=entity_id,
                content_hash=content_hash,
                embedding=embedding,
                meta=meta or {},
                deleted_at=None,
            )
            .on_conflict_do_update(
                constraint="uq_vector_entries_namespace_entity",
                set_={
                    "content_hash": content_hash,
                    "embedding": embedding,
                    "meta": meta or {},
                    "deleted_at": None,
                },
            )
        )
        await session.execute(stmt)
        return True

    async def index_product(self, session: AsyncSession, product_id: UUID) -> bool:
        stmt = (
            select(Product)
            .join(Organization, Product.organization_id == Organization.id)
            .where(
                Product.id == product_id,
                Product.deleted_at.is_(None),
                Product.is_archived.is_(False),
                Product.visibility == Visibility.public,
                Organization.deleted_at.is_(None),
                Organization.status == OrganizationStatus.ACTIVE,
            )
            .options(
                joinedload(Product.organization),
                selectinload(Product.product_benefits),
            )
        )
        product = (await session.execute(stmt)).scalar_one_or_none()
        if product is None:
            return False

        doc = self.build_product_document(product)
        return await self.upsert_entry(
            session,
            namespace=PRODUCTS_NAMESPACE,
            entity_id=product.id,
            text=doc,
            meta={"organization_id": str(product.organization_id)},
        )

    async def backfill_products(self, session: AsyncSession) -> int:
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
                selectinload(Product.product_benefits),
            )
        )
        products = (await session.execute(stmt)).scalars().all()
        indexed = 0
        for product in products:
            doc = self.build_product_document(product)
            changed = await self.upsert_entry(
                session,
                namespace=PRODUCTS_NAMESPACE,
                entity_id=product.id,
                text=doc,
                meta={"organization_id": str(product.organization_id)},
            )
            if changed:
                indexed += 1
        return indexed

    async def search_similar(
        self,
        session: AsyncReadSession,
        *,
        namespace: str,
        query: str,
        limit: int = 10,
        min_similarity: float = 0.35,
    ) -> list[tuple[UUID, float, dict[str, Any]]]:
        embedding = await self.embed_query(query)
        if embedding is None:
            return []

        similarity = 1 - VectorEntry.embedding.cosine_distance(embedding)
        stmt = (
            select(VectorEntry.entity_id, similarity, VectorEntry.meta)
            .where(
                VectorEntry.namespace == namespace,
                VectorEntry.deleted_at.is_(None),
                similarity >= min_similarity,
            )
            .order_by(similarity.desc())
            .limit(limit)
        )
        rows = (await session.execute(stmt)).all()
        return [(row[0], float(row[1]), dict(row[2] or {})) for row in rows]


vector_service = VectorService()
