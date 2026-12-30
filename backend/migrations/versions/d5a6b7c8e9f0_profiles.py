"""Profils de visionnage : table profiles, profile_id sur watchlist/watch_history.

Chaque utilisateur existant reçoit un profil par défaut (nom = username) et
toutes ses lignes de watchlist / d'historique lui sont réaffectées — aucune
donnée n'est perdue. Les contraintes d'unicité de la watchlist passent du
périmètre utilisateur au périmètre profil.
"""
from alembic import op
import sqlalchemy as sa

revision = 'd5a6b7c8e9f0'
down_revision = 'c4f1a2b3d4e5'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'profiles',
        sa.Column('id', sa.Integer, primary_key=True),
        sa.Column('user_id', sa.Integer, sa.ForeignKey('users.id'), nullable=False),
        sa.Column('name', sa.String(length=60), nullable=False),
        sa.Column('avatar', sa.String(length=255), nullable=True, server_default='🙂'),
        sa.Column('is_kid', sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column('is_default', sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column('created_at', sa.DateTime, nullable=True),
    )
    op.create_index('ix_profiles_user_id', 'profiles', ['user_id'])

    # watchlist : nouvelle colonne + unicités scopées profil
    with op.batch_alter_table('watchlist') as batch_op:
        batch_op.add_column(sa.Column('profile_id', sa.Integer, nullable=True))
        batch_op.create_foreign_key('fk_watchlist_profile_id', 'profiles', ['profile_id'], ['id'])
        batch_op.drop_constraint('unique_user_movie', type_='unique')
        batch_op.drop_constraint('unique_user_track', type_='unique')
        batch_op.create_unique_constraint('unique_profile_movie', ['profile_id', 'movie_id'])
        batch_op.create_unique_constraint('unique_profile_track', ['profile_id', 'track_id'])

    # watch_history : nouvelle colonne
    with op.batch_alter_table('watch_history') as batch_op:
        batch_op.add_column(sa.Column('profile_id', sa.Integer, nullable=True))
        batch_op.create_foreign_key('fk_watch_history_profile_id', 'profiles', ['profile_id'], ['id'])

    # Réaffectation : un profil par défaut par utilisateur existant.
    bind = op.get_bind()
    users = bind.execute(sa.text('SELECT id, username FROM users')).fetchall()
    for user_id, username in users:
        bind.execute(
            sa.text(
                "INSERT INTO profiles (user_id, name, avatar, is_kid, is_default, created_at) "
                "VALUES (:user_id, :name, '🙂', 0, 1, datetime('now'))"
            ),
            {'user_id': user_id, 'name': username},
        )
        profile_id = bind.execute(
            sa.text('SELECT id FROM profiles WHERE user_id = :user_id AND is_default = 1'),
            {'user_id': user_id},
        ).scalar()
        bind.execute(
            sa.text('UPDATE watchlist SET profile_id = :pid WHERE user_id = :uid'),
            {'pid': profile_id, 'uid': user_id},
        )
        bind.execute(
            sa.text('UPDATE watch_history SET profile_id = :pid WHERE user_id = :uid'),
            {'pid': profile_id, 'uid': user_id},
        )

    # Toutes les lignes sont réaffectées : colonne non nullable.
    with op.batch_alter_table('watchlist') as batch_op:
        batch_op.alter_column('profile_id', existing_type=sa.Integer, nullable=False)
    with op.batch_alter_table('watch_history') as batch_op:
        batch_op.alter_column('profile_id', existing_type=sa.Integer, nullable=False)


def downgrade():
    with op.batch_alter_table('watch_history') as batch_op:
        batch_op.drop_constraint('fk_watch_history_profile_id', type_='foreignkey')
        batch_op.drop_column('profile_id')

    with op.batch_alter_table('watchlist') as batch_op:
        batch_op.drop_constraint('unique_profile_movie', type_='unique')
        batch_op.drop_constraint('unique_profile_track', type_='unique')
        batch_op.drop_constraint('fk_watchlist_profile_id', type_='foreignkey')
        batch_op.drop_column('profile_id')
        batch_op.create_unique_constraint('unique_user_movie', ['user_id', 'movie_id'])
        batch_op.create_unique_constraint('unique_user_track', ['user_id', 'track_id'])

    op.drop_index('ix_profiles_user_id', table_name='profiles')
    op.drop_table('profiles')
