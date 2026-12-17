# -*- coding: utf-8 -*-
"""
KGC-WEATHER v2.0 - Application Principale Flask
Sécurité renforcée, performances optimisées, conseils enrichis
"""

from flask import Flask, render_template, request, jsonify, session, redirect, abort, make_response, send_from_directory
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from functools import wraps
import os
import sys
import uuid
import logging
import requests
from datetime import datetime, timedelta
import random
import time
import json
import hashlib

from config import Config
from utils import (
    retry_on_failure, safe_api_call, format_temperature,
    get_weather_icon, calculate_insights, sanitize_input, logger,
    EnhancedPrecipitationAnalyzerV2, HourlyForecast,
    get_clothing_advice, get_activity_recommendations, generate_health_alerts,
    get_contextual_advice, get_hourly_summary, get_period_of_day,
    check_ip_banned, log_admin_attempt, unban_ip, get_banned_ips_list,
    is_safe_ip, log_admin_action, check_scraping
)
from database import db

app = Flask(__name__)
app.config.from_object(Config)
app.secret_key = Config.SECRET_KEY

limiter = Limiter(
    app=app,
    key_func=get_remote_address,
    default_limits=["200 per day", "50 per hour"],
    storage_uri=Config.RATELIMIT_STORAGE_URI
)

# ========================================
# MIDDLEWARE DE SÉCURITÉ GLOBAL
# ========================================
@app.before_request
def security_middleware():
    """Vérifications de sécurité avant chaque requête."""
    ip = get_client_ip()
    
    # Anti‑scraping : bannir temporairement les IP trop actives
    if check_scraping(ip, max_requests=60, window_seconds=60):
        db.ban_ip(ip, "Scraping détecté", "temporary", 60, "system")
        return jsonify({'error': 'Trop de requêtes', 'code': 'RATE_LIMIT'}), 429
    
    # Vérifier si l'IP est bannie
    if check_ip_banned(ip):
        logger.warning(f"🚫 IP bannie tentant d'accéder: {ip} -> {request.path}")
        return jsonify({'error': 'Accès refusé', 'code': 'IP_BANNED'}), 403
    
    # Pour les routes admin, on ne modifie PAS request.cache_control (immuable)
    # On se contente de logger les accès non authentifiés
    if request.path.startswith(Config.ADMIN_URL):
        if request.path != Config.ADMIN_URL and not session.get('admin_logged_in'):
            logger.warning(f"⚠️ Tentative accès admin sans session: {ip} -> {request.path}")

# ========================================
# EN-TÊTES DE SÉCURITÉ (gérés dans after_request)
# ========================================
@app.after_request
def add_security_headers(response):
    response.headers['X-Content-Type-Options'] = 'nosniff'
    response.headers['X-Frame-Options'] = 'DENY'
    response.headers['X-XSS-Protection'] = '1; mode=block'
    if request.path.startswith(Config.ADMIN_URL):
        response.headers['Cache-Control'] = 'no-store, no-cache, must-revalidate, max-age=0'
        response.headers['Pragma'] = 'no-cache'
        response.headers['Expires'] = '0'
    return response

# ========================================
# GESTIONNAIRES D'ERREURS
# ========================================
@app.errorhandler(404)
def not_found(error):
    logger.warning(f"404: {request.url} - IP: {get_client_ip()}")
    return render_template('errors/404.html'), 404

@app.errorhandler(500)
def internal_error(error):
    logger.error(f"500: {str(error)} - IP: {get_client_ip()}")
    db.log_error('HTTP_500', str(error), None, get_client_ip())
    return render_template('errors/500.html'), 500

@app.errorhandler(429)
def ratelimit_handler(e):
    return jsonify({'error': 'Trop de requêtes', 'code': 'RATE_LIMIT'}), 429

@app.errorhandler(Exception)
def handle_exception(error):
    logger.critical(f"Exception: {str(error)}", exc_info=True)
    db.log_error('UNHANDLED', str(error), str(sys.exc_info()), get_client_ip())
    return jsonify({'error': 'Erreur interne', 'code': 'INTERNAL_ERROR'}), 500

# ========================================
# FONCTIONS UTILITAIRES
# ========================================
def get_client_ip():
    if request.headers.get('X-Forwarded-For'):
        return request.headers.get('X-Forwarded-For').split(',')[0].strip()
    elif request.headers.get('X-Real-IP'):
        return request.headers.get('X-Real-IP')
    return request.remote_addr or '127.0.0.1'

