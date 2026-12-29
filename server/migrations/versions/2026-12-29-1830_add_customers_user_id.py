"""add user_id to customers

Revision ID: 9a4f2c8e11b7
Revises: d25c42fdef5a
Create Date: 2026-12-29 18:30:00.000000

"""

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision = "9a4f2c8e11b7"
down_revision = "d25c42fdef5a"
branch_labels: tuple[str] | None = None
depends_on: tuple[str] | None = None


def upgrade() -> None:
    op.add_column("customers", sa.Column("user_id", sa.Uuid(), nullable=True))
    with op.get_context().autocommit_block():
        op.create_index(
            "ix_customers_user_id",
            "customers",
            ["user_id"],
            postgresql_concurrently=True,
        )
    op.create_foreign_key(
        "fk_customers_user_id_users",
        "customers",
        "users",
        ["user_id"],
        ["id"],
        ondelete="set null",
    )


def downgrade() -> None:
    op.drop_constraint("fk_customers_user_id_users", "customers", type_="foreignkey")
    with op.get_context().autocommit_block():
        op.drop_index(
            "ix_customers_user_id",
            table_name="customers",
            postgresql_concurrently=True,
        )
    op.drop_column("customers", "user_id")
