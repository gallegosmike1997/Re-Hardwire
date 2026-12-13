"""Row-level security on subject-scoped tables (review package issue 8).

Defense in depth on top of the app-layer ``WHERE subject_id`` filters: the
policies match rows only when the ``app.subject_id`` GUC equals the row's
subject, so a query that forgets its filter returns nothing instead of
another subject's data. The app pins the GUC per transaction through
``app.core.storage.rls.set_subject_scope``.

Scope of this migration:

* ``profiles`` and ``history_entries`` — full RLS (SELECT/INSERT/UPDATE/
  DELETE all subject-scoped). These hold the encrypted health-adjacent data.
* ``audit_events`` — inserts stay permissive (auth endpoints write audit
  rows before any session exists) while SELECT is subject-scoped; UPDATE and
  DELETE have no policy, so the audit log is append-only at the database
  level.

Deliberately NOT covered: ``users`` (identity resolution happens before the
subject is verified), ``refresh_tokens`` (rotation looks rows up by token
hash in a pre-auth flow), and the shared operational tables
``revoked_tokens``, ``rate_limit_hits``, ``abuse_records`` (written by the
rate limiter keyed on client IP). Forcing RLS also applies to the table
owner, so future schema/data migrations touching these tables must set the
GUC or use a BYPASSRLS maintenance role.

Revision ID: 0007_rls_policies
Revises: 0006_password_auth
Create Date: 2026-12-07
"""
from alembic import op

revision = "0007_rls_policies"
down_revision = "0006_password_auth"
branch_labels = None
depends_on = None

#: The GUC the application pins per transaction (storage/rls.py).
_SCOPE = "current_setting('app.subject_id', true)::uuid"

#: Fully isolated tables: one all-commands policy per table.
_FULL_TABLES = ("profiles", "history_entries")


def _is_postgresql() -> bool:
    return op.get_bind().dialect.name == "postgresql"


def upgrade() -> None:
    if not _is_postgresql():
        # SQLite (development/tests) has no row-level security; the app-layer
        # filters remain the only enforcement there.
        return

    for table in _FULL_TABLES:
        op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
        op.execute(f"ALTER TABLE {table} FORCE ROW LEVEL SECURITY")
        op.execute(
            f"CREATE POLICY subject_isolation_{table} ON {table} "
            f"USING (subject_id = {_SCOPE}) WITH CHECK (subject_id = {_SCOPE})"
        )

    op.execute("ALTER TABLE audit_events ENABLE ROW LEVEL SECURITY")
    op.execute("ALTER TABLE audit_events FORCE ROW LEVEL SECURITY")
    op.execute("CREATE POLICY audit_insert_any ON audit_events FOR INSERT WITH CHECK (true)")
    op.execute(
        f"CREATE POLICY audit_subject_read ON audit_events FOR SELECT "
        f"USING (subject_id = {_SCOPE})"
    )


def downgrade() -> None:
    if not _is_postgresql():
        return

    op.execute("DROP POLICY IF EXISTS audit_subject_read ON audit_events")
    op.execute("DROP POLICY IF EXISTS audit_insert_any ON audit_events")
    op.execute("ALTER TABLE audit_events NO FORCE ROW LEVEL SECURITY")
    op.execute("ALTER TABLE audit_events DISABLE ROW LEVEL SECURITY")

    for table in _FULL_TABLES:
        op.execute(f"DROP POLICY IF EXISTS subject_isolation_{table} ON {table}")
        op.execute(f"ALTER TABLE {table} NO FORCE ROW LEVEL SECURITY")
        op.execute(f"ALTER TABLE {table} DISABLE ROW LEVEL SECURITY")