def get_location_from_ip(ip):
    try:
        if ip in ['127.0.0.1', 'localhost', '::1']:
            return None
        response = requests.get(f"{Config.IP_GEOLOCATION_URL}{ip}", timeout=5)
        data = response.json()
        if data.get('status') == 'success':
            return {
                'city': data.get('city', 'Inconnu'),
                'country': data.get('country', 'Inconnu'),
                'lat': data.get('lat'),
                'lon': data.get('lon'),
                'region': data.get('regionName')
            }
    except Exception as e:
        logger.error(f"Erreur géoloc IP: {e}")
    return None

def admin_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        if not session.get('admin_logged_in'):
            # Masquer l'existence de l'admin : retourner la page d'accueil (status 200)
            return render_template('index.html',
                                   app_name=Config.APP_NAME,
                                   company=Config.COMPANY,
                                   version=Config.VERSION,
                                   year=Config.YEAR,
                                   contact_email=Config.CONTACT_EMAIL,
                                   initial_data={'city': None, 'detected': False})
        return f(*args, **kwargs)
    return decorated

def log_request(endpoint, city=None):
    try:
        ip = get_client_ip()
        user_agent = request.headers.get('User-Agent', 'Unknown')[:255]
        if 'session_id' not in session:
            session['session_id'] = str(uuid.uuid4())
            session.permanent = True
        conn_id = db.log_connection(ip, user_agent, endpoint, sanitize_input(city), None, session['session_id'])
        return conn_id
    except Exception as e:
        logger.error(f"Erreur logging: {e}")
        return None

# ========================================
# ROUTES PUBLIQUES
# ========================================
@app.route('/')
def index():
    ip = get_client_ip()
    location = get_location_from_ip(ip)
    initial_data = {
        'city': location['city'] if location else None,
        'lat': location['lat'] if location else None,
        'lon': location['lon'] if location else None,
        'detected': location is not None
    }
    log_request('/')
    response = make_response(render_template(
        'index.html',
        app_name=Config.APP_NAME,
        company=Config.COMPANY,
        version=Config.VERSION,
        year=Config.YEAR,
        contact_email=Config.CONTACT_EMAIL,
        initial_data=initial_data,
        vapid_public_key=Config.VAPID_PUBLIC_KEY or ''
    ))
    response.headers['Cache-Control'] = 'no-cache, no-store, must-revalidate'
    return response

@app.route('/api/announcements')
def get_announcements():
    city = request.args.get('city', '').strip()
    announcements = db.get_active_announcements(city if city else None)
    return jsonify({'success': True, 'announcements': announcements})

# ========================================
# ROUTES MANQUANTES (géocodage et localisation IP)
# ========================================
@app.route('/api/geocode')
@limiter.limit("30 per minute")
def geocode():
    query = request.args.get('q', '').strip()
    if not query:
        return jsonify([])
    try:
        url = Config.GEOCODING_URL
        params = {'name': query, 'count': 10, 'language': 'fr'}
        resp = requests.get(url, params=params, timeout=5)
        data = resp.json()
        results = []
        for r in data.get('results', []):
            results.append({
                'name': r.get('name'),
                'lat': r.get('latitude'),
                'lon': r.get('longitude'),
                'country': r.get('country'),
                'admin1': r.get('admin1')
            })
        return jsonify(results)
    except Exception as e:
        logger.error(f"Erreur géocodage: {e}")
        return jsonify([])

@app.route('/api/location/ip')
@limiter.limit("10 per minute")
def location_ip():
    ip = get_client_ip()
    location = get_location_from_ip(ip)
    if location and location.get('lat'):
        return jsonify({
            'success': True,
            'city': location.get('city'),
            'lat': location.get('lat'),
            'lon': location.get('lon'),
            'country': location.get('country')
        })
    return jsonify({'success': False, 'error': 'Non localisé'})

