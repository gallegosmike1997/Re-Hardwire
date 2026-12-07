"""Shared rate-limit hit storage.

The in-process rate limiter is per-instance and cannot enforce a limit
behind a load balancer. Hits now live in this shared table (see
app/rate_limit.py); rows older than the window are pruned opportunistically.

Revision ID: 0005_rate_limit_hits
Revises: 0004_revoked_tokens
Create Date: 2026-12-07
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0005_rate_limit_hits"
down_revision = "0004_revoked_tokens"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "rate_limit_hits",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("client_key", sa.String(length=100), nullable=False),
        sa.Column("route_prefix", sa.String(length=100), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )
    op.create_index("ix_rate_limit_hits_client_key", "rate_limit_hits", ["client_key"])
    op.create_index("ix_rate_limit_hits_created_at", "rate_limit_hits", ["created_at"])


def downgrade() -> None:
    op.drop_index("ix_rate_limit_hits_created_at", table_name="rate_limit_hits")
    op.drop_index("ix_rate_limit_hits_client_key", table_name="rate_limit_hits")
    op.drop_table("rate_limit_hits")
