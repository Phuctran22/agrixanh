"""
AgriXanh Backend - Cấu hình hệ thống
"""
from pydantic_settings import BaseSettings
from typing import List, Literal


class Settings(BaseSettings):
    SQL_SERVER: str = r"localhost\SQLEXPRESS"
    SQL_ODBC_DRIVER: str = "ODBC Driver 18 for SQL Server"
    SQL_TRUST_SERVER_CERTIFICATE: bool = False
    SQL_SEED_DEMO_DATA: bool = False
    DB_NAME: str = "agrixanh_db"
    SECRET_KEY: str = "agrixanh-secret"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 10080  # 7 ngày
    GEMINI_API_KEY: str = ""
    CORS_ORIGINS: str = "http://localhost:5173,http://localhost:3000"
    APP_ENV: str = "development"
    PUBLIC_APP_URL: str = "http://localhost:5173"
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM: str = ""
    SHIPPING_DEMO: bool = False
    GHN_ENV: Literal["staging", "production"] = "staging"
    GHN_TOKEN: str = ""
    GHN_SHOP_ID: int = 0
    GHN_WEBHOOK_SECRET: str = ""
    GHN_ACCEPTS_FRESH: bool = False
    SHIPPING_DAMAGE_WINDOW_HOURS: int = 24
    SHIPPING_MAX_RETRIES: int = 2
    TRACE_DEVICE_ALERT_THRESHOLD: int = 25

    @property
    def cors_origins_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",")]

    class Config:
        env_file = ".env"
        extra = "ignore"


settings = Settings()
