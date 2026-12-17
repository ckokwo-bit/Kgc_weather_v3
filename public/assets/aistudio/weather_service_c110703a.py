import requests
import time
import json
from datetime import datetime, timedelta
from config import Config
from logger import logger, db_logger

class WeatherServiceError(Exception):
    pass

class WeatherService:
    def __init__(self):
        self.cache = {}
        self.session = requests.Session()
        self.session.headers.update({
            'User-Agent': f'{Config.APP_NAME}/{Config.VERSION}'
        })
    
    def _make_request(self, url, params, retries=0):
        """Requête avec retry logic"""
        try:
            response = self.session.get(
                url, 
                params=params, 
                timeout=Config.API_TIMEOUT
            )
            response.raise_for_status()
            return response.json()
        except requests.exceptions.Timeout:
            if retries < Config.API_MAX_RETRIES:
                time.sleep(0.5 * (retries + 1))
                return self._make_request(url, params, retries + 1)
            raise WeatherServiceError("Timeout après plusieurs tentatives")
        except requests.exceptions.ConnectionError:
            if retries < Config.API_MAX_RETRIES:
                time.sleep(1 * (retries + 1))
                return self._make_request(url, params, retries + 1)
            raise WeatherServiceError("Erreur de connexion persistante")
        except Exception as e:
            raise WeatherServiceError(f"Erreur API: {str(e)}")
    
    def get_weather(self, lat, lon, city):
        """Récupère météo avec cache et fallback"""
        cache_key = f"{lat:.4f},{lon:.4f}"
        
        # Vérifier cache
        if cache_key in self.cache:
            cached = self.cache[cache_key]
            if datetime.now() < cached['expires']:
                logger.info(f"Cache hit for {city}")
                return cached['data']
        
        try:
            # Paramètres complets Open-Meteo
            params = {
                'latitude': lat,
                'longitude': lon,
                'current': [
                    'temperature_2m', 'relative_humidity_2m', 'apparent_temperature',
                    'precipitation', 'weather_code', 'wind_speed_10m', 'wind_direction_10m',
                    'pressure_msl', 'uv_index', 'cloud_cover', 'is_day'
                ],
                'hourly': [
                    'temperature_2m', 'precipitation_probability', 'precipitation',
                    'weather_code', 'visibility', 'wind_speed_10m'
                ],
                'daily': [
                    'weather_code', 'temperature_2m_max', 'temperature_2m_min',
                    'precipitation_sum', 'precipitation_probability_max',
                    'wind_speed_10m_max', 'uv_index_max', 'sunrise', 'sunset'
                ],
                'timezone': 'auto',
                'forecast_days': 8
            }
            
            start_time = time.time()
            data = self._make_request(Config.WEATHER_API_URL, params)
            response_time = int((time.time() - start_time) * 1000)
            
            # Calculs intelligents
            insights = self._calculate_insights(data)
            
            result = {
                'success': True,
                'current': data.get('current', {}),
                'hourly': data.get('hourly', {}),
                'daily': data.get('daily', {}),
                'insights': insights,
                'city': city,
                'fetched_at': datetime.now().isoformat(),
                'response_time_ms': response_time
            }
            
            # Mettre en cache
            self.cache[cache_key] = {
                'data': result,
                'expires': datetime.now() + timedelta(seconds=Config.CACHE_DURATION)
            }
            
            return result
            
        except Exception as e:
            logger.error(f"Weather fetch error for {city}: {e}")
            db_logger.log_error('weather_fetch', str(e), endpoint=f'/api/weather/{city}')
            
            # Retourner données fallback si disponibles
            if cache_key in self.cache:
                logger.warning(f"Returning stale cache for {city}")
                stale = self.cache[cache_key]['data']
                stale['stale'] = True
                return stale
            
            raise WeatherServiceError(f"Impossible de récupérer la météo: {str(e)}")
    
    def geocode(self, query):
        """Géocodage avec gestion erreurs"""
        if len(query) < 2:
            return []
        
        try:
            params = {
                'name': query,
                'count': 5,
                'language': 'fr',
                'format': 'json'
            }
            
            data = self._make_request(Config.GEO_API_URL, params)
            
            results = []
            if 'results' in data and data['results']:
                for r in data['results']:
                    results.append({
                        'name': r.get('name', ''),
                        'country': r.get('country', ''),
                        'admin1': r.get('admin1', ''),
                        'lat': r.get('latitude'),
                        'lon': r.get('longitude'),
                        'population': r.get('population', 0)
                    })
            
            return results
            
        except Exception as e:
            logger.error(f"Geocode error for '{query}': {e}")
            return []
    
    def _calculate_insights(self, data):
        """Calculs météo intelligents"""
        current = data.get('current', {})
        daily = data.get('daily', {})
        
        insights = {
            'rain_probability': 0,
            'comfort_index': 'confortable',
            'comfort_score': 7,
            'weather_advice': '',
            'uv_risk': 'faible',
            'uv_advice': '',
            'activity_score': 8,
            'activity_recommendation': '',
            'alerts': [],
            'clothing_advice': '',
            'health_advice': ''
        }
        
        # Température et humidité
        temp = current.get('temperature_2m', 20)
        humidity = current.get('relative_humidity_2m', 50)
        apparent = current.get('apparent_temperature', temp)
        wind = current.get('wind_speed_10m', 0)
        uv = current.get('uv_index', 0)
        
        # Probabilité de pluie
        if 'precipitation_probability' in current:
            insights['rain_probability'] = current['precipitation_probability']
        elif daily.get('precipitation_probability_max'):
            insights['rain_probability'] = daily['precipitation_probability_max'][0]
        
        # Indice de confort (formule améliorée)
        if temp > 35 or (temp > 30 and humidity > 70):
            insights['comfort_index'] = 'canicule'
            insights['comfort_score'] = 2
            insights['weather_advice'] = 'Restez hydraté et évitez le soleil entre 11h et 16h'
            insights['activity_score'] = 3
            insights['activity_recommendation'] = 'Activités intérieures recommandées'
            insights['clothing_advice'] = 'Vêtements légers, chapeau, crème solaire'
            insights['health_advice'] = 'Risque de coup de chaleur - soyez vigilant'
            insights['alerts'].append('🔥 Alerte canicule - Hydratation essentielle')
        elif temp > 30:
            insights['comfort_index'] = 'chaud'
            insights['comfort_score'] = 4
            insights['weather_advice'] = 'Chaleur importante - prévoyez de l\'eau'
            insights['activity_recommendation'] = 'Sport matinal ou nocturne conseillé'
        elif temp < 0:
            insights['comfort_index'] = 'glacial'
            insights['comfort_score'] = 2
            insights['weather_advice'] = 'Température dangereuse - couvrez-vous bien'
            insights['clothing_advice'] = 'Couches multiples, gants, bonnet, écharpe'
            insights['alerts'].append('❄️ Risque de gel - Protection obligatoire')
        elif temp < 10:
            insights['comfort_index'] = 'froid'
            insights['comfort_score'] = 4
            insights['weather_advice'] = 'Frais - veste recommandée'
            insights['clothing_advice'] = 'Veste chaude et pull recommandés'
        elif insights['rain_probability'] > 80:
            insights['comfort_index'] = 'pluvieux'
            insights['comfort_score'] = 3
            insights['weather_advice'] = 'Fortes pluies attendues - sortez couverts'
            insights['activity_score'] = 4
            insights['activity_recommendation'] = 'Activités extérieures déconseillées'
            insights['clothing_advice'] = 'Imperméable et parapluie indispensables'
        elif insights['rain_probability'] > 50:
            insights['comfort_index'] = 'risque_pluie'
            insights['comfort_score'] = 5
            insights['weather_advice'] = 'Risque de pluie - prévoyez un parapluie'
            insights['clothing_advice'] = 'Veste imperméable conseillée'
        elif 18 <= temp <= 26 and insights['rain_probability'] < 20 and wind < 20:
            insights['comfort_index'] = 'idéal'
            insights['comfort_score'] = 10
            insights['weather_advice'] = 'Conditions parfaites - profitez-en !'
            insights['activity_score'] = 10
            insights['activity_recommendation'] = 'Conditions optimales pour toutes activités'
            insights['clothing_advice'] = 'Tenue légère parfaite'
        else:
            insights['weather_advice'] = 'Conditions normales'
            insights['clothing_advice'] = 'Tenue adaptée à la saison'
        
        # Vent
        if wind > 40:
            insights['alerts'].append('💨 Vent fort - Attention aux objets volants')
            insights['activity_score'] -= 2
        elif wind > 20:
            insights['weather_advice'] += ' - Vent notable'
        
        # UV
        if uv > 10:
            insights['uv_risk'] = 'extrême'
            insights['uv_advice'] = 'Évitez toute exposition 11h-15h'
            insights['alerts'].append('☀️ UV extrêmes - Protection maximale requise')
        elif uv > 7:
            insights['uv_risk'] = 'très élevé'
            insights['uv_advice'] = 'Crème solaire SPF 50+ et chapeau obligatoires'
        elif uv > 5:
            insights['uv_risk'] = 'élevé'
            insights['uv_advice'] = 'Protection solaire recommandée'
        elif uv > 2:
            insights['uv_risk'] = 'modéré'
            insights['uv_advice'] = 'Crème solaire conseillée pour peau sensible'
        
        # Pression (indicateur de changement)
        pressure = current.get('pressure_msl', 1013)
        if pressure < 1000:
            insights['alerts'].append('📉 Basse pression - Changement météo probable')
        
        return insights

# Singleton
weather_service = WeatherService()
