"""Intégration TMDB : lien (tmdb_id, tmdb_media_type) sur les films.

Ajout nullable uniquement — aucune donnée existante n'est modifiée.
Le couple (tmdb_id, tmdb_media_type) est unique : les identifiants TMDB
film et série vivent dans des namespaces distincts.
"""
from alembic import op
import sqlalchemy as sa

revision = 'e7f8a9b0c1d2'
down_revision = 'd5a6b7c8e9f0'
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table('movies') as batch_op:
        batch_op.add_column(sa.Column('tmdb_id', sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column('tmdb_media_type', sa.String(length=10), nullable=True))
        batch_op.add_column(sa.Column('tmdb_last_synced_at', sa.DateTime(), nullable=True))
        batch_op.create_unique_constraint(
            'uq_movies_tmdb', ['tmdb_id', 'tmdb_media_type']
        )
        batch_op.create_index('ix_movies_tmdb_id', ['tmdb_id'])


def downgrade():
    with op.batch_alter_table('movies') as batch_op:
        batch_op.drop_index('ix_movies_tmdb_id')
        batch_op.drop_constraint('uq_movies_tmdb', type_='unique')
        batch_op.drop_column('tmdb_last_synced_at')
        batch_op.drop_column('tmdb_media_type')
        batch_op.drop_column('tmdb_id')
