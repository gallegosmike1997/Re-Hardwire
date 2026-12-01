"""Add permissions_enc to profiles.

Encrypted JSON list of capability permissions, migrating the per-user
profile store from JSON files onto the relational schema.

Revision ID: 0003_profile_permissions
Revises: 0002_mfa_fields
Create Date: 2025-01-01
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0003_profile_permissions"
down_revision = "0002_mfa_fields"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("profiles") as batch:
        batch.add_column(sa.Column("permissions_enc", sa.Text(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("profiles") as batch:
        batch.drop_column("profiles", "permissions_enc")
