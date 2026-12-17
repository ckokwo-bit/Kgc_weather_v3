# -*- coding: utf-8 -*-
"""
KGC-WEATHER v2.0 - Utilitaires, Analyses Météo et Sécurité
Fonctions : analyse pluie, conseils simples, sécurité, anti‑scraping
"""

import logging
import functools
import time
import random
from datetime import datetime, timedelta
from collections import defaultdict
import requests

from config import Config   # ← correction import manquant

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler('kgc_weather.log'),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger(__name__)


# ========================================
# ANTI‑SCRAPING (compteur mémoire)
# ========================================
request_counts = defaultdict(list)   # IP -> list of timestamps

def check_scraping(ip, max_requests=60, window_seconds=60):
    """
    Vérifie si une IP dépasse le seuil de requêtes.
    Retourne True si l'IP doit être bannie temporairement.
    """
    now = time.time()
    # Nettoyer les timestamps périmés
    request_counts[ip] = [t for t in request_counts[ip] if now - t < window_seconds]
    if len(request_counts[ip]) >= max_requests:
        logger.warning(f"🚫 Scraping détecté pour IP {ip} ({len(request_counts[ip])} req/{window_seconds}s)")
        return True
    request_counts[ip].append(now)
    return False


# ========================================
# ANALYSEUR DE PRÉCIPITATIONS (seuils revus)
# ========================================
class HourlyForecast:
    def __init__(self, hour, precipitation_prob, precipitation_mm, cloud_cover,
                 humidity, pressure, dewpoint, temp, wind_speed, weather_code=None, visibility=None):
        self.hour = hour
        self.precipitation_prob = precipitation_prob
        self.precipitation_mm = precipitation_mm
        self.cloud_cover = cloud_cover
        self.humidity = humidity
        self.pressure = pressure
        self.dewpoint = dewpoint
        self.temp = temp
        self.wind_speed = wind_speed
        self.weather_code = weather_code
        self.visibility = visibility


