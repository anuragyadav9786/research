"""Store each scheme's latest yearly fee (expense ratio) from AMFI

Revision ID: d7a2e9b4c1f0
Revises: c3f5a8d1e6b2
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "d7a2e9b4c1f0"
down_revision: Union[str, Sequence[str], None] = "c3f5a8d1e6b2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "scheme_expense_ratios",
        sa.Column("scheme_id", sa.Integer(), sa.ForeignKey("schemes.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("as_of_date", sa.Date(), nullable=False),
        *[
            sa.Column(f"{plan}_{part}", sa.Float(), nullable=(plan == "regular"))
            for plan in ("direct", "regular")
            for part in ("base", "brokerage", "transaction", "levies", "total")
        ],
    )
    # Supabase exposes public tables over its REST API unless row security is on.
    op.execute("ALTER TABLE scheme_expense_ratios ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_table("scheme_expense_ratios")
