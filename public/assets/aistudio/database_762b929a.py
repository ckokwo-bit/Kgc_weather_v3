# -*- coding: utf-8 -*-
"""
KGC-WEATHER v2.0 - Gestionnaire de Base de Données
Sécurité renforcée : tables admin, annonces, logs, bannissements, cache avancé
"""

import sqlite3
import json
import threading
import logging
import time
import os
from datetime import datetime, timedelta
from contextlib import contextmanager

from config import Config

logger = logging.getLogger(__name__)


class DatabaseManager:
    _instance = None
    _lock = threading.Lock()

    def __new__(cls):
        if cls._instance is None:
            with cls._lock:
                if cls._instance is None:
                    cls._instance = super().__new__(cls)
                    cls._instance._initialized = False
        return cls._instance

    def __init__(self, db_path=None):
        if self._initialized:
            return
        self.db_path = db_path or Config.DB_PATH
        self.local = threading.local()
        self._cache = {}
        self._cache_lock = threading.Lock()
        self.init_db()
        self._initialized = True
        logger.info(f"✅ DatabaseManager initialisé avec {self.db_path}")

    @contextmanager
    def get_connection(self):
        if not hasattr(self.local, 'connection') or self.local.connection is None:
            self.local.connection = sqlite3.connect(
                self.db_path,
                check_same_thread=False,
                timeout=30,
                isolation_level=None
            )
            self.local.connection.row_factory = sqlite3.Row
            self.local.connection.execute("PRAGMA foreign_keys = ON")
            self.local.connection.execute("PRAGMA journal_mode = WAL")
            self.local.connection.execute("PRAGMA synchronous = NORMAL")
            self.local.connection.execute("PRAGMA cache_size = -20000")
        try:
            yield self.local.connection
        except Exception as e:
            try:
                self.local.connection.rollback()
            except:
                pass
            logger.error(f"❌ Erreur DB: {e}")
            raise

    def close_connection(self):
        if hasattr(self.local, 'connection') and self.local.connection:
            try:
                self.local.connection.close()
            except:
                pass
            finally:
                self.local.connection = None

    def init_db(self):
        try:
            with self.get_connection() as conn:
                cursor = conn.cursor()

                # ========================================
                # TABLES EXISTANTES (météo)
                # ========================================
                cursor.execute('''
                    CREATE TABLE IF NOT EXISTS connections (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        ip TEXT NOT NULL,
                        user_agent TEXT,
                        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
                        endpoint TEXT,
                        city_searched TEXT,
                        country TEXT,
                        session_id TEXT,
                        response_time_ms INTEGER,
                        UNIQUE(session_id, timestamp)
                    )
                ''')

                cursor.execute('''
                    CREATE TABLE IF NOT EXISTS user_actions (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        connection_id INTEGER,
                        action_type TEXT NOT NULL,
                        action_details TEXT,
                        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
                        success BOOLEAN DEFAULT 1,
                        FOREIGN KEY (connection_id) REFERENCES connections(id) ON DELETE CASCADE
                    )
                ''')

                cursor.execute('''
                    CREATE TABLE IF NOT EXISTS system_errors (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        error_type TEXT NOT NULL,
                        error_message TEXT,
                        stack_trace TEXT,
                        user_ip TEXT,
                        endpoint TEXT,
                        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
                        resolved BOOLEAN DEFAULT 0
                    )
                ''')

                cursor.execute('''
                    CREATE TABLE IF NOT EXISTS api_cache (
                        cache_key TEXT PRIMARY KEY,
                        data TEXT NOT NULL,
                        expires_at DATETIME NOT NULL,
                        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                    )
                ''')

                cursor.execute('''
                    CREATE TABLE IF NOT EXISTS system_stats (
                        id INTEGER PRIMARY KEY CHECK (id = 1),
                        total_requests INTEGER DEFAULT 0,
                        total_errors INTEGER DEFAULT 0,
                        total_visits INTEGER DEFAULT 0,
                        total_unique_ips INTEGER DEFAULT 0,
                        last_restart DATETIME,
                        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                    )
                ''')

                cursor.execute('''
                    CREATE TABLE IF NOT EXISTS server_favorites (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        session_id TEXT NOT NULL,
                        city_name TEXT NOT NULL,
                        lat REAL NOT NULL,
                        lon REAL NOT NULL,
                        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                        UNIQUE(session_id, city_name)
                    )
                ''')

                cursor.execute('''
                    CREATE TABLE IF NOT EXISTS detailed_logs (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        log_level TEXT NOT NULL,
                        message TEXT NOT NULL,
                        module TEXT,
                        function TEXT,
                        line_number INTEGER,
                        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
                        session_id TEXT,
                        ip TEXT
                    )
                ''')

                # ========================================
                # NOUVELLES TABLES (sécurité / admin)
                # ========================================

                cursor.execute('''
                    CREATE TABLE IF NOT EXISTS announcements (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        type TEXT NOT NULL DEFAULT 'info',
                        message TEXT NOT NULL,
                        display_mode TEXT NOT NULL DEFAULT 'banner',
                        scope TEXT NOT NULL DEFAULT 'all',
                        city_filter TEXT,
                        start_time DATETIME,
                        end_time DATETIME,
                        is_active BOOLEAN DEFAULT 1,
                        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                        created_by TEXT,
                        updated_at DATETIME
                    )
                ''')

                cursor.execute('''
                    CREATE TABLE IF NOT EXISTS admin_login_attempts (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        ip TEXT NOT NULL,
                        username TEXT,
                        user_agent TEXT,
                        success BOOLEAN DEFAULT 0,
                        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
                    )
                ''')

                cursor.execute('''
                    CREATE TABLE IF NOT EXISTS banned_ips (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        ip TEXT NOT NULL UNIQUE,
                        reason TEXT,
                        ban_type TEXT DEFAULT 'temporary',
                        banned_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                        expires_at DATETIME,
                        banned_by TEXT,
                        is_active BOOLEAN DEFAULT 1
                    )
                ''')

                cursor.execute('''
                    CREATE TABLE IF NOT EXISTS admin_logs (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        admin_user TEXT,
                        action_type TEXT NOT NULL,
                        action_details TEXT,
                        ip TEXT,
                        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
                    )
                ''')

                cursor.execute('''
                    CREATE TABLE IF NOT EXISTS maintenance_mode (
                        id INTEGER PRIMARY KEY CHECK (id = 1),
                        is_active BOOLEAN DEFAULT 0,
                        message TEXT,
                        start_time DATETIME,
                        end_time DATETIME,
                        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                    )
                ''')

                # Table des feedbacks utilisateur (pour améliorer la précision)
                cursor.execute('''
                    CREATE TABLE IF NOT EXISTS user_feedback (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        session_id TEXT,
                        ip TEXT,
                        city TEXT,
                        feedback_type TEXT,
                        expected TEXT,
                        actual TEXT,
                        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                    )
                ''')

                # ========================================
                # MIGRATIONS (colonnes manquantes)
                # ========================================
                self._migrate_table(cursor, 'connections', [
                    ('response_time_ms', 'INTEGER'),
                    ('country', 'TEXT')
                ])
                self._migrate_table(cursor, 'user_actions', [
                    ('success', 'BOOLEAN DEFAULT 1')
                ])
                self._migrate_table(cursor, 'system_errors', [
                    ('resolved', 'BOOLEAN DEFAULT 0'),
                    ('endpoint', 'TEXT')
                ])

                # ========================================
                # INDEX
                # ========================================
                indexes = [
                    ('idx_conn_time', 'connections', 'timestamp'),
                    ('idx_conn_ip', 'connections', 'ip'),
                    ('idx_conn_session', 'connections', 'session_id'),
                    ('idx_conn_city', 'connections', 'city_searched'),
                    ('idx_actions_time', 'user_actions', 'timestamp'),
                    ('idx_actions_type', 'user_actions', 'action_type'),
                    ('idx_actions_conn', 'user_actions', 'connection_id'),
                    ('idx_errors_time', 'system_errors', 'timestamp'),
                    ('idx_errors_resolved', 'system_errors', 'resolved'),
                    ('idx_errors_type', 'system_errors', 'error_type'),
                    ('idx_cache_expires', 'api_cache', 'expires_at'),
                    ('idx_logs_time', 'detailed_logs', 'timestamp'),
                    ('idx_logs_level', 'detailed_logs', 'log_level'),
                    ('idx_announcements_active', 'announcements', 'is_active'),
                    ('idx_announcements_scope', 'announcements', 'scope'),
                    ('idx_login_attempts_ip', 'admin_login_attempts', 'ip'),
                    ('idx_login_attempts_time', 'admin_login_attempts', 'timestamp'),
                    ('idx_banned_ips_ip', 'banned_ips', 'ip'),
                    ('idx_banned_ips_active', 'banned_ips', 'is_active'),
                    ('idx_admin_logs_time', 'admin_logs', 'timestamp'),
                    ('idx_admin_logs_action', 'admin_logs', 'action_type'),
                    ('idx_feedback_time', 'user_feedback', 'created_at'),
                    ('idx_feedback_city', 'user_feedback', 'city')
                ]
                for idx_name, table, column in indexes:
                    try:
                        cursor.execute(f'CREATE INDEX IF NOT EXISTS {idx_name} ON {table}({column})')
                    except Exception as e:
                        logger.warning(f"⚠️ Index {idx_name} ignoré: {e}")

                # Initialiser les stats système
                cursor.execute('''
                    INSERT OR IGNORE INTO system_stats (id, last_restart)
                    VALUES (1, ?)
                ''', (datetime.now().isoformat(),))

                # Initialiser le mode maintenance
                cursor.execute('''
                    INSERT OR IGNORE INTO maintenance_mode (id, is_active, message)
                    VALUES (1, 0, NULL)
                ''')

                conn.commit()
                logger.info("✅ Base de données initialisée avec succès (v2.0)")

        except Exception as e:
            logger.error(f"❌ Erreur initialisation DB: {e}")
            raise

    def _migrate_table(self, cursor, table, columns):
        try:
            cursor.execute(f"PRAGMA table_info({table})")
            existing = {col[1] for col in cursor.fetchall()}
            for col_name, col_type in columns:
                if col_name not in existing:
                    try:
                        cursor.execute(f"ALTER TABLE {table} ADD COLUMN {col_name} {col_type}")
                        logger.info(f"✅ Migration: colonne '{col_name}' ajoutée à {table}")
                    except sqlite3.OperationalError as e:
                        if 'duplicate column' not in str(e).lower():
                            logger.warning(f"⚠️ Migration colonne {col_name} sur {table}: {e}")
        except Exception as e:
            logger.error(f"❌ Erreur migration table {table}: {e}")

    # ========================================
    # LOGGING
    # ========================================
    def log_connection(self, ip, user_agent, endpoint, city=None, country=None, session_id=None, response_time=0):
        try:
            with self.get_connection() as conn:
                cursor = conn.cursor()
                cursor.execute('''
                    INSERT INTO connections
                    (ip, user_agent, timestamp, endpoint, city_searched, country, session_id, response_time_ms)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                ''', (ip, user_agent[:500] if user_agent else None,
                      datetime.now(), endpoint, city, country, session_id, response_time))
                conn_id = cursor.lastrowid
                cursor.execute('''
                    UPDATE system_stats
                    SET total_requests = total_requests + 1,
                        total_visits = total_visits + 1,
                        updated_at = ?
                    WHERE id = 1
                ''', (datetime.now().isoformat(),))
                cursor.execute('''
                    SELECT COUNT(DISTINCT ip) FROM connections
                ''')
                unique_ips = cursor.fetchone()[0]
                cursor.execute('''
                    UPDATE system_stats SET total_unique_ips = ? WHERE id = 1
                ''', (unique_ips,))
                conn.commit()
                return conn_id
        except Exception as e:
            logger.error(f"❌ Erreur log connexion: {e}")
            return None

    def log_action(self, connection_id, action_type, details=None, success=True):
        try:
            with self.get_connection() as conn:
                cursor = conn.cursor()
                cursor.execute('''
                    INSERT INTO user_actions (connection_id, action_type, action_details, timestamp, success)
                    VALUES (?, ?, ?, ?, ?)
                ''', (connection_id, action_type,
                      json.dumps(details) if details else None,
                      datetime.now(), success))
                conn.commit()
                return True
        except Exception as e:
            logger.error(f"❌ Erreur log action: {e}")
            return False

    def log_error(self, error_type, message, stack_trace=None, user_ip=None, endpoint=None):
        try:
            with self.get_connection() as conn:
                cursor = conn.cursor()
                message = str(message)[:1000] if message else None
                stack_trace = str(stack_trace)[:2000] if stack_trace else None
                cursor.execute('''
                    INSERT INTO system_errors
                    (error_type, error_message, stack_trace, user_ip, endpoint, timestamp)
                    VALUES (?, ?, ?, ?, ?, ?)
                ''', (error_type, message, stack_trace, user_ip, endpoint, datetime.now()))
                cursor.execute('''
                    UPDATE system_stats
                    SET total_errors = total_errors + 1, updated_at = ? WHERE id = 1
                ''', (datetime.now().isoformat(),))
                conn.commit()
                return True
        except Exception as e:
            logger.error(f"❌ Erreur log erreur: {e}")
            return False

    # ========================================
    # CACHE AMÉLIORÉ (avec allow_expired)
    # ========================================
    def get_cache(self, key, allow_expired=False):
        """Récupère une entrée cache. Si allow_expired=True, retourne même expiré."""
        try:
            # Vérifier d'abord le cache mémoire
            with self._cache_lock:
                if key in self._cache:
                    entry = self._cache[key]
                    if entry['expires'] > time.time():
                        return entry['data']
                    elif allow_expired:
                        return entry['data']
                    else:
                        del self._cache[key]
            # Sinon, interroger la base de données
            with self.get_connection() as conn:
                cursor = conn.cursor()
                if allow_expired:
                    cursor.execute('SELECT data, expires_at FROM api_cache WHERE cache_key = ?', (key,))
                else:
                    cursor.execute('SELECT data FROM api_cache WHERE cache_key = ? AND expires_at > ?',
                                   (key, datetime.now()))
                result = cursor.fetchone()
                if result:
                    data = json.loads(result['data'])
                    # Mettre en cache mémoire même si expiré (avec expiration future courte)
                    ttl = 300  # 5 minutes pour le cache mémoire
                    expires_ts = time.time() + ttl
                    with self._cache_lock:
                        self._cache[key] = {'data': data, 'expires': expires_ts}
                    return data
            return None
        except Exception as e:
            logger.error(f"❌ Erreur lecture cache: {e}")
            return None

    def set_cache(self, key, data, ttl_seconds=1800):
        try:
            expires_timestamp = time.time() + ttl_seconds
            expires_db = datetime.fromtimestamp(expires_timestamp)
            with self._cache_lock:
                self._cache[key] = {'data': data, 'expires': expires_timestamp}
            with self.get_connection() as conn:
                cursor = conn.cursor()
                cursor.execute('''
                    INSERT OR REPLACE INTO api_cache (cache_key, data, expires_at)
                    VALUES (?, ?, ?)
                ''', (key, json.dumps(data), expires_db))
                conn.commit()
            return True
        except Exception as e:
            logger.error(f"❌ Erreur écriture cache: {e}")
            return False

    def clean_cache(self, older_than_days=7):
        """Supprime les entrées expirées et celles plus vieilles que older_than_days."""
        try:
            with self.get_connection() as conn:
                cursor = conn.cursor()
                # Supprimer les entrées expirées
                cursor.execute('DELETE FROM api_cache WHERE expires_at < ?', (datetime.now(),))
                deleted_expired = cursor.rowcount
                # Supprimer les entrées trop anciennes (même non expirées, pour éviter l'accumulation)
                cutoff = datetime.now() - timedelta(days=older_than_days)
                cursor.execute('DELETE FROM api_cache WHERE created_at < ?', (cutoff,))
                deleted_old = cursor.rowcount
                conn.commit()
            # Nettoyer le cache mémoire
            with self._cache_lock:
                now = time.time()
                expired = [k for k, v in self._cache.items() if v['expires'] < now]
                for k in expired:
                    del self._cache[k]
            if deleted_expired or deleted_old:
                logger.info(f"🧹 Cache nettoyé: {deleted_expired} expirés, {deleted_old} anciens")
            return True
        except Exception as e:
            logger.error(f"❌ Erreur nettoyage cache: {e}")
            return False

    # ========================================
    # FEEDBACK UTILISATEUR
    # ========================================
    def add_feedback(self, session_id, ip, city, feedback_type, expected, actual):
        try:
            with self.get_connection() as conn:
                cursor = conn.cursor()
                cursor.execute('''
                    INSERT INTO user_feedback (session_id, ip, city, feedback_type, expected, actual)
                    VALUES (?, ?, ?, ?, ?, ?)
                ''', (session_id, ip, city, feedback_type, expected, actual))
                conn.commit()
                return cursor.lastrowid
        except Exception as e:
            logger.error(f"❌ Erreur enregistrement feedback: {e}")
            return None

    # ========================================
    # NOUVELLES FONCTIONS ADMIN / SÉCURITÉ
    # ========================================

    # ---------- Annonces ----------
    def create_announcement(self, type, message, display_mode='banner', scope='all',
                            city_filter=None, start_time=None, end_time=None, created_by=None):
        try:
            with self.get_connection() as conn:
                cursor = conn.cursor()
                cursor.execute('''
                    INSERT INTO announcements
                    (type, message, display_mode, scope, city_filter, start_time, end_time, created_by)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                ''', (type, message, display_mode, scope, city_filter, start_time, end_time, created_by))
                conn.commit()
                return cursor.lastrowid
        except Exception as e:
            logger.error(f"❌ Erreur création annonce: {e}")
            return None

    def get_active_announcements(self, city=None):
        """Récupère les annonces actives. Corrigé : suppression des microsecondes pour la comparaison."""
        try:
            with self.get_connection() as conn:
                cursor = conn.cursor()
                # Supprimer les microsecondes pour éviter les problèmes de comparaison SQLite
                now = datetime.now().replace(microsecond=0).isoformat()
                query = '''
                    SELECT * FROM announcements
                    WHERE is_active = 1
                    AND (start_time IS NULL OR start_time <= ?)
                    AND (end_time IS NULL OR end_time >= ?)
                '''
                params = [now, now]
                if city:
                    query += " AND (scope = 'all' OR (scope = 'city' AND city_filter = ?))"
                    params.append(city)
                else:
                    query += " AND scope = 'all'"
                query += " ORDER BY created_at DESC"
                cursor.execute(query, params)
                return [dict(row) for row in cursor.fetchall()]
        except Exception as e:
            logger.error(f"❌ Erreur récupération annonces: {e}")
            return []

    def get_all_announcements(self, limit=50):
        try:
            with self.get_connection() as conn:
                cursor = conn.cursor()
                cursor.execute('''
                    SELECT * FROM announcements ORDER BY created_at DESC LIMIT ?
                ''', (limit,))
                return [dict(row) for row in cursor.fetchall()]
        except Exception as e:
            logger.error(f"❌ Erreur récupération annonces: {e}")
            return []

    def update_announcement(self, announcement_id, **kwargs):
        try:
            with self.get_connection() as conn:
                cursor = conn.cursor()
                allowed = ['type', 'message', 'display_mode', 'scope', 'city_filter',
                           'start_time', 'end_time', 'is_active']
                updates = []
                values = []
                for k, v in kwargs.items():
                    if k in allowed:
                        updates.append(f"{k} = ?")
                        values.append(v)
                if updates:
                    updates.append("updated_at = ?")
                    values.append(datetime.now().isoformat())
                    values.append(announcement_id)
                    cursor.execute(f'''
                        UPDATE announcements SET {', '.join(updates)} WHERE id = ?
                    ''', values)
                    conn.commit()
                    return cursor.rowcount > 0
                return False
        except Exception as e:
            logger.error(f"❌ Erreur mise à jour annonce: {e}")
            return False

    def delete_announcement(self, announcement_id):
        try:
            with self.get_connection() as conn:
                cursor = conn.cursor()
                cursor.execute('DELETE FROM announcements WHERE id = ?', (announcement_id,))
                conn.commit()
                return cursor.rowcount > 0
        except Exception as e:
            logger.error(f"❌ Erreur suppression annonce: {e}")
            return False

    # ---------- Tentatives de connexion admin ----------
    def log_admin_attempt(self, ip, username=None, user_agent=None, success=False):
        try:
            with self.get_connection() as conn:
                cursor = conn.cursor()
                cursor.execute('''
                    INSERT INTO admin_login_attempts (ip, username, user_agent, success, timestamp)
                    VALUES (?, ?, ?, ?, ?)
                ''', (ip, username, user_agent[:500] if user_agent else None, success, datetime.now()))
                conn.commit()
                return cursor.lastrowid
        except Exception as e:
            logger.error(f"❌ Erreur log tentative admin: {e}")
            return None

    def get_failed_attempts_count(self, ip, since_minutes=15):
        try:
            with self.get_connection() as conn:
                cursor = conn.cursor()
                cutoff = datetime.now() - timedelta(minutes=since_minutes)
                cursor.execute('''
                    SELECT COUNT(*) FROM admin_login_attempts
                    WHERE ip = ? AND success = 0 AND timestamp > ?
                ''', (ip, cutoff.isoformat()))
                return cursor.fetchone()[0]
        except Exception as e:
            logger.error(f"❌ Erreur comptage tentatives: {e}")
            return 0

    def get_total_failed_attempts(self, ip):
        try:
            with self.get_connection() as conn:
                cursor = conn.cursor()
                cursor.execute('''
                    SELECT COUNT(*) FROM admin_login_attempts
                    WHERE ip = ? AND success = 0
                ''', (ip,))
                return cursor.fetchone()[0]
        except Exception as e:
            logger.error(f"❌ Erreur total tentatives: {e}")
            return 0

    # ---------- Gestion des IP bannies ----------
    def ban_ip(self, ip, reason=None, ban_type='temporary', duration_minutes=None, banned_by=None):
        try:
            with self.get_connection() as conn:
                cursor = conn.cursor()
                expires_at = None
                if ban_type == 'temporary' and duration_minutes:
                    expires_at = (datetime.now() + timedelta(minutes=duration_minutes)).isoformat()
                cursor.execute('''
                    INSERT OR REPLACE INTO banned_ips
                    (ip, reason, ban_type, banned_at, expires_at, banned_by, is_active)
                    VALUES (?, ?, ?, ?, ?, ?, 1)
                ''', (ip, reason, ban_type, datetime.now().isoformat(), expires_at, banned_by))
                conn.commit()
                return True
        except Exception as e:
            logger.error(f"❌ Erreur bannissement IP: {e}")
            return False

    def unban_ip(self, ip):
        try:
            with self.get_connection() as conn:
                cursor = conn.cursor()
                cursor.execute('UPDATE banned_ips SET is_active = 0 WHERE ip = ?', (ip,))
                conn.commit()
                return cursor.rowcount > 0
        except Exception as e:
            logger.error(f"❌ Erreur débannissement IP: {e}")
            return False

    def is_ip_banned(self, ip):
        try:
            with self.get_connection() as conn:
                cursor = conn.cursor()
                now = datetime.now().isoformat()
                cursor.execute('''
                    SELECT * FROM banned_ips
                    WHERE ip = ? AND is_active = 1
                    AND (expires_at IS NULL OR expires_at > ?)
                ''', (ip, now))
                return cursor.fetchone() is not None
        except Exception as e:
            logger.error(f"❌ Erreur vérification bannissement: {e}")
            return False

    def get_banned_ips(self, active_only=True):
        try:
            with self.get_connection() as conn:
                cursor = conn.cursor()
                if active_only:
                    now = datetime.now().isoformat()
                    cursor.execute('''
                        SELECT * FROM banned_ips
                        WHERE is_active = 1 AND (expires_at IS NULL OR expires_at > ?)
                        ORDER BY banned_at DESC
                    ''', (now,))
                else:
                    cursor.execute('SELECT * FROM banned_ips ORDER BY banned_at DESC')
                return [dict(row) for row in cursor.fetchall()]
        except Exception as e:
            logger.error(f"❌ Erreur récupération IP bannies: {e}")
            return []

    # ---------- Logs admin ----------
    def log_admin_action(self, admin_user, action_type, details=None, ip=None):
        try:
            with self.get_connection() as conn:
                cursor = conn.cursor()
                cursor.execute('''
                    INSERT INTO admin_logs (admin_user, action_type, action_details, ip, timestamp)
                    VALUES (?, ?, ?, ?, ?)
                ''', (admin_user, action_type, json.dumps(details) if details else None, ip, datetime.now()))
                conn.commit()
                return True
        except Exception as e:
            logger.error(f"❌ Erreur log admin: {e}")
            return False

    def get_admin_logs(self, limit=100, action_type=None):
        try:
            with self.get_connection() as conn:
                cursor = conn.cursor()
                if action_type:
                    cursor.execute('''
                        SELECT * FROM admin_logs WHERE action_type = ?
                        ORDER BY timestamp DESC LIMIT ?
                    ''', (action_type, limit))
                else:
                    cursor.execute('SELECT * FROM admin_logs ORDER BY timestamp DESC LIMIT ?', (limit,))
                return [dict(row) for row in cursor.fetchall()]
        except Exception as e:
            logger.error(f"❌ Erreur récupération logs admin: {e}")
            return []

    def get_admin_login_attempts(self, limit=100, ip=None):
        try:
            with self.get_connection() as conn:
                cursor = conn.cursor()
                if ip:
                    cursor.execute('''
                        SELECT * FROM admin_login_attempts WHERE ip = ?
                        ORDER BY timestamp DESC LIMIT ?
                    ''', (ip, limit))
                else:
                    cursor.execute('SELECT * FROM admin_login_attempts ORDER BY timestamp DESC LIMIT ?', (limit,))
                return [dict(row) for row in cursor.fetchall()]
        except Exception as e:
            logger.error(f"❌ Erreur récupération tentatives: {e}")
            return []

    # ---------- Maintenance mode ----------
    def set_maintenance_mode(self, active, message=None, end_time=None):
        try:
            with self.get_connection() as conn:
                cursor = conn.cursor()
                cursor.execute('''
                    UPDATE maintenance_mode
                    SET is_active = ?, message = ?, end_time = ?, updated_at = ?
                    WHERE id = 1
                ''', (active, message, end_time, datetime.now().isoformat()))
                conn.commit()
                return True
        except Exception as e:
            logger.error(f"❌ Erreur mode maintenance: {e}")
            return False

    def get_maintenance_mode(self):
        try:
            with self.get_connection() as conn:
                cursor = conn.cursor()
                cursor.execute('SELECT * FROM maintenance_mode WHERE id = 1')
                row = cursor.fetchone()
                return dict(row) if row else {'is_active': False, 'message': None}
        except Exception as e:
            logger.error(f"❌ Erreur récupération mode maintenance: {e}")
            return {'is_active': False, 'message': None}

    # ---------- Statistiques admin ----------
    def get_admin_stats(self):
        try:
            with self.get_connection() as conn:
                cursor = conn.cursor()
                stats = {}
                cursor.execute('SELECT COUNT(*) FROM connections')
                stats['total_visits'] = cursor.fetchone()[0] or 0
                cursor.execute('SELECT COUNT(*) FROM connections WHERE timestamp > datetime("now", "-1 day")')
                stats['visits_today'] = cursor.fetchone()[0] or 0
                cursor.execute('SELECT COUNT(*) FROM system_errors WHERE resolved = 0')
                stats['unresolved_errors'] = cursor.fetchone()[0] or 0
                cursor.execute('SELECT COUNT(*) FROM announcements WHERE is_active = 1')
                stats['active_announcements'] = cursor.fetchone()[0] or 0
                cursor.execute('SELECT COUNT(*) FROM banned_ips WHERE is_active = 1')
                stats['banned_ips'] = cursor.fetchone()[0] or 0
                cursor.execute('''
                    SELECT COUNT(*) FROM admin_login_attempts
                    WHERE success = 0 AND timestamp > datetime("now", "-1 day")
                ''')
                stats['failed_logins_today'] = cursor.fetchone()[0] or 0
                return stats
        except Exception as e:
            logger.error(f"❌ Erreur stats admin: {e}")
            return {}

    # ========================================
    # STATISTIQUES GÉNÉRALES
    # ========================================
    def get_stats(self, limit=100):
        try:
            with self.get_connection() as conn:
                cursor = conn.cursor()
                cursor.execute('SELECT COUNT(*) FROM connections')
                total_visits = cursor.fetchone()[0] or 0
                cursor.execute('SELECT COUNT(DISTINCT ip) FROM connections')
                unique_visitors = cursor.fetchone()[0] or 0
                cursor.execute('SELECT COUNT(*) FROM connections WHERE timestamp > datetime("now", "-1 day")')
                visits_today = cursor.fetchone()[0] or 0
                cursor.execute('SELECT COUNT(*) FROM connections WHERE timestamp > datetime("now", "-7 days")')
                visits_week = cursor.fetchone()[0] or 0
                cursor.execute('''
                    SELECT city_searched, COUNT(*) as count
                    FROM connections WHERE city_searched IS NOT NULL AND city_searched != ''
                    GROUP BY city_searched ORDER BY count DESC LIMIT 10
                ''')
                top_cities = cursor.fetchall()
                cursor.execute('''
                    SELECT c.*, COUNT(a.id) as action_count
                    FROM connections c LEFT JOIN user_actions a ON c.id = a.connection_id
                    GROUP BY c.id ORDER BY c.timestamp DESC LIMIT ?
                ''', (limit,))
                recent_connections = cursor.fetchall()
                cursor.execute('''
                    SELECT * FROM system_errors WHERE resolved = 0
                    ORDER BY timestamp DESC LIMIT 30
                ''')
                recent_errors = cursor.fetchall()
                cursor.execute('SELECT * FROM system_stats WHERE id = 1')
                sys_stats = cursor.fetchone()
                return {
                    'total_visits': total_visits,
                    'unique_visitors': unique_visitors,
                    'visits_today': visits_today,
                    'visits_week': visits_week,
                    'top_cities': [(row[0], row[1]) for row in top_cities] if top_cities else [],
                    'recent_connections': [dict(row) for row in recent_connections],
                    'recent_errors': [dict(row) for row in recent_errors],
                    'system_stats': dict(sys_stats) if sys_stats else {},
                    'cache_size': len(self._cache)
                }
        except Exception as e:
            logger.error(f"❌ Erreur récupération stats: {e}")
            return {'total_visits': 0, 'unique_visitors': 0, 'visits_today': 0, 'visits_week': 0,
                    'top_cities': [], 'recent_connections': [], 'recent_errors': [], 'system_stats': {}, 'cache_size': 0}

    def resolve_error(self, error_id):
        try:
            with self.get_connection() as conn:
                cursor = conn.cursor()
                cursor.execute('UPDATE system_errors SET resolved = 1 WHERE id = ?', (error_id,))
                conn.commit()
                return cursor.rowcount > 0
        except Exception as e:
            logger.error(f"❌ Erreur résolution: {e}")
            return False

    def vacuum(self):
        try:
            with self.get_connection() as conn:
                conn.execute("VACUUM")
                logger.info("✅ Base de données optimisée (VACUUM)")
                return True
        except Exception as e:
            logger.error(f"❌ Erreur VACUUM: {e}")
            return False

    def get_db_size(self):
        try:
            if os.path.exists(self.db_path):
                size_bytes = os.path.getsize(self.db_path)
                return round(size_bytes / (1024 * 1024), 2)
        except:
            pass
        return 0


# Instance singleton
db = DatabaseManager()

import atexit
@atexit.register
def cleanup():
    try:
        db.close_connection()
        logger.info("✅ Connexions DB fermées")
    except:
        pass