"""Email/password authentication columns on users.

Adds the password credential (scrypt hash plus rotation timestamp) and the
login-lockout counters used by POST /api/auth/login with
login_method=email_password. password_hash stays NULL for anonymous and
OIDC-only identities; login for those accounts is refused.

Revision ID: 0006_password_auth
Revises: 0005_rate_limit_hits
Create Date: 2026-12-07
"""
from alembic import op
import sqlalchemy as sa

revision = "0006_password_auth"
down_revision = "0005_rate_limit_hits"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("password_hash", sa.String(length=255), nullable=True))
    op.add_column("users", sa.Column("password_updated_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column(
        "users",
        sa.Column(
            "failed_login_count",
            sa.Integer(),
            nullable=False,
            server_default=sa.text("0"),
        ),
    )
    op.add_column("users", sa.Column("locked_until", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "locked_until")
    op.drop_column("users", "failed_login_count")
    op.drop_column("users", "password_updated_at")
    op.drop_column("users", "password_hash")
