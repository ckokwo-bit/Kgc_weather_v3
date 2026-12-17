import os
import sys

# Ajouter le dossier au path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from app import app as application

# Configuration production
os.environ['FLASK_ENV'] = 'production'

if __name__ == "__main__":
    application.run()