class EnhancedPrecipitationAnalyzerV2:
    """Analyseur de pluie avec seuils plus stricts pour réduire les faux positifs."""
    PRESSURE_DROP_THRESHOLD = 4.0      # plus élevé = moins sensible
    DEWPOINT_SPREAD_THRESHOLD = 1.5    # plus strict
    RAINY_CODES = {51,53,55,61,63,65,80,81,82,95,96,99}
    DRIZZLE_CODES = {51,53,55}
    HEAVY_RAIN_CODES = {65,82,95,96,99}

    def analyze_precipitation(self, hourly_forecasts):
        if not hourly_forecasts:
            return self._empty_result()

        forecasts = hourly_forecasts[:12]   # 12 prochaines heures
        pressure_values = [f.pressure for f in forecasts if f.pressure]

        scored_periods = []
        for i, f in enumerate(forecasts):
            lead_time = i + 1
            time_weight = self._get_time_weight(lead_time)
            score = 0.0

            # Probabilité (poids augmenté mais seuil d'activation relevé)
            prob_score = min(f.precipitation_prob / 100.0, 1.0) * 35 * time_weight
            score += prob_score

            # Cumul mm
            mm_score = min(f.precipitation_mm / 10.0, 1.0) * 25 * time_weight
            score += mm_score

            # Code météo
            if f.weather_code in self.RAINY_CODES:
                code_bonus = 15
                if f.weather_code in self.HEAVY_RAIN_CODES:
                    code_bonus = 20
                elif f.weather_code in self.DRIZZLE_CODES:
                    code_bonus = 10
                score += code_bonus * time_weight

            # Humidité (seuil relevé à 85%)
            if f.humidity and f.humidity > 85:
                humidity_score = ((f.humidity - 85) / 15.0) * 10 * time_weight
                score += min(humidity_score, 10)

            # Pression (seuil relevé)
            if len(pressure_values) >= 2 and i > 0:
                pressure_drop = pressure_values[0] - pressure_values[min(i, len(pressure_values)-1)]
                if pressure_drop > self.PRESSURE_DROP_THRESHOLD:
                    score += min((pressure_drop / 12.0) * 10, 10) * time_weight

            # Couverture nuageuse (seuil à 85%)
            if f.cloud_cover and f.cloud_cover > 85:
                score += 5 * time_weight

            # Point de rosée
            if f.dewpoint is not None:
                spread = f.temp - f.dewpoint
                if spread < self.DEWPOINT_SPREAD_THRESHOLD:
                    dew_score = (1 - spread / self.DEWPOINT_SPREAD_THRESHOLD) * 10 * time_weight
                    score += max(0, min(10, dew_score))

            # Activation seulement si proba > 40% ou mm > 0.5 ou score > 35
            is_active = (f.precipitation_prob > 40 or f.precipitation_mm > 0.5 or score > 35)
            scored_periods.append({
                'index': i,
                'forecast': f,
                'score': score,
                'active': is_active
            })

        # Détection des périodes de pluie consécutives
        rain_periods = []
        current_period = None
        for sp in scored_periods:
            if sp['active']:
                if current_period is None:
                    current_period = {
                        'start': sp['index'],
                        'end': sp['index'],
                        'max_score': sp['score'],
                        'max_prob': sp['forecast'].precipitation_prob,
                        'max_mm': sp['forecast'].precipitation_mm,
                        'forecasts': [sp['forecast']]
                    }
                else:
                    current_period['end'] = sp['index']
                    current_period['max_score'] = max(current_period['max_score'], sp['score'])
                    current_period['max_prob'] = max(current_period['max_prob'], sp['forecast'].precipitation_prob)
                    current_period['max_mm'] = max(current_period['max_mm'], sp['forecast'].precipitation_mm)
                    current_period['forecasts'].append(sp['forecast'])
            else:
                if current_period is not None:
                    rain_periods.append(current_period)
                    current_period = None
        if current_period is not None:
            rain_periods.append(current_period)

        if not rain_periods:
            max_score_period = max(scored_periods, key=lambda x: x['score']) if scored_periods else None
            if max_score_period and max_score_period['score'] > 20:
                return self._light_risk_result(max_score_period['score'])
            return self._no_risk_result()

        best_period = max(rain_periods, key=lambda p: p['max_score'])
        max_score = best_period['max_score']
        max_prob = best_period['max_prob']
        max_mm = best_period['max_mm']

        raw_score = min(100, max_score)
        confidence = int(raw_score)

        # Niveaux de risque revus à la hausse
        if max_mm > 3 or max_prob > 85 or raw_score > 75:
            risk_level = 'high'
            intensity = 'heavy'
            message = "Pluie probable. Prends un parapluie."
            umbrella = True
        elif max_mm > 1.5 or max_prob > 65 or raw_score > 60:
            risk_level = 'medium'
            intensity = 'moderate'
            message = "Risque de pluie. Un parapluie peut être utile."
            umbrella = True
        elif max_mm > 0.5 or max_prob > 45 or raw_score > 40:
            risk_level = 'low'
            intensity = 'light'
            message = "Petit risque de pluie. Surveille le ciel."
            umbrella = False
        elif raw_score > 20:
            risk_level = 'very_low'
            intensity = 'light'
            message = "Risque très faible de pluie."
            umbrella = False
        else:
            risk_level = 'none'
            intensity = 'none'
            message = "Pas de pluie prévue."
            umbrella = False

        return {
            'risk_level': risk_level,
            'risk_score': raw_score,
            'confidence': confidence,
            'intensity': intensity,
            'message': message,
            'umbrella_needed': umbrella,
            'max_prob': max_prob,
            'max_mm': max_mm
        }

    def _get_time_weight(self, lead_hours):
        if lead_hours <= 3:
            return 1.0
        elif lead_hours <= 6:
            return 0.8
        elif lead_hours <= 9:
            return 0.6
        else:
            return 0.4

    def _no_risk_result(self):
        return {
            'risk_level': 'none',
            'risk_score': 0,
            'confidence': 90,
            'intensity': 'none',
            'message': "Pas de pluie prévue.",
            'umbrella_needed': False,
            'max_prob': 0,
            'max_mm': 0
        }

    def _light_risk_result(self, score):
        confidence = min(50, int(score * 0.5))
        return {
            'risk_level': 'very_low',
            'risk_score': score,
            'confidence': confidence,
            'intensity': 'light',
            'message': "Petit risque de pluie.",
            'umbrella_needed': False,
            'max_prob': 20,
            'max_mm': 0.3
        }

    def _empty_result(self):
        return {
            'risk_level': 'none',
            'risk_score': 0,
            'confidence': 0,
            'intensity': 'none',
            'message': "Analyse non disponible",
            'umbrella_needed': False,
            'max_prob': 0,
            'max_mm': 0
        }


