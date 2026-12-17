import os
from datetime import timedelta

class Config:
    # ========================================
    # INFORMATIONS GÉNÉRALES
    # ========================================
    APP_NAME = "KGC-WEATHER"
    COMPANY = "KGC Technologies"
    VERSION = "2.0.0"
    YEAR = 2026

    # Localisation par défaut
    FALLBACK_CITY = "Goma"
    FALLBACK_LAT = -1.6585
    FALLBACK_LON = 29.2203

    CONTACT_EMAIL = "ckokwo@gmail.com"

    # ========================================
    # SÉCURITÉ
    # ========================================
    SECRET_KEY = os.environ.get('SECRET_KEY') or 'kgc-weather-v2-secret-key-change-in-production-2026'
    SESSION_TYPE = 'filesystem'
    PERMANENT_SESSION_LIFETIME = timedelta(hours=24)

    # Configuration des cookies de session
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SECURE = False  # Mettre True en production avec HTTPS
    SESSION_COOKIE_SAMESITE = 'Strict'

    # ========================================
    # ADMINISTRATION
    # ========================================
    ADMIN_USERNAME = os.environ.get('ADMIN_USERNAME') or 'kgc-admin'
    ADMIN_PASSWORD = os.environ.get('ADMIN_PASSWORD') or 'kgc-secure-local'
    ADMIN_URL = os.environ.get('ADMIN_URL') or '/kgc-secure-admin-2026'

    # Sécurité admin
    MAX_LOGIN_ATTEMPTS = 5                # Nombre de tentatives avant bannissement temporaire
    BAN_DURATION_MINUTES = 15             # Durée du bannissement temporaire
    PERMANENT_BAN_THRESHOLD = 15          # Nombre total d'échecs avant bannissement permanent
    ADMIN_NOTIFICATION_ENABLED = True     # Activer les notifications de tentative suspecte

    # ========================================
    # ANTI‑SCRAPING (NOUVEAU)
    # ========================================
    SCRAPING_MAX_REQUESTS = 60            # Nombre max de requêtes par IP
    SCRAPING_WINDOW_SECONDS = 60          # Fenêtre de temps (secondes)
    SCRAPING_BAN_DURATION_MINUTES = 60    # Bannissement temporaire pour scraping (1h)

    # ========================================
    # RATE LIMITING
    # ========================================
    RATELIMIT_STORAGE_URI = "memory://"
    RATELIMIT_STRATEGY = "fixed-window"

    # ========================================
    # BASE DE DONNÉES
    # ========================================
    SQLALCHEMY_DATABASE_URI = os.environ.get('DATABASE_URL') or 'sqlite:///kgc_weather.db'
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    DB_PATH = os.environ.get('DB_PATH') or 'kgc_weather.db'

    # ========================================
    # APIs EXTERNES
    # ========================================
    OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
    GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search"
    IP_GEOLOCATION_URL = "http://ip-api.com/json/"

    # Timeouts et retries
    API_TIMEOUT = 30
    API_RETRY_ATTEMPTS = 3
    API_MAX_RETRIES = 3

    # ========================================
    # CACHE
    # ========================================
    CACHE_TYPE = "simple"
    CACHE_DEFAULT_TIMEOUT = 300
    WEATHER_CACHE_TTL = 900  # 15 minutes

    # ========================================
    # NOTIFICATIONS PUSH (VAPID)
    # ========================================
    VAPID_PRIVATE_KEY = os.environ.get('VAPID_PRIVATE_KEY') or None
    VAPID_PUBLIC_KEY = os.environ.get('VAPID_PUBLIC_KEY') or None

    # ========================================
    # LOGGING
    # ========================================
    LOG_LEVEL = "INFO"
    LOG_FILE = "kgc_weather.log"


class ProductionConfig(Config):
    DEBUG = False
    TESTING = False
    LOG_LEVEL = "WARNING"
    SESSION_COOKIE_SECURE = True  # HTTPS obligatoire


class DevelopmentConfig(Config):
    DEBUG = True
    TESTING = True
    LOG_LEVEL = "DEBUG"
    SESSION_COOKIE_SECURE = False


config = {
    'development': DevelopmentConfig,
    'production': ProductionConfig,
    'default': DevelopmentConfig
}