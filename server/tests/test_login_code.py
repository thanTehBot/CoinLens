import os
import sys
import time
import unittest
from datetime import datetime, timedelta, timezone
from unittest import mock

import jwt
from cryptography.hazmat.primitives.asymmetric import ec

SERVER_DIR = os.path.dirname(os.path.dirname(__file__))
if SERVER_DIR not in sys.path:
    sys.path.insert(0, SERVER_DIR)

os.environ.setdefault("REQUIRE_LOGIN_CODE", "false")
import app as coinlens_app
import auth as coinlens_auth
import mailer

TEST_SUPABASE_URL = "https://test.supabase.co"
TEST_ISSUER = f"{TEST_SUPABASE_URL}/auth/v1"
USER_ID = "user-123"
SESSION_ID = "11111111-2222-3333-4444-555555555555"


def make_token(session_id=SESSION_ID, email="coin@example.com"):
    private_key = ec.generate_private_key(ec.SECP256R1())
    now = int(time.time())
    claims = {"sub": USER_ID, "aud": "authenticated", "iss": TEST_ISSUER, "iat": now, "exp": now + 3600}
    if session_id:
        claims["session_id"] = session_id
    if email:
        claims["email"] = email
    return jwt.encode(claims, private_key, algorithm="ES256"), private_key.public_key()


class FakeStore:
    """In-memory stand-in for the login_codes / verified_sessions tables."""

    def __init__(self):
        self.codes = {}
        self.verified = set()

    def fetch(self, session_id):
        row = self.codes.get(session_id)
        return dict(row) if row else None

    def save(self, session_id, user_id, code_hash, expires_at, sent_at):
        self.codes[session_id] = {"session_id": session_id, "user_id": user_id, "code_hash": code_hash,
                                  "expires_at": expires_at, "sent_at": sent_at, "attempts": 0}

    def claim(self, session_id, seen):
        row = self.codes.get(session_id)
        if not row or row["attempts"] != seen:
            return False
        row["attempts"] = seen + 1
        return True

    def delete(self, session_id):
        self.codes.pop(session_id, None)

    def mark(self, session_id, user_id):
        self.verified.add((session_id, user_id))

    def is_verified(self, session_id, user_id):
        return (session_id, user_id) in self.verified