# ========================================
# CONSEILS EN FRANÇAIS SIMPLE
# ========================================

def get_period_of_day(hour, is_day):
    if not is_day:
        return "nuit"
    if 5 <= hour < 11:
        return "matin"
    elif 11 <= hour < 14:
        return "midi"
    elif 14 <= hour < 17:
        return "apres_midi"
    elif 17 <= hour < 20:
        return "soir"
    else:
        return "nuit"


def get_weather_icon(code, is_day=1):
    day_icons = {
        0:  ("☀️",  "Ciel dégagé",              "sunny"),
        1:  ("🌤️", "Plutôt dégagé",             "sunny"),
        2:  ("⛅",  "Quelques nuages",           "cloudy"),
        3:  ("☁️",  "Nuageux",                   "cloudy"),
        45: ("🌫️", "Brouillard",                "cloudy"),
        48: ("🌫️", "Brouillard",                "cloudy"),
        51: ("🌦️", "Petite pluie",              "rainy"),
        53: ("🌦️", "Pluie légère",              "rainy"),
        55: ("🌧️", "Pluie",                     "rainy"),
        61: ("🌧️", "Pluie",                     "rainy"),
        63: ("🌧️", "Pluie",                     "rainy"),
        65: ("🌧️", "Forte pluie",               "rainy"),
        71: ("🌨️", "Neige",                     "snowy"),
        73: ("🌨️", "Neige",                     "snowy"),
        75: ("❄️", "Neige forte",               "snowy"),
        77: ("❄️", "Neige",                     "snowy"),
        80: ("🌦️", "Averses",                   "rainy"),
        81: ("🌧️", "Averses",                   "rainy"),
        82: ("🌧️", "Fortes averses",            "rainy"),
        85: ("🌨️", "Averses de neige",          "snowy"),
        86: ("🌨️", "Averses de neige",          "snowy"),
        95: ("⛈️", "Orage",                     "storm"),
        96: ("⛈️", "Orage",                     "storm"),
        99: ("⛈️", "Orage violent",             "storm"),
    }
    night_icons = {
        0:  ("🌙",  "Ciel dégagé",              "night"),
        1:  ("🌙",  "Ciel dégagé",              "night"),
        2:  ("☁️",  "Quelques nuages",          "night"),
        3:  ("☁️",  "Nuageux",                  "night"),
        45: ("🌫️", "Brouillard",                "night"),
        48: ("🌫️", "Brouillard",                "night"),
        51: ("🌧️", "Petite pluie",              "rainy"),
        53: ("🌧️", "Pluie légère",              "rainy"),
        55: ("🌧️", "Pluie",                     "rainy"),
        61: ("🌧️", "Pluie",                     "rainy"),
        63: ("🌧️", "Pluie",                     "rainy"),
        65: ("🌧️", "Forte pluie",               "rainy"),
        71: ("🌨️", "Neige",                     "snowy"),
        73: ("🌨️", "Neige",                     "snowy"),
        75: ("❄️", "Neige forte",               "snowy"),
        77: ("❄️", "Neige",                     "snowy"),
        80: ("🌧️", "Averses",                   "rainy"),
        81: ("🌧️", "Averses",                   "rainy"),
        82: ("🌧️", "Fortes averses",            "rainy"),
        85: ("🌨️", "Averses de neige",          "snowy"),
        86: ("🌨️", "Averses de neige",          "snowy"),
        95: ("⛈️", "Orage",                     "storm"),
        96: ("⛈️", "Orage",                     "storm"),
        99: ("⛈️", "Orage violent",             "storm"),
    }
    if is_day:
        return day_icons.get(code, ("🌡️", "Inconnu", "cloudy"))
    else:
        return night_icons.get(code, ("🌡️", "Inconnu", "night"))


