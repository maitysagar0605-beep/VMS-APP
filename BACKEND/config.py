import os
from dotenv import load_dotenv

load_dotenv()  # Loads BACKEND/.env locally; safely ignored on Render

DB_HOST = os.environ.get('DB_HOST', 'localhost')
IS_CLOUD_DB = DB_HOST not in ('localhost', '127.0.0.1')

DB_CONFIG = {
    'host': DB_HOST,
    'port': int(os.environ.get('DB_PORT', 3306)),
    'user': os.environ.get('DB_USER', 'root'),
    'password': os.environ.get('DB_PASSWORD', ''),
    'database': os.environ.get('DB_NAME', 'vms_db'),
    'raise_on_warnings': True,
    'ssl_disabled': not IS_CLOUD_DB,
}

if IS_CLOUD_DB:
    DB_CONFIG['ssl_verify_cert'] = True

EMAIL_CONFIG = {
    'smtp_server': os.environ.get('SMTP_SERVER', 'smtp.gmail.com'),
    'smtp_port': int(os.environ.get('SMTP_PORT', 587)),
    'smtp_login': os.environ.get('SMTP_LOGIN', os.environ.get('SENDER_EMAIL', '')),
    'sender_email': os.environ.get('SENDER_EMAIL', ''),
    'sender_password': os.environ.get('SENDER_PASSWORD', ''),
}