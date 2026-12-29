from typing import Any
from uuid import UUID

from pgvector.sqlalchemy import Vector
from sqlalchemy import Index, String, UniqueConstraint, Uuid
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from repalis.kit.db.models import RecordModel

VECTOR_DIMENSIONS = 384


class VectorEntry(RecordModel):
    __tablename__ = "vector_entries"
    __table_args__ = (
        UniqueConstraint(
            "namespace",
            "entity_id",
            name="uq_vector_entries_namespace_entity",
        ),
        Index("ix_vector_entries_namespace", "namespace"),
    )

    namespace: Mapped[str] = mapped_column(String(64), nullable=False)
    entity_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    content_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    embedding: Mapped[list[float]] = mapped_column(
        Vector(VECTOR_DIMENSIONS), nullable=False
    )
    meta: Mapped[dict[str, Any]] = mapped_column(
        JSONB, nullable=False, default=dict
    )