# ========================================
# API MÉTÉO (avec cache prioritaire)
# ========================================
@app.route('/api/weather')
@limiter.limit("30 per minute")
def get_weather():
    try:
        lat = request.args.get('lat', type=float)
        lon = request.args.get('lon', type=float)
        city = sanitize_input(request.args.get('city', ''))

        if lat is None or lon is None:
            return jsonify({'error': 'Coordonnées requises', 'code': 'NO_LOCATION'}), 400
        if not (-90 <= lat <= 90) or not (-180 <= lon <= 180):
            return jsonify({'error': 'Coordonnées invalides', 'code': 'INVALID_COORDS'}), 400

        # Vérification session (anti‑scraping)
        if not session.get('session_id'):
            return jsonify({'error': 'Session invalide', 'code': 'NO_SESSION'}), 403

        conn_id = log_request('/api/weather', city)
        if conn_id:
            db.log_action(conn_id, 'weather_fetch', {'lat': lat, 'lon': lon, 'city': city})

        # 1. D'abord essayer le cache
        cache_key = f"weather_{lat}_{lon}"
        cached = db.get_cache(cache_key)
        if cached:
            logger.info(f"📦 Cache hit pour {city}")
            cached['cached'] = True
            cached['from_cache'] = True
            return jsonify(cached)

        # 2. Sinon, appeler l'API Open‑Meteo
        params = {
            'latitude': lat,
            'longitude': lon,
            'current': [
                'temperature_2m', 'relative_humidity_2m', 'apparent_temperature',
                'precipitation', 'weather_code', 'wind_speed_10m', 'wind_direction_10m',
                'pressure_msl', 'surface_pressure', 'uv_index', 'cloud_cover',
                'precipitation_probability', 'is_day',
                'visibility', 'dewpoint_2m'
            ],
            'hourly': [
                'temperature_2m', 'precipitation_probability', 'precipitation',
                'weather_code', 'wind_speed_10m',
                'relative_humidity_2m', 'pressure_msl',
                'dewpoint_2m', 'cloud_cover', 'visibility'
            ],
            'daily': [
                'weather_code', 'temperature_2m_max', 'temperature_2m_min',
                'precipitation_sum', 'precipitation_probability_max',
                'wind_speed_10m_max', 'uv_index_max', 'sunrise', 'sunset',
                'sunshine_duration', 'daylight_duration'
            ],
            'timezone': 'auto',
            'forecast_days': 7
        }

        try:
            @retry_on_failure(max_attempts=Config.API_RETRY_ATTEMPTS)
            def fetch_weather():
                return safe_api_call(Config.OPEN_METEO_URL, params, Config.API_TIMEOUT)
            data = fetch_weather()
        except Exception as api_error:
            logger.error(f"API Error: {api_error}")
            # Fallback sur un cache plus ancien (même expiré)
            old_cache = db.get_cache(cache_key, allow_expired=True)
            if old_cache:
                old_cache['cached'] = True
                old_cache['from_cache'] = True
                old_cache['cache_expired'] = True
                return jsonify(old_cache)
            return jsonify({
                'error': 'Service météo temporairement indisponible',
                'code': 'API_TIMEOUT',
                'message': 'Vérifiez votre connexion internet',
                'fallback': True
            }), 503

        # Construction des prévisions horaires enrichies
        try:
            hourly_forecasts = []
            hourly = data.get('hourly', {})
            for i, time_str in enumerate(hourly.get('time', [])[:24]):
                hourly_forecasts.append(HourlyForecast(
                    hour=datetime.fromisoformat(time_str),
                    precipitation_prob=hourly.get('precipitation_probability', [0]*24)[i] or 0,
                    precipitation_mm=hourly.get('precipitation', [0]*24)[i] or 0,
                    cloud_cover=hourly.get('cloud_cover', [0]*24)[i] or 0,
                    humidity=hourly.get('relative_humidity_2m', [50]*24)[i] or 50,
                    pressure=hourly.get('pressure_msl', [1013]*24)[i] or 1013,
                    dewpoint=hourly.get('dewpoint_2m', [10]*24)[i] or 10,
                    temp=hourly.get('temperature_2m', [20]*24)[i] or 20,
                    wind_speed=hourly.get('wind_speed_10m', [0]*24)[i] or 0,
                    weather_code=hourly.get('weather_code', [0]*24)[i] or 0,
                    visibility=hourly.get('visibility', [None]*24)[i]
                ))

            analyzer = EnhancedPrecipitationAnalyzerV2()
            rain_prediction = analyzer.analyze_precipitation(hourly_forecasts)

        except Exception as ai_error:
            logger.error(f"Analyzer Error: {ai_error}")
            rain_prediction = {
                'risk_level': 'none',
                'risk_score': 0,
                'confidence': 0,
                'intensity': 'none',
                'message': 'Analyse indisponible',
                'umbrella_needed': False,
                'max_prob': 0,
                'max_mm': 0
            }

        current_data = data.get('current', {})
        daily_data = data.get('daily', {})

        is_day_now = int(current_data.get('is_day', 1))
        current_hour = datetime.now().hour
        period = get_period_of_day(current_hour, is_day_now)

        precip_now = float(current_data.get('precipitation', 0))
        weather_code_now = int(current_data.get('weather_code', 0))
        is_raining_now = precip_now > 0.1 or weather_code_now in {51,53,55,61,63,65,80,81,82,95,96,99}
        
        if precip_now > 5:
            current_intensity = 'heavy'
        elif precip_now > 1:
            current_intensity = 'moderate'
        elif precip_now > 0.1:
            current_intensity = 'light'
        else:
            current_intensity = 'none'

        base_risk = rain_prediction.get('risk_score', 0)
        combined_risk = max(base_risk, 70 if is_raining_now else 0)

        insights = calculate_insights(current_data, daily_data)

        temp_now = float(current_data.get('temperature_2m', 20))
        wind_now = float(current_data.get('wind_speed_10m', 0))
        uv_now = float(current_data.get('uv_index', 0))
        cloud_now = float(current_data.get('cloud_cover', 0))

        try:
            clothing = get_clothing_advice(temp_now, wind_now, precip_now, uv_now, is_day_now, period, combined_risk)
        except Exception as e:
            logger.error(f"Clothing advice error: {e}")
            clothing = {'text': 'Habille‑toi normalement', 'icon': '👕', 'layers': []}

        try:
            activities = get_activity_recommendations(
                temp_now, wind_now, precip_now, uv_now, cloud_now, is_day_now, period, combined_risk
            )
        except Exception as e:
            logger.error(f"Activity reco error: {e}")
            activities = []

        try:
            health_alerts = generate_health_alerts(current_data, daily_data)
        except Exception as e:
            logger.error(f"Health alerts error: {e}")
            health_alerts = []

        try:
            contextual_advice = get_contextual_advice(
                temp_now, wind_now, precip_now, uv_now, is_day_now, cloud_now, current_hour, combined_risk
            )
        except Exception as e:
            logger.error(f"Contextual advice error: {e}")
            contextual_advice = {
                'student': 'Bonne journée !',
                'merchant': 'Bonne journée !',
                'household': 'Bonne journée !',
                'rider': 'Bonne route !'
            }

        try:
            hourly_summary = get_hourly_summary(hourly_forecasts)
        except Exception as e:
            logger.error(f"Hourly summary error: {e}")
            hourly_summary = []

        all_alerts = list(set(insights.get('alerts', []) + health_alerts))
        icon, desc, bg_class = get_weather_icon(weather_code_now, is_day_now)

        visibility_raw = current_data.get('visibility')
        visibility_km = None
        if visibility_raw is not None:
            try:
                visibility_km = round(float(visibility_raw) / 1000, 1)
            except (TypeError, ValueError):
                visibility_km = None

        result = {
            'success': True,
            'version': Config.VERSION,
            'current': {
                'temperature': format_temperature(current_data.get('temperature_2m')),
                'feels_like': format_temperature(current_data.get('apparent_temperature')),
                'humidity': round(current_data.get('relative_humidity_2m', 0)),
                'wind_speed': round(current_data.get('wind_speed_10m', 0)),
                'wind_direction': current_data.get('wind_direction_10m', 0),
                'pressure': round(current_data.get('pressure_msl', 1013)),
                'surface_pressure': round(current_data.get('surface_pressure', 1013)),
                'uv_index': round(current_data.get('uv_index', 0), 1),
                'cloud_cover': round(current_data.get('cloud_cover', 0)),
                'precipitation': precip_now,
                'precipitation_intensity': current_intensity,
                'is_raining': is_raining_now,
                'weather_code': weather_code_now,
                'icon': icon,
                'description': desc,
                'bg_class': bg_class,
                'is_day': is_day_now,
                'period': period,
                'dewpoint': round(current_data.get('dewpoint_2m', 0), 1),
                'visibility': visibility_raw,
                'visibility_km': visibility_km
            },
            'hourly': {
                'time': hourly.get('time', [])[:24],
                'temperature': [round(t) for t in hourly.get('temperature_2m', [])[:24]],
                'precipitation_prob': hourly.get('precipitation_probability', [])[:24],
                'weather_code': hourly.get('weather_code', [])[:24],
                'visibility': hourly.get('visibility', [])[:24],
                'humidity': hourly.get('relative_humidity_2m', [])[:24]
            },
            'daily': {
                **daily_data,
                'sunshine_duration_min': [
                    round(s/60) if s is not None else None for s in daily_data.get('sunshine_duration', [])
                ],
                'daylight_duration_h': [
                    round(d/3600, 1) if d is not None else None for d in daily_data.get('daylight_duration', [])
                ]
            },
            'insights': {**insights, 'alerts': all_alerts},
            'rain_ai': rain_prediction,
            'combined_risk': combined_risk,
            'clothing': clothing,
            'activities': activities,
            'contextual_advice': contextual_advice,
            'hourly_summary': hourly_summary,
            'alerts': all_alerts,
            'city': city or 'Localisation',
            'updated_at': datetime.now().isoformat(),
            'cached': False
        }

        # Stocker en cache pour 15 minutes
        db.set_cache(cache_key, result, ttl_seconds=900)
        response = jsonify(result)
        response.headers['Cache-Control'] = 'max-age=900, public'
        return response

    except Exception as e:
        logger.error(f"Erreur API weather: {str(e)}")
        db.log_error('WEATHER_API', str(e), None, get_client_ip())
        return jsonify({'error': 'Service temporairement indisponible', 'details': str(e), 'code': 'INTERNAL_ERROR'}), 503

