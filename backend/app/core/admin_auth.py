"""Guards the private admin endpoints with one shared password.

The site has no user accounts; its only admin is its owner, who sets
ADMIN_PASSWORD on the server. Until that is done the endpoints are off.
"""
from __future__ import annotations

import hmac
from urllib.parse import unquote

from fastapi import Depends, Header, HTTPException

from app.core.config import Settings, get_settings

# Long enough that guessing over the network is hopeless, which is why
# there is no lockout: a lockout would let a stranger shut the owner out.
MIN_PASSWORD_LENGTH = 16


def require_admin(
    x_admin_password: str = Header(default=""),
    settings: Settings = Depends(get_settings),
) -> None:
    password = settings.admin_password or ""
    if len(password) < MIN_PASSWORD_LENGTH:
        raise HTTPException(
            status_code=503,
            detail=f"This page is switched off. Set ADMIN_PASSWORD (at least {MIN_PASSWORD_LENGTH} characters) "
            "on the server to turn it on.",
        )
    # Sent percent-encoded, because an HTTP header cannot carry every character.
    if not hmac.compare_digest(unquote(x_admin_password).encode(), password.encode()):
        raise HTTPException(status_code=401, detail="Wrong password.")
