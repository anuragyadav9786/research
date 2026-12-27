"""Store each scheme's official benchmark name; fix TRI indices typed as PRICE

Revision ID: b7c1e4a9d2f3
Revises: 2067640c39ae
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "b7c1e4a9d2f3"
down_revision: Union[str, Sequence[str], None] = "2067640c39ae"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("schemes", sa.Column("official_benchmark_name", sa.String(255), nullable=True))
    # Names spelled "... Total Return Index" were stored as PRICE, which
    # stopped the TRI data source from ever fetching them.
    op.execute(
        "UPDATE benchmarks SET benchmark_type = 'TRI' "
        "WHERE benchmark_type = 'PRICE' AND lower(name) LIKE '%total return%'"
    )


def downgrade() -> None:
    op.drop_column("schemes", "official_benchmark_name")
