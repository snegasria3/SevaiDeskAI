"""Vercel entry point. Every /api request is rewritten here."""

from backend.main import create_app

app = create_app()