def get_clothing_advice(temp, wind_kmh, precip_mm, uv_index, is_day, period="jour", rain_risk=0):
    """Conseils d'habillage en français simple."""
    layers = []
    message = ""

    if temp > 30:
        message = "T‑shirt et short, il fait très chaud."
        layers = ["T-shirt léger", "Short"]
    elif temp > 22:
        message = "T‑shirt et pantalon léger, il fait bon."
        layers = ["T-shirt", "Pantalon léger"]
    elif temp > 15:
        message = "Pull léger, il fait frais."
        layers = ["Pull léger"]
    elif temp > 8:
        message = "Pull chaud et veste, il fait froid."
        layers = ["Pull chaud", "Veste"]
    elif temp > 0:
        message = "Manteau et bonnet, il gèle presque."
        layers = ["Manteau", "Bonnet", "Gants"]
    else:
        message = "Doudoune et gants, il fait très froid."
        layers = ["Doudoune", "Bonnet", "Gants", "Écharpe"]

    if wind_kmh > 30:
        message += " Attention au vent."
        layers.append("Coupe-vent")

    if precip_mm > 0.5 or rain_risk > 50:
        message = "Prends un parapluie. " + message
        layers.append("Parapluie")
    elif rain_risk > 30:
        message = "Peut-être un parapluie. " + message
        layers.append("Parapluie (option)")

    if uv_index > 5 and is_day and temp > 20:
        message += " N'oublie pas la crème solaire."
        layers.append("Crème solaire")

    if period == "nuit" and temp < 15:
        message += " Couvre‑toi bien pour la nuit."

    return {'text': message, 'icon': "🌂" if rain_risk > 30 else "👕", 'layers': layers}


def get_activity_recommendations(temp, wind_kmh, precip_mm, uv_index, cloud_cover, is_day, period, rain_risk=0):
    """Recommandations d'activités avec scores et phrases simples."""
    activities = []

    if period == "nuit":
        activities.append(_make_activity("Dormir", "😴", 10, "La nuit, repose‑toi."))
        activities.append(_make_activity("Rester chez soi", "🏠", 9, "Il fait nuit, reste au chaud."))
        return activities

    # Manger dehors
    score_picnic = 8
    reason_picnic = "Bon pour manger dehors"
    if precip_mm > 0.5 or rain_risk > 50:
        score_picnic -= 5
        reason_picnic = "Risque de pluie, mange dedans"
    elif wind_kmh > 25:
        score_picnic -= 2
        reason_picnic = "Trop de vent"
    elif temp < 15:
        score_picnic -= 2
        reason_picnic = "Un peu frais"
    activities.append(_make_activity("Manger dehors", "🍽️", score_picnic, reason_picnic))

    # Marcher
    score_walk = 8
    reason_walk = "Bon pour marcher"
    if precip_mm > 1 or rain_risk > 60:
        score_walk -= 4
        reason_walk = "Pluie, reste au sec"
    elif precip_mm > 0.3 or rain_risk > 35:
        score_walk -= 2
        reason_walk = "Prends un parapluie"
    if wind_kmh > 35:
        score_walk -= 2
        reason_walk = "Vent fort"
    if temp < 5:
        score_walk -= 2
        reason_walk = "Froid, couvre‑toi"
    activities.append(_make_activity("Marcher", "🚶", score_walk, reason_walk))

    # Vélo / Moto
    score_bike = 8
    reason_bike = "Bonne route"
    if wind_kmh > 35:
        score_bike -= 4
        reason_bike = "Vent dangereux"
    if precip_mm > 0.5 or rain_risk > 50:
        score_bike -= 3
        reason_bike = "Route mouillée"
    if temp < 2:
        score_bike -= 3
        reason_bike = "Verglas possible"
    activities.append(_make_activity("Vélo / Moto", "🏍️", score_bike, reason_bike))

    # Jardinage
    if period in ["matin", "apres_midi"]:
        score_garden = 7
        reason_garden = "Bon pour le jardin"
        if precip_mm > 2 or rain_risk > 70:
            score_garden -= 3
            reason_garden = "Trop de pluie"
        elif precip_mm > 0.5 or rain_risk > 40:
            score_garden += 1
            reason_garden = "Petite pluie, bien"
        if temp > 33:
            score_garden -= 2
            reason_garden = "Trop chaud"
        activities.append(_make_activity("Jardin", "🌱", score_garden, reason_garden))

    # Lessive (matin)
    if period == "matin":
        score_laundry = 7
        reason_laundry = "Bon pour laver"
        if precip_mm > 0.2 or rain_risk > 30:
            score_laundry -= 4
            reason_laundry = "Risque de pluie"
        if cloud_cover > 80:
            score_laundry -= 1
            reason_laundry = "Peu de soleil"
        activities.append(_make_activity("Laver les habits", "🧺", score_laundry, reason_laundry))

    activities.sort(key=lambda x: x['score'], reverse=True)
    return activities[:6]