# ========================================
# ADMINISTRATION (avec masquage 200)
# ========================================
@app.route(Config.ADMIN_URL, methods=['GET', 'POST'])
@limiter.limit("5 per minute")
def admin_login():
    ip = get_client_ip()
    if check_ip_banned(ip):
        # Répondre avec la page d'accueil pour ne pas révéler l'existence de l'admin
        return render_template('index.html',
                               app_name=Config.APP_NAME,
                               company=Config.COMPANY,
                               version=Config.VERSION,
                               year=Config.YEAR,
                               contact_email=Config.CONTACT_EMAIL,
                               initial_data={'city': None, 'detected': False})
    
    if session.get('admin_logged_in'):
        return redirect(f'{Config.ADMIN_URL}/panel')
    
    error = None
    if request.method == 'POST':
        username = request.form.get('username', '').strip()
        password = request.form.get('password', '').strip()
        user_agent = request.headers.get('User-Agent', 'Unknown')
        
        time.sleep(random.uniform(0.2, 0.5))
        
        if username == Config.ADMIN_USERNAME and password == Config.ADMIN_PASSWORD:
            session['admin_logged_in'] = True
            session['admin_login_time'] = datetime.now().isoformat()
            session['admin_ip'] = ip
            log_admin_attempt(ip, username, user_agent, True)
            log_admin_action(username, 'login_success', {'ip': ip}, ip)
            logger.warning(f"✅ Admin login successful from {ip}")
            return redirect(f'{Config.ADMIN_URL}/panel')
        else:
            result = log_admin_attempt(ip, username, user_agent, False)
            log_admin_action('system', 'login_failed', {'ip': ip, 'username': username}, ip)
            logger.warning(f"❌ Failed admin login from {ip}")
            if result.get('banned'):
                error = "Trop de tentatives. Votre IP a été bloquée."
            else:
                error = "Identifiants invalides"
    
    # Si on affiche le formulaire, on le fait quand même (mais l'URL est secrète)
    return render_template('admin.html', error=error, logged_in=False,
                           app_name=Config.APP_NAME, company=Config.COMPANY,
                           admin_url=Config.ADMIN_URL)

