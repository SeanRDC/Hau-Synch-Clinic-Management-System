# Adds what the revised medical record forms ask for: the employee details of FM-SSA-MDS-8018
# and the baseline examination of both forms (8008 for learners, 8018 for employees).

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '0009'
down_revision: Union[str, None] = '0008'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

NEW_COLUMNS = ('civil_status', 'nationality', 'religion', 'nature_of_work', 'medical_exam')


def upgrade() -> None:
    # Plain ADD COLUMN: a batch would rebuild patients, which SQLite refuses while visits point at it.
    op.add_column('patients', sa.Column('civil_status', sa.String(length=30), nullable=True))
    op.add_column('patients', sa.Column('nationality', sa.String(length=60), nullable=True))
    op.add_column('patients', sa.Column('religion', sa.String(length=60), nullable=True))
    op.add_column('patients', sa.Column('nature_of_work', sa.String(length=120), nullable=True))
    op.add_column('patients', sa.Column('medical_exam', sa.JSON(), nullable=True))


def downgrade() -> None:
    for name in reversed(NEW_COLUMNS):
        op.drop_column('patients', name)