def _make_activity(name, icon, score, reason):
    score = max(0, min(10, score))
    if score > 7:
        status = 'recommandee'
    elif score >= 4:
        status = 'possible'
    else:
        status = 'deconseille'
    return {
        'name': name,
        'icon': icon,
        'score': score,
        'status': status,
        'reason': reason
    }


def get_contextual_advice(temp, wind_kmh, precip_mm, uv_index, is_day, cloud_cover=0, hour=None, rain_risk=0):
    """Conseils personnalisés par profil, en français simple, incluant l'UV."""
    if hour is None:
        hour = datetime.now().hour
    period = get_period_of_day(hour, is_day)

    # Déterminer la condition météo principale
    if precip_mm > 1 or rain_risk > 70:
        weather = "pluie"
    elif precip_mm > 0.3 or rain_risk > 40:
        weather = "risque_pluie"
    elif wind_kmh > 40:
        weather = "vent"
    elif temp > 32:
        weather = "chaud"
    elif temp < 5:
        weather = "froid"
    else:
        weather = "normal"

    advices = {}

    # Élèves
    if period == "matin":
        if weather == "pluie":
            advices['student'] = "Prends ton parapluie pour l'école."
        elif weather == "risque_pluie":
            advices['student'] = "Peut-être un parapluie pour l'école."
        elif weather == "froid":
            advices['student'] = "Mets un bon manteau ce matin."
        elif weather == "chaud":
            advices['student'] = "Il fera chaud, bois de l'eau à l'école."
        else:
            advices['student'] = "Bonne journée à l'école !"
    elif period == "midi":
        advices['student'] = "Bon appétit, repose‑toi bien."
    elif period == "apres_midi":
        advices['student'] = "Profite bien de ton après‑midi."
    elif period == "soir":
        advices['student'] = "Fais tes devoirs et repose‑toi."
    else:
        advices['student'] = "Bonne nuit, dors bien."

    # Commerçants
    if period == "matin":
        if weather == "pluie":
            advices['merchant'] = "Installe tes marchandises à l'abri."
        elif weather == "vent":
            advices['merchant'] = "Attache bien ton auvent."
        elif weather == "chaud":
            advices['merchant'] = "Prévois de l'eau pour les clients."
        else:
            advices['merchant'] = "Bonne journée de travail !"
    elif period in ["midi", "apres_midi"]:
        if weather == "pluie":
            advices['merchant'] = "La pluie continue, reste à couvert."
        else:
            advices['merchant'] = "Bonnes affaires cet après‑midi !"
    elif period == "soir":
        advices['merchant'] = "Ferme bien ta boutique. À demain !"
    else:
        advices['merchant'] = "Repose‑toi bien pour demain."

    # Maison
    if period == "matin":
        if weather == "pluie":
            advices['household'] = "Sèche les habits à l'intérieur."
        elif weather == "normal":
            advices['household'] = "Tu peux laver et faire sécher dehors."
        else:
            advices['household'] = "Bonne journée pour les tâches ménagères."
    elif period in ["midi", "apres_midi"]:
        if weather == "chaud":
            advices['household'] = "Ferme les fenêtres pour garder le frais."
        else:
            advices['household'] = "Profite de ton après‑midi à la maison."
    elif period == "soir":
        advices['household'] = "Bonne soirée à la maison."
    else:
        advices['household'] = "Bonne nuit, que ta maison soit paisible."

    # Motards
    if period in ["matin", "midi", "apres_midi"]:
        if weather == "pluie":
            advices['rider'] = "Route mouillée, ralentis."
        elif weather == "vent":
            advices['rider'] = "Vent fort, tiens bien ton guidon."
        elif weather == "froid":
            advices['rider'] = "Couvre‑toi bien, il fait froid."
        elif weather == "chaud":
            advices['rider'] = "Bois de l'eau, fais des pauses."
        else:
            advices['rider'] = "Bonne route, sois prudent."
    elif period == "soir":
        advices['rider'] = "Allume tes phares, rentre prudemment."
    else:
        advices['rider'] = "Si tu roules la nuit, sois très prudent."

    # Ajout de conseils UV (si UV > 6) pour tous les profils
    if uv_index > 6 and is_day and period in ["matin", "midi", "apres_midi"]:
        uv_msg = " Soleil fort, protège ta peau."
        advices['student'] += uv_msg
        advices['merchant'] += uv_msg
        advices['household'] += uv_msg
        advices['rider'] += uv_msg

    return advices


