"""Store AMFI's fund and benchmark returns per scheme

Revision ID: c3f5a8d1e6b2
Revises: b7c1e4a9d2f3
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "c3f5a8d1e6b2"
down_revision: Union[str, Sequence[str], None] = "b7c1e4a9d2f3"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "scheme_benchmark_returns",
        sa.Column("scheme_id", sa.Integer(), sa.ForeignKey("schemes.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("as_of_date", sa.Date(), nullable=False),
        sa.Column("benchmark_name", sa.String(255), nullable=False),
        *[
            sa.Column(f"{who}_{years}y", sa.Float(), nullable=True)
            for who in ("fund", "benchmark")
            for years in (1, 3, 5, 10)
        ],
    )
    # Supabase exposes public tables over its REST API unless row security is on.
    op.execute("ALTER TABLE scheme_benchmark_returns ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_table("scheme_benchmark_returns")
