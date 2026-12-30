"""reprise de lecture : position en secondes + épisode courant sur watch_history

Revision ID: c4f1a2b3d4e5
Revises: 1038191b739d
Create Date: 2026-12-28

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'c4f1a2b3d4e5'
down_revision = '1038191b739d'
branch_labels = None
depends_on = None


def upgrade():
    # Batch mode : SQLite ne sait pas altérer les contraintes en place.
    with op.batch_alter_table('watch_history') as batch_op:
        batch_op.add_column(
            sa.Column('position_seconds', sa.Float(), nullable=True, server_default='0'),
        )
        batch_op.add_column(
            sa.Column('episode_id', sa.Integer(), nullable=True),
        )
        batch_op.create_foreign_key(
            'fk_watch_history_episode_id',
            'episodes',
            ['episode_id'], ['id'],
        )


def downgrade():
    with op.batch_alter_table('watch_history') as batch_op:
        batch_op.drop_constraint('fk_watch_history_episode_id', type_='foreignkey')
        batch_op.drop_column('episode_id')
        batch_op.drop_column('position_seconds')