def get_hourly_summary(hourly_forecasts):
    if not hourly_forecasts:
        return []
    forecasts = hourly_forecasts[:6]
    summary = []
    for f in forecasts:
        hour_str = f.hour.strftime('%Hh')
        if f.precipitation_prob > 70 or f.precipitation_mm > 1:
            icon = '🌧️'
        elif f.precipitation_prob > 30:
            icon = '☁️'
        elif f.cloud_cover > 60:
            icon = '☁️'
        else:
            icon = '☀️'
        summary.append({
            'hour': hour_str,
            'icon': icon,
            'temp': round(f.temp)
        })
    return summary


def generate_health_alerts(current, daily):
    alerts = []
    temp = float(current.get('temperature_2m', 20))
    wind = float(current.get('wind_speed_10m', 0))
    uv = float(current.get('uv_index', 0))
    weather_code = int(current.get('weather_code', 0))
    precip = float(current.get('precipitation', 0))

    if temp > 35:
        alerts.append("🔥 Très chaud ! Bois beaucoup d'eau.")
    if temp < 0:
        alerts.append("❄️ Très froid ! Couvre-toi bien.")
    if uv > 8:
        alerts.append("☀️ Soleil très fort ! Crème solaire obligatoire.")
    if wind > 60:
        alerts.append("💨 Vent très fort ! Attention dehors.")
    if weather_code in {95, 96, 99}:
        alerts.append("⛈️ Orage ! Reste à l'intérieur.")
    if precip > 2:
        alerts.append("🌧️ Pluie forte en cours, sois prudent.")
    return alerts


# ========================================
# FONCTIONS DE SÉCURITÉ (bannissement, logs)
# ========================================

def get_db():
    from database import db
    return db


def check_ip_banned(ip):
    db = get_db()
    return db.is_ip_banned(ip)


def log_admin_attempt(ip, username=None, user_agent=None, success=False):
    db = get_db()
    db.log_admin_attempt(ip, username, user_agent, success)

    if not success:
        failed_recent = db.get_failed_attempts_count(ip, Config.BAN_DURATION_MINUTES)
        total_failed = db.get_total_failed_attempts(ip)

        if failed_recent >= Config.MAX_LOGIN_ATTEMPTS:
            db.ban_ip(ip, "Trop de tentatives échouées", "temporary", Config.BAN_DURATION_MINUTES, "system")
            logger.warning(f"🚫 IP {ip} bannie temporairement ({Config.BAN_DURATION_MINUTES} min)")
            return {'banned': True, 'type': 'temporary'}

        if total_failed >= Config.PERMANENT_BAN_THRESHOLD:
            db.ban_ip(ip, "Nombre maximal de tentatives dépassé", "permanent", None, "system")
            logger.warning(f"🚫 IP {ip} bannie définitivement")
            return {'banned': True, 'type': 'permanent'}

    return {'banned': False}