@app.route(f'{Config.ADMIN_URL}/panel')
@admin_required
def admin_panel():
    try:
        stats = db.get_admin_stats()
        db_stats = db.get_stats(50)
        stats.update(db_stats)
        announcements = db.get_all_announcements(20)
        banned_ips = db.get_banned_ips(active_only=True)
        login_attempts = db.get_admin_login_attempts(50)
        maintenance = db.get_maintenance_mode()
        
        return render_template('admin.html',
                               stats=stats,
                               announcements=announcements,
                               banned_ips=banned_ips,
                               login_attempts=login_attempts,
                               maintenance=maintenance,
                               logged_in=True,
                               app_name=Config.APP_NAME,
                               company=Config.COMPANY,
                               version=Config.VERSION,
                               admin_url=Config.ADMIN_URL)
    except Exception as e:
        logger.error(f"Erreur panel admin: {e}")
        abort(500)

@app.route(f'{Config.ADMIN_URL}/logout')
def admin_logout():
    session.pop('admin_logged_in', None)
    session.pop('admin_login_time', None)
    session.pop('admin_ip', None)
    return redirect('/')

# ========================================
# API ADMIN (AJAX)
# ========================================
@app.route(f'{Config.ADMIN_URL}/api/announcements', methods=['GET', 'POST', 'PUT', 'DELETE'])
@admin_required
def manage_announcements():
    ip = get_client_ip()
    admin_user = Config.ADMIN_USERNAME
    
    if request.method == 'GET':
        announcements = db.get_all_announcements(100)
        return jsonify({'success': True, 'announcements': announcements})
    
    elif request.method == 'POST':
        data = request.get_json()
        if not data or 'message' not in data:
            return jsonify({'error': 'Message requis'}), 400
        
        ann_id = db.create_announcement(
            type=data.get('type', 'info'),
            message=data['message'],
            display_mode=data.get('display_mode', 'banner'),
            scope=data.get('scope', 'all'),
            city_filter=data.get('city_filter'),
            start_time=data.get('start_time'),
            end_time=data.get('end_time'),
            created_by=admin_user
        )
        log_admin_action(admin_user, 'create_announcement', {'id': ann_id, 'message': data['message'][:50]}, ip)
        return jsonify({'success': True, 'id': ann_id})
    
    elif request.method == 'PUT':
        data = request.get_json()
        ann_id = request.args.get('id')
        if not ann_id:
            return jsonify({'error': 'ID requis'}), 400
        success = db.update_announcement(ann_id, **data)
        log_admin_action(admin_user, 'update_announcement', {'id': ann_id, 'updates': data}, ip)
        return jsonify({'success': success})
    
    elif request.method == 'DELETE':
        ann_id = request.args.get('id')
        if not ann_id:
            return jsonify({'error': 'ID requis'}), 400
        success = db.delete_announcement(ann_id)
        log_admin_action(admin_user, 'delete_announcement', {'id': ann_id}, ip)
        return jsonify({'success': success})

