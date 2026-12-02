import os
import time
from functools import wraps

import jwt
from flask import g, jsonify, request

import supabase_admin

SUPABASE_URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
ALLOWED_ALGORITHMS = ["ES256", "RS256"]

# Only for local development and unit tests; must stay on in production,
# where the 0004_login_codes migration also enforces it in the database.
REQUIRE_LOGIN_CODE = os.environ.get("REQUIRE_LOGIN_CODE", "true").lower() != "false"
VERIFIED_CACHE_SECONDS = 300
_verified_cache = {}

_jwk_client = None


def _jwks_url():
    return f"{SUPABASE_URL}/auth/v1/.well-known/jwks.json"


def _issuer():
    return f"{SUPABASE_URL}/auth/v1"


def _get_jwk_client():
    global _jwk_client
    if _jwk_client is None:
        _jwk_client = jwt.PyJWKClient(_jwks_url())
    return _jwk_client


def _get_signing_key(token):
    return _get_jwk_client().get_signing_key_from_jwt(token).key


def verify_access_token(token):
    signing_key = _get_signing_key(token)
    return jwt.decode(
        token,
        signing_key,
        algorithms=ALLOWED_ALGORITHMS,
        audience="authenticated",
        issuer=_issuer(),
    )


def _auth_error(code, message, status):
    return jsonify({"error": {"code": code, "message": message}}), status


def session_verified(session_id, user_id):
    """Whether this Supabase session has entered its emailed login code.
    Positive results are cached briefly so most requests skip the lookup."""
    now = time.monotonic()
    cached = _verified_cache.get(session_id)
    if cached and cached[0] == user_id and cached[1] > now:
        return True
    if not supabase_admin.is_session_verified(session_id, user_id):
        return False
    _verified_cache[session_id] = (user_id, now + VERIFIED_CACHE_SECONDS)
    return True


def remember_verified_session(session_id, user_id):
    _verified_cache[session_id] = (user_id, time.monotonic() + VERIFIED_CACHE_SECONDS)


def _authenticate(view_func, allow_unverified):
    @wraps(view_func)
    def wrapper(*args, **kwargs):
        if not SUPABASE_URL:
            return _auth_error("auth_unconfigured", "Server is missing SUPABASE_URL.", 500)

        header = request.headers.get("Authorization", "")
        if not header.startswith("Bearer "):
            return _auth_error("auth_missing", "Sign in required.", 401)

        token = header[len("Bearer "):].strip()
        if not token:
            return _auth_error("auth_missing", "Sign in required.", 401)

        try:
            claims = verify_access_token(token)
        except jwt.PyJWTError:
            return _auth_error("auth_invalid", "Your session has expired. Sign in again.", 401)

        g.user_id = claims.get("sub")
        g.session_id = claims.get("session_id")
        g.user_email = claims.get("email")

        if REQUIRE_LOGIN_CODE and not allow_unverified:
            if not g.session_id:
                return _auth_error("login_code_required", "Enter the code we emailed you to finish signing in.", 403)
            try:
                verified = session_verified(g.session_id, g.user_id)
            except supabase_admin.SupabaseAdminError:
                return _auth_error("access_check_failed", "Could not verify your sign-in. Try again shortly.", 503)
            if not verified:
                return _auth_error("login_code_required", "Enter the code we emailed you to finish signing in.", 403)

        return view_func(*args, **kwargs)

    return wrapper


def require_auth(view_func):
    """Valid Supabase JWT whose session has also entered its emailed code."""
    return _authenticate(view_func, allow_unverified=False)


def require_auth_unverified(view_func):
    """Valid Supabase JWT, before the emailed code step (the code endpoints)."""
    return _authenticate(view_func, allow_unverified=True)