class LoginCodeTests(unittest.TestCase):
    def setUp(self):
        self.client = coinlens_app.app.test_client()
        coinlens_app.MOCK_MODE = True
        self.addCleanup(lambda: setattr(coinlens_app, "MOCK_MODE", False))

        original = (coinlens_auth.SUPABASE_URL, coinlens_auth.REQUIRE_LOGIN_CODE)
        coinlens_auth.SUPABASE_URL = TEST_SUPABASE_URL
        coinlens_auth.REQUIRE_LOGIN_CODE = True
        coinlens_auth._verified_cache.clear()
        self.addCleanup(lambda: (setattr(coinlens_auth, "SUPABASE_URL", original[0]),
                                 setattr(coinlens_auth, "REQUIRE_LOGIN_CODE", original[1]),
                                 coinlens_auth._verified_cache.clear()))

        token, public_key = make_token()
        self.headers = {"Authorization": f"Bearer {token}"}
        self.public_key = public_key

        self.store = FakeStore()
        self.sent = []
        patches = [
            mock.patch.object(coinlens_auth, "_get_signing_key", side_effect=lambda _t: self.public_key),
            mock.patch.object(coinlens_app, "fetch_login_code", side_effect=self.store.fetch),
            mock.patch.object(coinlens_app, "save_login_code", side_effect=self.store.save),
            mock.patch.object(coinlens_app, "claim_login_code_attempt", side_effect=self.store.claim),
            mock.patch.object(coinlens_app, "delete_login_code", side_effect=self.store.delete),
            mock.patch.object(coinlens_app, "mark_session_verified", side_effect=self.store.mark),
            mock.patch.object(coinlens_auth.supabase_admin, "is_session_verified", side_effect=self.store.is_verified),
            mock.patch.object(mailer, "is_configured", return_value=True),
            mock.patch.object(mailer, "send_email", side_effect=lambda to, subject, body: self.sent.append((to, subject, body))),
            mock.patch.object(coinlens_app, "fetch_profile_access_info", return_value={"role": "admin"}),
        ]
        for patcher in patches:
            patcher.start()
            self.addCleanup(patcher.stop)

    def send(self):
        return self.client.post("/api/login-code/send", headers=self.headers)

    def verify(self, code):
        return self.client.post("/api/login-code/verify", json={"code": code}, headers=self.headers)

    def emailed_code(self):
        subject = self.sent[-1][1]
        return subject.rsplit(" ", 1)[-1]

    def test_protected_routes_reject_unverified_sessions(self):
        response = self.client.get("/api/subscription-status", headers=self.headers)
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.get_json()["error"]["code"], "login_code_required")

    def test_token_without_session_id_is_rejected(self):
        token, self.public_key = make_token(session_id=None)
        response = self.client.get("/api/subscription-status", headers={"Authorization": f"Bearer {token}"})
        self.assertEqual(response.status_code, 403)

    def test_send_emails_a_six_digit_code_that_lasts_two_minutes(self):
        response = self.send()
        body = response.get_json()

        self.assertEqual(response.status_code, 200)
        self.assertTrue(body["sent"])
        self.assertEqual(body["expires_in_seconds"], 120)
        self.assertEqual(self.sent[-1][0], "coin@example.com")
        self.assertRegex(self.emailed_code(), r"^\d{6}$")
        self.assertIn("2 minutes", self.sent[-1][2])
        stored = self.store.codes[SESSION_ID]
        self.assertNotIn(self.emailed_code(), stored["code_hash"])
        expires = datetime.fromisoformat(stored["expires_at"])
        sent_at = datetime.fromisoformat(stored["sent_at"])
        self.assertEqual(expires - sent_at, timedelta(seconds=120))

    def test_correct_code_verifies_session_and_unlocks_routes(self):
        self.send()
        response = self.verify(self.emailed_code())

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json(), {"verified": True})
        self.assertNotIn(SESSION_ID, self.store.codes)
        self.assertEqual(self.client.get("/api/subscription-status", headers=self.headers).status_code, 200)

    def test_send_after_verification_reports_verified_without_emailing(self):
        self.send()
        self.verify(self.emailed_code())
        sent_before = len(self.sent)

        body = self.send().get_json()
        self.assertTrue(body["verified"])
        self.assertEqual(len(self.sent), sent_before)

    def test_resend_too_soon_reuses_the_active_code(self):
        self.send()
        body = self.send().get_json()

        self.assertEqual(len(self.sent), 1)
        self.assertFalse(body["sent"])
        self.assertGreater(body["resend_in_seconds"], 0)
        self.assertGreater(body["expires_in_seconds"], 0)

    def test_expired_code_is_rejected(self):
        self.send()
        code = self.emailed_code()
        self.store.codes[SESSION_ID]["expires_at"] = (datetime.now(timezone.utc) - timedelta(seconds=1)).isoformat()

        response = self.verify(code)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.get_json()["error"]["code"], "code_expired")
        self.assertEqual(self.client.get("/api/subscription-status", headers=self.headers).status_code, 403)

    def test_wrong_codes_are_limited_to_five_attempts(self):
        self.send()
        code = self.emailed_code()
        wrong = f"{(int(code) + 1) % 1_000_000:06d}"

        for remaining in (4, 3, 2, 1):
            response = self.verify(wrong)
            self.assertEqual(response.status_code, 400)
            self.assertEqual(response.get_json()["error"]["attempts_remaining"], remaining)
        self.assertEqual(self.verify(wrong).status_code, 429)

        response = self.verify(code)
        self.assertEqual(response.status_code, 429)
        self.assertEqual(response.get_json()["error"]["code"], "code_attempts_exceeded")

    def test_new_code_resets_attempts(self):
        self.send()
        self.verify("000000" if self.emailed_code() != "000000" else "111111")
        self.store.codes[SESSION_ID]["sent_at"] = (datetime.now(timezone.utc) - timedelta(seconds=31)).isoformat()

        self.send()
        self.assertEqual(len(self.sent), 2)
        self.assertEqual(self.verify(self.emailed_code()).status_code, 200)

    def test_malformed_code_is_rejected_without_using_an_attempt(self):
        self.send()
        response = self.verify("12ab")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(self.store.codes[SESSION_ID]["attempts"], 0)

    def test_email_failure_reports_error(self):
        with mock.patch.object(mailer, "send_email", side_effect=mailer.MailerError("smtp down")):
            response = self.send()
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.get_json()["error"]["code"], "login_code_failed")

    def test_missing_smtp_config_reports_error(self):
        with mock.patch.object(mailer, "is_configured", return_value=False):
            response = self.send()
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.get_json()["error"]["code"], "email_unconfigured")

    def test_review_account_gets_the_fixed_code_without_email(self):
        with mock.patch.object(coinlens_app, "REVIEW_ACCOUNT_EMAIL", "coin@example.com"), \
             mock.patch.object(coinlens_app, "REVIEW_LOGIN_CODE", "246810"), \
             mock.patch.object(mailer, "is_configured", return_value=False):
            self.assertTrue(self.send().get_json()["sent"])
            self.assertEqual(self.sent, [])
            self.assertEqual(self.verify("246810").status_code, 200)

    def test_review_code_only_applies_to_the_review_account(self):
        with mock.patch.object(coinlens_app, "REVIEW_ACCOUNT_EMAIL", "reviewer@example.com"), \
             mock.patch.object(coinlens_app, "REVIEW_LOGIN_CODE", "246810"):
            self.send()
            self.assertEqual(len(self.sent), 1)
            self.assertEqual(self.sent[0][0], "coin@example.com")

    def test_code_endpoints_require_a_valid_token(self):
        self.assertEqual(self.client.post("/api/login-code/send").status_code, 401)
        self.assertEqual(self.client.post("/api/login-code/verify", json={"code": "123456"}).status_code, 401)


if __name__ == "__main__":
    unittest.main()