@app.route(f'{Config.ADMIN_URL}/api/banned-ips', methods=['GET', 'POST', 'DELETE'])
@admin_required
def manage_banned_ips():
    ip = get_client_ip()
    admin_user = Config.ADMIN_USERNAME
    
    if request.method == 'GET':
        active_only = request.args.get('active_only', 'true').lower() == 'true'
        banned = db.get_banned_ips(active_only)
        return jsonify({'success': True, 'banned_ips': banned})
    
    elif request.method == 'DELETE':
        ip_to_unban = request.args.get('ip')
        if not ip_to_unban:
            return jsonify({'error': 'IP requise'}), 400
        success = unban_ip(ip_to_unban, admin_user)
        return jsonify({'success': success})

@app.route(f'{Config.ADMIN_URL}/api/maintenance', methods=['GET', 'POST'])
@admin_required
def manage_maintenance():
    ip = get_client_ip()
    admin_user = Config.ADMIN_USERNAME
    
    if request.method == 'GET':
        maintenance = db.get_maintenance_mode()
        return jsonify({'success': True, 'maintenance': maintenance})
    
    elif request.method == 'POST':
        data = request.get_json()
        active = data.get('active', False)
        message = data.get('message')
        end_time = data.get('end_time')
        success = db.set_maintenance_mode(active, message, end_time)
        log_admin_action(admin_user, 'set_maintenance', {'active': active}, ip)
        return jsonify({'success': success})

@app.route(f'{Config.ADMIN_URL}/api/cache', methods=['DELETE'])
@admin_required
def clear_cache():
    ip = get_client_ip()
    admin_user = Config.ADMIN_USERNAME
    db.clean_cache()
    log_admin_action(admin_user, 'clear_cache', {}, ip)
    return jsonify({'success': True})

