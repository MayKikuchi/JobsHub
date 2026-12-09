"""multiple resumes per user with a default

Revision ID: bbfe0317de0f
Revises: d45267d7e78b
Create Date: 2026-12-08 22:15:25.720180

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "bbfe0317de0f"
down_revision: str | Sequence[str] | None = "d45267d7e78b"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    op.drop_constraint("master_resume_user_id_key", "master_resume", type_="unique")
    op.create_index("ix_master_resume_user_id", "master_resume", ["user_id"])
    op.add_column(
        "master_resume",
        sa.Column("name", sa.String(length=100), server_default="My resume", nullable=False),
    )
    op.add_column(
        "master_resume",
        sa.Column("is_default", sa.Boolean(), server_default=sa.false(), nullable=False),
    )
    op.add_column(
        "master_resume",
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
    )
    # Until now each user had exactly one resume, so it becomes their default.
    op.execute("UPDATE master_resume SET is_default = true")
    op.create_index(
        "master_resume_one_default_per_user",
        "master_resume",
        ["user_id"],
        unique=True,
        postgresql_where=sa.text("is_default"),
    )


def downgrade() -> None:
    """Downgrade schema. Keeps only each user's default resume."""
    op.execute("DELETE FROM master_resume WHERE NOT is_default")
    op.drop_index("master_resume_one_default_per_user", table_name="master_resume")
    op.drop_column("master_resume", "created_at")
    op.drop_column("master_resume", "is_default")
    op.drop_column("master_resume", "name")
    op.drop_index("ix_master_resume_user_id", table_name="master_resume")
    op.create_unique_constraint("master_resume_user_id_key", "master_resume", ["user_id"])