def unban_ip(ip, admin_user=None):
    db = get_db()
    result = db.unban_ip(ip)
    if result and admin_user:
        db.log_admin_action(admin_user, 'unban_ip', {'ip': ip})
    return result


def get_banned_ips_list(active_only=True):
    db = get_db()
    return db.get_banned_ips(active_only)


def is_safe_ip(ip):
    return not check_ip_banned(ip)


def log_admin_action(admin_user, action_type, details=None, ip=None):
    db = get_db()
    return db.log_admin_action(admin_user, action_type, details, ip)


# ========================================
# FONCTIONS UTILITAIRES GÉNÉRALES
# ========================================

def retry_on_failure(max_attempts=3, delay=1):
    def decorator(func):
        @functools.wraps(func)
        def wrapper(*args, **kwargs):
            for attempt in range(max_attempts):
                try:
                    return func(*args, **kwargs)
                except Exception as e:
                    if attempt == max_attempts - 1:
                        logger.error(f"Échec après {max_attempts} tentatives: {e}")
                        raise
                    wait = delay * (2 ** attempt) + random.uniform(0, 1)
                    time.sleep(wait)
            return None
        return wrapper
    return decorator


def safe_api_call(url, params=None, timeout=10):
    try:
        response = requests.get(url, params=params, timeout=timeout)
        response.raise_for_status()
        return response.json()
    except Exception as e:
        logger.error(f"API error: {e}")
        raise


def format_temperature(temp):
    try:
        return round(float(temp))
    except:
        return "--"


def calculate_insights(current, daily):
    insights = {
        'rain_probability': 0,
        'comfort_index': 'normal',
        'comfort_color': 'green',
        'weather_advice': '',
        'uv_risk': 'faible',
        'uv_color': 'green',
        'activity_score': 8,
        'alerts': []
    }
    try:
        temp = float(current.get('temperature_2m', 20))
        wind = float(current.get('wind_speed_10m', 0))
        uv = float(current.get('uv_index', 0))
        is_day = int(current.get('is_day', 1))
        precip = float(current.get('precipitation', 0))

        if 'precipitation_probability' in current:
            insights['rain_probability'] = float(current['precipitation_probability'])
        elif precip > 0:
            insights['rain_probability'] = min(100, precip * 25)

        if not is_day:
            insights['weather_advice'] = "Il fait nuit. Repose-toi bien."
        elif precip > 1:
            insights['comfort_index'] = 'pluvieux'
            insights['comfort_color'] = 'indigo'
            insights['weather_advice'] = "Il pleut. Prends un parapluie."
        elif temp > 30:
            insights['comfort_index'] = 'très chaud'
            insights['comfort_color'] = 'red'
            insights['weather_advice'] = "Bois beaucoup d'eau, reste à l'ombre."
        elif temp < 5:
            insights['comfort_index'] = 'froid'
            insights['comfort_color'] = 'blue'
            insights['weather_advice'] = "Couvre-toi bien, il fait froid."
        elif insights['rain_probability'] > 60:
            insights['comfort_index'] = 'pluvieux'
            insights['comfort_color'] = 'indigo'
            insights['weather_advice'] = "Prends un parapluie, il va pleuvoir."
        else:
            insights['weather_advice'] = "Bonne journée dehors."

        if uv > 7 and is_day:
            insights['uv_risk'] = 'élevé'
            insights['uv_color'] = 'orange'
            insights['alerts'].append("Soleil fort, protège ta peau.")
        if wind > 50:
            insights['alerts'].append("Vent fort, fais attention.")

    except Exception as e:
        logger.error(f"Erreur insights: {e}")
    return insights


def sanitize_input(text):
    if not text:
        return ""
    dangerous = ['<', '>', '"', "'", ';', '--', '/*', '*/', 'script']
    text = str(text)
    for char in dangerous:
        text = text.replace(char, '')
    return text.strip()[:100]