@app.route(f'{Config.ADMIN_URL}/api/logs', methods=['GET'])
@admin_required
def get_logs():
    limit = request.args.get('limit', 100, type=int)
    action_type = request.args.get('action_type')
    logs = db.get_admin_logs(limit, action_type)
    return jsonify({'success': True, 'logs': logs})

@app.route(f'{Config.ADMIN_URL}/api/login-attempts', methods=['GET'])
@admin_required
def get_login_attempts():
    limit = request.args.get('limit', 100, type=int)
    ip_filter = request.args.get('ip')
    attempts = db.get_admin_login_attempts(limit, ip_filter)
    return jsonify({'success': True, 'attempts': attempts})

# ========================================
# ROUTES STATIQUES
# ========================================
@app.route('/sw.js')
def service_worker():
    response = send_from_directory('static', 'sw.js', mimetype='application/javascript')
    response.headers['Cache-Control'] = 'no-cache, no-store, must-revalidate'
    response.headers['Service-Worker-Allowed'] = '/'
    return response

@app.route('/manifest.json')
def serve_manifest():
    response = send_from_directory('static', 'manifest.json', mimetype='application/json')
    response.headers['Cache-Control'] = 'public, max-age=86400'
    return response

@app.route('/static/icons/<path:filename>')
def serve_icon(filename):
    icon_path = os.path.join('static/icons', filename)
    if os.path.exists(icon_path):
        response = send_from_directory('static/icons', filename)
        response.headers['Cache-Control'] = 'public, max-age=31536000'
        return response
    size = filename.split('-')[-1].split('.')[0] if '-' in filename else '192'
    try:
        size_int = int(size)
    except:
        size_int = 192
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size_int} {size_int}">
        <rect width="{size_int}" height="{size_int}" fill="#6366f1" rx="{size_int*0.1}"/>
        <text x="{size_int/2}" y="{size_int/1.6}" text-anchor="middle" fill="white" font-size="{size_int*0.5}" font-family="Arial">K</text>
        <text x="{size_int/2}" y="{size_int/1.2}" text-anchor="middle" fill="rgba(255,255,255,0.7)" font-size="{size_int*0.15}">GC</text>
    </svg>'''
    return svg, 200, {'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=86400'}

@app.route('/health')
def health_check():
    return jsonify({
        'status': 'healthy',
        'timestamp': datetime.now().isoformat(),
        'version': Config.VERSION,
        'app_name': Config.APP_NAME
    })

# ========================================
# PAGE LANDING & PAGES LÉGALES
# ========================================
@app.route('/landing')
def landing():
    response = make_response(render_template(
        'landing.html',
        app_name=Config.APP_NAME,
        company=Config.COMPANY,
        year=Config.YEAR,
        contact_email=Config.CONTACT_EMAIL,
    ))
    response.headers['Cache-Control'] = 'public, max-age=300'
    return response

@app.route('/legal')
def legal_index():
    response = make_response(render_template(
        'legal/index.html',
        app_name=Config.APP_NAME,
        company=Config.COMPANY,
        year=Config.YEAR,
        contact_email=Config.CONTACT_EMAIL,
    ))
    response.headers['Cache-Control'] = 'public, max-age=3600'
    return response

@app.route('/legal/privacy')
def legal_privacy():
    response = make_response(render_template(
        'legal/privacy.html',
        app_name=Config.APP_NAME,
        company=Config.COMPANY,
        year=Config.YEAR,
        contact_email=Config.CONTACT_EMAIL,
    ))
    response.headers['Cache-Control'] = 'public, max-age=3600'
    return response

@app.route('/legal/terms')
def legal_terms():
    response = make_response(render_template(
        'legal/terms.html',
        app_name=Config.APP_NAME,
        company=Config.COMPANY,
        year=Config.YEAR,
        contact_email=Config.CONTACT_EMAIL,
    ))
    response.headers['Cache-Control'] = 'public, max-age=3600'
    return response

@app.route('/legal/cookies')
def legal_cookies():
    response = make_response(render_template(
        'legal/cookies.html',
        app_name=Config.APP_NAME,
        company=Config.COMPANY,
        year=Config.YEAR,
        contact_email=Config.CONTACT_EMAIL,
    ))
    response.headers['Cache-Control'] = 'public, max-age=3600'
    return response

if __name__ == '__main__':
    logger.info(f"Démarrage de {Config.APP_NAME} v{Config.VERSION}")
    app.run(debug=True, host='0.0.0.0', port=5000, threaded=True)