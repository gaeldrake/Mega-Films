"""Données de test pour la base de données."""

import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from datetime import timedelta
from app.utils.dates import utcnow
from app import create_app
from app.extensions import db
from app.models import (
    User, Genre, Actor, Movie, Artist, Track,
    MusicGenre
)


def seed_all():
    """Insère toutes les données de test."""
    app = create_app('development')

    with app.app_context():
        print("🗑️  Nettoyage de la base...")
        db.drop_all()
        db.create_all()

        # ===== ADMIN =====
        print("👤 Création admin...")
        admin = User(
            username='admin',
            email='admin@gmail.com',
            is_admin=True,
            is_verified=True,
            plan='family'
        )
        admin.set_password('Admin123@')
        db.session.add(admin)

        # ===== USERS DE TEST =====
        print("👥 Création utilisateurs...")
        users_data = [
            ('jean_dupont', 'jean@tgmail.com', 'free'),
            ('marie_martin', 'marie@gmail.com', 'premium'),
            ('lucas_bernard', 'lucas@gmail.com', 'family'),
            ('sophie_durand', 'sophie@gmail.com', 'free'),
            ('thomas_petit', 'thomas@gmail.com', 'premium'),
        ]
        for username, email, plan in users_data:
            u = User(username=username, email=email, plan=plan, is_verified=True)
            u.set_password('Test1234!')
            if plan != 'free':
                u.subscription_ends_at = utcnow() + timedelta(days=30)
            db.session.add(u)

        # ===== GENRES FILMS =====
        print("🎭 Création genres films...")
        genres_data = [
            ('Action', 'action', 'fa-fist-raised'),
            ('Science-Fiction', 'sci-fi', 'fa-rocket'),
            ('Drame', 'drame', 'fa-theater-masks'),
            ('Comédie', 'comedie', 'fa-laugh'),
            ('Thriller', 'thriller', 'fa-skull'),
            ('Horreur', 'horreur', 'fa-ghost'),
            ('Animation', 'animation', 'fa-palette'),
            ('Aventure', 'aventure', 'fa-mountain'),
            ('Romance', 'romance', 'fa-heart'),
            ('Documentaire', 'documentaire', 'fa-video'),
            ('Fantastique', 'fantastique', 'fa-hat-wizard'),
            ('Crime', 'crime', 'fa-user-secret'),
        ]
        genres = {}
        for name, slug, icon in genres_data:
            g = Genre(name=name, slug=slug, icon=icon)
            db.session.add(g)
            genres[slug] = g

        # ===== ACTEURS =====
        print("🎬 Création acteurs...")
        actors_data = [
            'Timothée Chalamet', 'Zendaya', 'Cillian Murphy',
            'Robert Downey Jr.', 'Margot Robbie', 'Ryan Gosling',
            'Tom Cruise', 'Robert Pattinson', 'Keanu Reeves',
            'Leonardo DiCaprio', 'Austin Butler', 'Florence Pugh',
        ]
        actors = {}
        for name in actors_data:
            a = Actor(name=name)
            db.session.add(a)
            actors[name] = a

        db.session.flush()

        # ===== FILMS =====
        print("🎥 Création films...")
        movies_data = [
            {
                'title': 'Dune: Partie Deux', 'year': 2024, 'duration': 166,
                'director': 'Denis Villeneuve', 'rating': 8.8,
                'quality': '4K', 'access_type': 'premium',
                'content_type': 'movie', 'is_trending': True, 'is_featured': True,
                'description': "Paul Atreides s'unit aux Fremen pour mener la révolte contre ceux qui ont détruit sa famille.",
                'poster': 'https://picsum.photos/seed/dune2/400/600',
                'backdrop': 'https://picsum.photos/seed/dune2bg/1920/1080',
                'genres': ['sci-fi', 'aventure', 'drame'],
                'actors': ['Timothée Chalamet', 'Zendaya', 'Austin Butler', 'Florence Pugh'],
            },
            {
                'title': 'Oppenheimer', 'year': 2023, 'duration': 180,
                'director': 'Christopher Nolan', 'rating': 8.9,
                'quality': '4K', 'access_type': 'free',
                'content_type': 'movie', 'is_trending': True, 'is_featured': True,
                'description': "L'histoire de J. Robert Oppenheimer et la création de la bombe atomique.",
                'poster': 'https://picsum.photos/seed/oppen/400/600',
                'genres': ['drame'],
                'actors': ['Cillian Murphy', 'Robert Downey Jr.', 'Florence Pugh'],
            },
            {
                'title': 'Spider-Man: Across the Spider-Verse', 'year': 2023,
                'duration': 140, 'director': 'Joaquim Dos Santos', 'rating': 8.7,
                'quality': 'HD', 'access_type': 'free',
                'content_type': 'movie', 'is_trending': True,
                'description': 'Miles Morales voyage à travers le multivers.',
                'poster': 'https://picsum.photos/seed/spider/400/600',
                'genres': ['animation', 'action', 'aventure'],
            },
            {
                'title': 'The Batman', 'year': 2022, 'duration': 176,
                'director': 'Matt Reeves', 'rating': 7.8,
                'quality': '4K', 'access_type': 'premium',
                'content_type': 'movie', 'is_trending': True,
                'description': 'Batman découvre la corruption de Gotham City.',
                'poster': 'https://picsum.photos/seed/batman/400/600',
                'genres': ['action', 'crime', 'thriller'],
                'actors': ['Robert Pattinson'],
            },
            {
                'title': 'Top Gun: Maverick', 'year': 2022, 'duration': 131,
                'director': 'Joseph Kosinski', 'rating': 8.3,
                'quality': '4K', 'access_type': 'free',
                'content_type': 'movie', 'is_trending': True,
                'description': 'Pete Mitchell forme une nouvelle génération de pilotes.',
                'poster': 'https://picsum.photos/seed/topgun/400/600',
                'genres': ['action', 'drame'],
                'actors': ['Tom Cruise'],
            },
            {
                'title': 'Interstellar', 'year': 2014, 'duration': 169,
                'director': 'Christopher Nolan', 'rating': 8.7,
                'quality': '4K', 'access_type': 'free',
                'content_type': 'movie', 'is_trending': True, 'is_featured': True,
                'description': "Un groupe d'explorateurs voyage à travers un trou de ver.",
                'poster': 'https://picsum.photos/seed/inter/400/600',
                'genres': ['sci-fi', 'aventure', 'drame'],
                'actors': ['Leonardo DiCaprio'],
            },
            {
                'title': 'Gladiator II', 'year': 2024, 'duration': 148,
                'director': 'Ridley Scott', 'rating': 8.1,
                'quality': '4K', 'access_type': 'premium',
                'content_type': 'movie', 'is_trending': True,
                'description': 'La suite épique du film légendaire.',
                'poster': 'https://picsum.photos/seed/glad2/400/600',
                'genres': ['action', 'drame'],
            },
            {
                'title': 'Joker: Folie à Deux', 'year': 2024, 'duration': 138,
                'director': 'Todd Phillips', 'rating': 7.5,
                'quality': 'HD', 'access_type': 'premium',
                'content_type': 'movie',
                'description': "Arthur Fleck rencontre l'amour à Arkham.",
                'poster': 'https://picsum.photos/seed/joker2/400/600',
                'genres': ['thriller', 'drame', 'crime'],
            },
            {
                'title': 'Avatar: La Voie de l\'Eau', 'year': 2022, 'duration': 192,
                'director': 'James Cameron', 'rating': 7.6,
                'quality': '4K', 'access_type': 'free',
                'content_type': 'movie', 'is_featured': True,
                'description': 'Jake Sully et Neytiri protègent leur famille.',
                'poster': 'https://picsum.photos/seed/avatar2/400/600',
                'genres': ['sci-fi', 'aventure', 'fantastique'],
            },
            {
                'title': 'John Wick 4', 'year': 2023, 'duration': 169,
                'director': 'Chad Stahelski', 'rating': 7.7,
                'quality': 'HD', 'access_type': 'free',
                'content_type': 'movie', 'is_trending': True,
                'description': 'John Wick découvre un moyen de vaincre la Grande Table.',
                'poster': 'https://picsum.photos/seed/wick4/400/600',
                'genres': ['action', 'thriller'],
                'actors': ['Keanu Reeves'],
            },
            {
                'title': 'Barbie', 'year': 2023, 'duration': 114,
                'director': 'Greta Gerwig', 'rating': 7.0,
                'quality': 'HD', 'access_type': 'free',
                'content_type': 'movie',
                'description': 'Barbie et Ken quittent Barbie Land.',
                'poster': 'https://picsum.photos/seed/barbie/400/600',
                'genres': ['comedie', 'aventure'],
                'actors': ['Margot Robbie', 'Ryan Gosling'],
            },
            {
                'title': 'Killers of the Flower Moon', 'year': 2023, 'duration': 206,
                'director': 'Martin Scorsese', 'rating': 8.0,
                'quality': '4K', 'access_type': 'premium',
                'content_type': 'movie',
                'description': 'Les meurtres des Osage dans les années 1920.',
                'poster': 'https://picsum.photos/seed/killers/400/600',
                'genres': ['drame', 'crime'],
                'actors': ['Leonardo DiCaprio'],
            },
        ]

        for mdata in movies_data:
            movie_genres_list = mdata.pop('genres', [])
            movie_actors_list = mdata.pop('actors', [])
            m = Movie(**mdata, views_count=__import__('random').randint(1000, 500000))
            for gs in movie_genres_list:
                if gs in genres:
                    m.genres.append(genres[gs])
            for an in movie_actors_list:
                if an in actors:
                    m.actors.append(actors[an])
            db.session.add(m)

        # ===== GENRES MUSIQUE =====
        print("🎵 Création genres musique...")
        music_genres_data = ['Pop', 'Rock', 'Hip-Hop', 'R&B', 'Électro', 'Jazz', 'Classique', 'Reggae', 'Latin']
        m_genres = {}
        for name in music_genres_data:
            from slugify import slugify
            mg = MusicGenre(name=name, slug=slugify(name))
            db.session.add(mg)
            m_genres[name] = mg

        # ===== ARTISTES =====
        print("🎤 Création artistes...")
        artists_music = [
            ('The Weeknd', True, 85000000),
            ('Miley Cyrus', True, 62000000),
            ('Harry Styles', True, 70000000),
            ('Taylor Swift', True, 95000000),
            ('Dua Lipa', True, 68000000),
            ('Queen', True, 45000000),
            ('Ed Sheeran', True, 80000000),
            ('Doja Cat', True, 55000000),
            ('Olivia Rodrigo', True, 50000000),
        ]
        artists_obj = {}
        for name, verified, listeners in artists_music:
            art = Artist(name=name, verified=verified, monthly_listeners=listeners)
            db.session.add(art)
            artists_obj[name] = art

        db.session.flush()

        # ===== TRACKS =====
        print("🎶 Création pistes...")
        tracks_data = [
            {'title': 'Blinding Lights', 'artist': 'The Weeknd', 'duration': 200, 'access_type': 'free', 'is_trending': True, 'cover': 'https://picsum.photos/seed/music1/400/400', 'play_count': 3500000},
            {'title': 'Flowers', 'artist': 'Miley Cyrus', 'duration': 201, 'access_type': 'free', 'is_trending': True, 'cover': 'https://picsum.photos/seed/music2/400/400', 'play_count': 2800000},
            {'title': 'As It Was', 'artist': 'Harry Styles', 'duration': 167, 'access_type': 'free', 'is_trending': True, 'cover': 'https://picsum.photos/seed/music3/400/400', 'play_count': 3200000},
            {'title': 'Cruel Summer', 'artist': 'Taylor Swift', 'duration': 178, 'access_type': 'premium', 'is_trending': True, 'cover': 'https://picsum.photos/seed/music4/400/400', 'play_count': 2500000},
            {'title': 'Starboy', 'artist': 'The Weeknd', 'duration': 230, 'access_type': 'free', 'cover': 'https://picsum.photos/seed/music5/400/400', 'play_count': 2900000},
            {'title': 'Levitating', 'artist': 'Dua Lipa', 'duration': 203, 'access_type': 'premium', 'is_trending': True, 'cover': 'https://picsum.photos/seed/music6/400/400', 'play_count': 2100000},
            {'title': 'Bohemian Rhapsody', 'artist': 'Queen', 'duration': 355, 'access_type': 'free', 'cover': 'https://picsum.photos/seed/music7/400/400', 'play_count': 5000000},
            {'title': 'Shape of You', 'artist': 'Ed Sheeran', 'duration': 233, 'access_type': 'free', 'cover': 'https://picsum.photos/seed/music8/400/400', 'play_count': 4200000},
            {'title': 'Paint The Town Red', 'artist': 'Doja Cat', 'duration': 231, 'access_type': 'premium', 'cover': 'https://picsum.photos/seed/music9/400/400', 'play_count': 1800000},
            {'title': 'Vampire', 'artist': 'Olivia Rodrigo', 'duration': 219, 'access_type': 'premium', 'is_trending': True, 'cover': 'https://picsum.photos/seed/music10/400/400', 'play_count': 1500000},
        ]

        for tdata in tracks_data:
            artist_name = tdata.pop('artist')
            t = Track(**tdata, artist_id=artists_obj[artist_name].id)
            db.session.add(t)

        db.session.commit()
        print("✅ Seed terminé avec succès !")
        print(f"   📊 {Movie.query.count()} films")
        print(f"   🎵 {Track.query.count()} pistes")
        print(f"   👤 {User.query.count()} utilisateurs")
        print("   🔐 Admin: admin@gmail.com / Admin123@ (seed dev uniquement)")


if __name__ == '__main__':
    seed_all()
