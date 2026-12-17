import sqlite3
import json
import logging
from datetime import datetime
from functools import wraps
import threading

# Configuration logging console
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger('KGCWeather')

class DatabaseLogger:
    _instance = None
    _lock = threading.Lock()
    
    def __new__(cls):
        if cls._instance is None:
            with cls._lock:
                if cls._instance is None:
                    cls._instance = super().__new__(cls)
                    cls._instance._initialized = False
        return cls._instance
    
    def __init__(self):
        if self._initialized:
            return
        self.db_path = Config.DB_PATH
        self._init_db()
        self._initialized = True
    
    def _get_connection(self):
        return sqlite3.connect(self.db_path, check_same_thread=False)
    
    def _init_db(self):
        try:
            conn = self._get_connection()
            c = conn.cursor()
            
            c.executescript('''
                CREATE TABLE IF NOT EXISTS connections (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    ip TEXT,
                    user_agent TEXT,
                    timestamp TEXT,
                    endpoint TEXT,
                    city_searched TEXT,
                    country TEXT,
                    session_id TEXT,
                    response_time_ms INTEGER
                );
                
                CREATE INDEX IF NOT EXISTS idx_conn_time ON connections(timestamp);
                CREATE INDEX IF NOT EXISTS idx_conn_ip ON connections(ip);
                
                CREATE TABLE IF NOT EXISTS actions (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    connection_id INTEGER,
                    action_type TEXT,
                    details TEXT,
                    timestamp TEXT,
                    success BOOLEAN
                );
                
                CREATE INDEX IF NOT EXISTS idx_action_time ON actions(timestamp);
                
                CREATE TABLE IF NOT EXISTS errors (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    error_type TEXT,
                    error_message TEXT,
                    stack_trace TEXT,
                    timestamp TEXT,
                    ip TEXT,
                    endpoint TEXT,
                    resolved BOOLEAN DEFAULT 0
                );
                
                CREATE INDEX IF NOT EXISTS idx_error_time ON errors(timestamp);
                
                CREATE TABLE IF NOT EXISTS weather_cache (
                    city TEXT PRIMARY KEY,
                    data TEXT,
                    timestamp TEXT,
                    expires_at TEXT
                );
                
                CREATE TABLE IF NOT EXISTS system_stats (
                    id INTEGER PRIMARY KEY,
                    total_requests INTEGER DEFAULT 0,
                    total_errors INTEGER DEFAULT 0,
                    last_restart TEXT
                );
                
                INSERT OR IGNORE INTO system_stats (id, last_restart) 
                VALUES (1, ?);
            ''', (datetime.now().isoformat(),))
            
            conn.commit()
            conn.close()
            logger.info("Database initialized successfully")
        except Exception as e:
            logger.error(f"Database initialization error: {e}")
            raise
    
    def log_connection(self, ip, user_agent, endpoint, city=None, country=None, 
                      session_id=None, response_time=0):
        try:
            conn = self._get_connection()
            c = conn.cursor()
            timestamp = datetime.now().isoformat()
            
            c.execute('''
                INSERT INTO connections 
                (ip, user_agent, timestamp, endpoint, city_searched, country, session_id, response_time_ms)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ''', (ip, user_agent, timestamp, endpoint, city, country, session_id, response_time))
            
            conn_id = c.lastrowid
            
            # Update stats
            c.execute('UPDATE system_stats SET total_requests = total_requests + 1 WHERE id = 1')
            
            conn.commit()
            conn.close()
            return conn_id
        except Exception as e:
            logger.error(f"Log connection error: {e}")
            return None
    
    def log_action(self, conn_id, action_type, details, success=True):
        try:
            conn = self._get_connection()
            c = conn.cursor()
            timestamp = datetime.now().isoformat()
            
            c.execute('''
                INSERT INTO actions (connection_id, action_type, details, timestamp, success)
                VALUES (?, ?, ?, ?, ?)
            ''', (conn_id, action_type, json.dumps(details), timestamp, success))
            
            conn.commit()
            conn.close()
        except Exception as e:
            logger.error(f"Log action error: {e}")
    
    def log_error(self, error_type, error_message, stack_trace=None, ip=None, endpoint=None):
        try:
            conn = self._get_connection()
            c = conn.cursor()
            timestamp = datetime.now().isoformat()
            
            c.execute('''
                INSERT INTO errors (error_type, error_message, stack_trace, timestamp, ip, endpoint)
                VALUES (?, ?, ?, ?, ?, ?)
            ''', (error_type, str(error_message), stack_trace, timestamp, ip, endpoint))
            
            # Update stats
            c.execute('UPDATE system_stats SET total_errors = total_errors + 1 WHERE id = 1')
            
            conn.commit()
            conn.close()
            logger.error(f"Error logged: {error_type} - {error_message}")
        except Exception as e:
            logger.critical(f"Failed to log error: {e}")
    
    def get_stats(self, limit=100):
        try:
            conn = self._get_connection()
            c = conn.cursor()
            
            # Stats générales
            c.execute('SELECT total_requests, total_errors FROM system_stats WHERE id = 1')
            stats_row = c.fetchone()
            
            c.execute('SELECT COUNT(*) FROM connections')
            total_visits = c.fetchone()[0]
            
            c.execute('SELECT COUNT(DISTINCT ip) FROM connections')
            unique_visitors = c.fetchone()[0]
            
            c.execute('''
                SELECT COUNT(*) FROM connections 
                WHERE timestamp > datetime('now', '-1 day')
            ''')
            visits_today = c.fetchone()[0]
            
            c.execute('''
                SELECT city_searched, COUNT(*) as count 
                FROM connections 
                WHERE city_searched IS NOT NULL 
                GROUP BY city_searched 
                ORDER BY count DESC 
                LIMIT 10
            ''')
            top_cities = c.fetchall()
            
            c.execute('''
                SELECT * FROM connections 
                ORDER BY timestamp DESC 
                LIMIT ?
            ''', (limit,))
            recent_connections = c.fetchall()
            
            c.execute('''
                SELECT * FROM errors 
                WHERE resolved = 0
                ORDER BY timestamp DESC 
                LIMIT ?
            ''', (limit,))
            recent_errors = c.fetchall()
            
            c.execute('SELECT COUNT(*) FROM errors WHERE resolved = 0')
            unresolved_errors = c.fetchone()[0]
            
            conn.close()
            
            return {
                'total_requests': stats_row[0] if stats_row else 0,
                'total_errors': stats_row[1] if stats_row else 0,
                'total_visits': total_visits,
                'unique_visitors': unique_visitors,
                'visits_today': visits_today,
                'unresolved_errors': unresolved_errors,
                'top_cities': top_cities,
                'recent_connections': recent_connections,
                'recent_errors': recent_errors
            }
        except Exception as e:
            logger.error(f"Get stats error: {e}")
            return {
                'total_visits': 0, 'unique_visitors': 0, 'visits_today': 0,
                'top_cities': [], 'recent_connections': [], 'recent_errors': [],
                'error': str(e)
            }
    
    def resolve_error(self, error_id):
        try:
            conn = self._get_connection()
            c = conn.cursor()
            c.execute('UPDATE errors SET resolved = 1 WHERE id = ?', (error_id,))
            conn.commit()
            conn.close()
            return True
        except Exception as e:
            logger.error(f"Resolve error failed: {e}")
            return False

# Singleton instance
db_logger = DatabaseLogger()
