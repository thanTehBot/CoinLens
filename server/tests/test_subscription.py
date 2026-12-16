import base64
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

import app as coinlens_app
import auth as coinlens_auth

JPEG_BASE64 = base64.b64encode(b"\xff\xd8\xff\xe0coinlens-test-image").decode("ascii")
TEST_SUPABASE_URL = "https://test.supabase.co"
TEST_ISSUER = f"{TEST_SUPABASE_URL}/auth/v1"
TOKEN_USER_ID = "user-123"

SUCCESSFUL_RESULT = {
    "identification": {
        "coin_name": "1946 United States Lincoln Wheat Cent",
        "country": "United States",
        "denomination": "One Cent",
        "year": "1946",
        "mint_mark": None,
        "estimated_grade": "VF-30",
        "identifiable": True,
        "confidence": 94,
    },
    "valuation": {"status": "available", "estimated_value": 12.50, "currency": "USD", "source": "Numista"},
    "numista": None,
    "pcgs": None,
    "summary": "A coin.",
}


def make_test_token(sub=TOKEN_USER_ID, aud="authenticated", issuer=TEST_ISSUER, exp_delta=3600):
    private_key = ec.generate_private_key(ec.SECP256R1())
    now = int(time.time())
    claims = {"sub": sub, "aud": aud, "iss": issuer, "iat": now, "exp": now + exp_delta}
    token = jwt.encode(claims, private_key, algorithm="ES256")
    return token, private_key.public_key()


def iso(dt):
    return dt.isoformat()


def days_ago(n):
    return iso(datetime.now(timezone.utc) - timedelta(days=n))


def days_from_now(n):
    return iso(datetime.now(timezone.utc) + timedelta(days=n))


class AccessStatusLogicTests(unittest.TestCase):
    """Pure unit tests of build_access_status - no Flask client, no network."""

    def test_admin_always_has_access_regardless_of_dates(self):
        status = coinlens_app.build_access_status({"role": "admin", "created_at": days_ago(400), "subscribed_until": None})
        self.assertTrue(status["has_access"])
        self.assertTrue(status["is_admin"])

    def test_non_admin_within_trial_window_has_access(self):
        status = coinlens_app.build_access_status({"role": "user", "created_at": days_ago(2), "subscribed_until": None})
        self.assertTrue(status["has_access"])
        self.assertTrue(status["in_trial"])
        self.assertFalse(status["is_subscribed"])
        self.assertGreater(status["trial_days_remaining"], 0)

    def test_non_admin_past_trial_with_no_subscription_is_blocked(self):
        status = coinlens_app.build_access_status({"role": "user", "created_at": days_ago(10), "subscribed_until": None})
        self.assertFalse(status["has_access"])
        self.assertFalse(status["in_trial"])
        self.assertEqual(status["trial_days_remaining"], 0)

    def test_non_admin_past_trial_with_active_subscription_has_access(self):
        status = coinlens_app.build_access_status({"role": "user", "created_at": days_ago(10), "subscribed_until": days_from_now(5)})
        self.assertTrue(status["has_access"])
        self.assertFalse(status["in_trial"])
        self.assertTrue(status["is_subscribed"])

    def test_non_admin_with_expired_subscription_is_blocked(self):
        status = coinlens_app.build_access_status({"role": "user", "created_at": days_ago(10), "subscribed_until": days_ago(1)})
        self.assertFalse(status["has_access"])
        self.assertFalse(status["is_subscribed"])

    def test_missing_profile_row_is_blocked_not_granted(self):
        # A missing/unreadable profile must never fail open.
        self.assertFalse(coinlens_app.build_access_status(None)["has_access"])
        self.assertFalse(coinlens_app.build_access_status({})["has_access"])

    def test_paywall_disabled_grants_everyone_access(self):
        with mock.patch.object(coinlens_app, "PAYWALL_ENABLED", False):
            status = coinlens_app.build_access_status({"role": "user", "created_at": days_ago(400), "subscribed_until": None})
        self.assertTrue(status["has_access"])
        self.assertFalse(status["paywall_enabled"])


class IdentifyRouteGateTests(unittest.TestCase):
    def setUp(self):
        self.client = coinlens_app.app.test_client()
        coinlens_app.MOCK_MODE = False
        coinlens_app.USE_MOCK_COIN_RESPONSE = False
        coinlens_app.OPENAI_API_KEY = "test-key"

        self._original_supabase_url = coinlens_auth.SUPABASE_URL
        coinlens_auth.SUPABASE_URL = TEST_SUPABASE_URL
        token, public_key = make_test_token()
        self.auth_headers = {"Authorization": f"Bearer {token}"}
        self._signing_key_patcher = mock.patch.object(coinlens_auth, "_get_signing_key", return_value=public_key)
        self._signing_key_patcher.start()
        self.addCleanup(self._signing_key_patcher.stop)
        self.addCleanup(lambda: setattr(coinlens_auth, "SUPABASE_URL", self._original_supabase_url))

        quota_patcher = mock.patch.object(coinlens_app, "check_and_reserve_quota", return_value=(None, 19))
        quota_patcher.start()
        self.addCleanup(quota_patcher.stop)

    def post_identify(self, access):
        with mock.patch.object(coinlens_app, "fetch_profile_access_info", return_value=access), \
             mock.patch.object(coinlens_app, "build_coinlens_result", return_value=dict(SUCCESSFUL_RESULT)) as build_result, \
             mock.patch.object(coinlens_app, "persist_scan", return_value={"id": "row-1"}) as persist:
            response = self.client.post(
                "/api/identify-coin",
                json={"front_image": JPEG_BASE64, "source": "camera"},
                headers=self.auth_headers,
            )
            return response, build_result, persist

    def test_expired_trial_returns_402_and_never_calls_the_ai_pipeline(self):
        response, build_result, persist = self.post_identify({"role": "user", "created_at": days_ago(10), "subscribed_until": None})
        body = response.get_json()

        self.assertEqual(response.status_code, 402)
        self.assertEqual(body["error"]["code"], "trial_expired")
        build_result.assert_not_called()
        persist.assert_not_called()

    def test_active_trial_proceeds_normally(self):
        response, build_result, persist = self.post_identify({"role": "user", "created_at": days_ago(1), "subscribed_until": None})

        self.assertEqual(response.status_code, 200)
        build_result.assert_called_once()
        persist.assert_called_once()

    def test_admin_proceeds_even_with_no_created_at_on_record(self):
        response, build_result, _persist = self.post_identify({"role": "admin", "created_at": None, "subscribed_until": None})

        self.assertEqual(response.status_code, 200)
        build_result.assert_called_once()

    def test_active_subscription_past_trial_proceeds_normally(self):
        response, build_result, _persist = self.post_identify(
            {"role": "user", "created_at": days_ago(400), "subscribed_until": days_from_now(10)}
        )

        self.assertEqual(response.status_code, 200)
        build_result.assert_called_once()

    def test_mock_mode_skips_the_gate_entirely(self):
        coinlens_app.MOCK_MODE = True
        self.addCleanup(lambda: setattr(coinlens_app, "MOCK_MODE", False))
        with mock.patch.object(coinlens_app, "fetch_profile_access_info") as access_fn, \
             mock.patch.object(coinlens_app, "persist_scan", return_value={"id": "row-1"}):
            response = self.client.post(
                "/api/identify-coin",
                json={"front_image": JPEG_BASE64, "source": "camera"},
                headers=self.auth_headers,
            )
        self.assertEqual(response.status_code, 200)
        access_fn.assert_not_called()


class SubscriptionStatusEndpointTests(unittest.TestCase):
    def setUp(self):
        self.client = coinlens_app.app.test_client()
        self._original_supabase_url = coinlens_auth.SUPABASE_URL
        coinlens_auth.SUPABASE_URL = TEST_SUPABASE_URL
        token, public_key = make_test_token()
        self.auth_headers = {"Authorization": f"Bearer {token}"}
        self._signing_key_patcher = mock.patch.object(coinlens_auth, "_get_signing_key", return_value=public_key)
        self._signing_key_patcher.start()
        self.addCleanup(self._signing_key_patcher.stop)
        self.addCleanup(lambda: setattr(coinlens_auth, "SUPABASE_URL", self._original_supabase_url))

    def test_requires_authentication(self):
        response = self.client.get("/api/subscription-status")
        self.assertEqual(response.status_code, 401)

    def test_returns_trial_status_for_the_tokens_own_user(self):
        with mock.patch.object(coinlens_app, "fetch_profile_access_info", return_value={"role": "user", "created_at": days_ago(1), "subscribed_until": None}) as access_fn:
            response = self.client.get("/api/subscription-status", headers=self.auth_headers)

        self.assertEqual(response.status_code, 200)
        body = response.get_json()
        self.assertTrue(body["has_access"])
        self.assertTrue(body["in_trial"])
        access_fn.assert_called_once_with(TOKEN_USER_ID)

    def test_backend_failure_returns_honest_error_not_fake_access(self):
        with mock.patch.object(coinlens_app, "fetch_profile_access_info", side_effect=coinlens_app.SupabaseAdminError("boom")):
            response = self.client.get("/api/subscription-status", headers=self.auth_headers)

        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.get_json()["error"]["code"], "access_check_failed")


class SubscribeEndpointTests(unittest.TestCase):
    def setUp(self):
        self.client = coinlens_app.app.test_client()
        self._original_supabase_url = coinlens_auth.SUPABASE_URL
        coinlens_auth.SUPABASE_URL = TEST_SUPABASE_URL
        token, public_key = make_test_token()
        self.auth_headers = {"Authorization": f"Bearer {token}"}
        self._signing_key_patcher = mock.patch.object(coinlens_auth, "_get_signing_key", return_value=public_key)
        self._signing_key_patcher.start()
        self.addCleanup(self._signing_key_patcher.stop)
        self.addCleanup(lambda: setattr(coinlens_auth, "SUPABASE_URL", self._original_supabase_url))

    def test_requires_authentication(self):
        response = self.client.post("/api/subscribe")
        self.assertEqual(response.status_code, 401)

    def test_subscribes_the_tokens_own_user_never_a_client_supplied_one(self):
        with mock.patch.object(coinlens_app, "fetch_profile_access_info", return_value={"role": "user", "created_at": days_ago(10), "subscribed_until": None}), \
             mock.patch.object(coinlens_app, "set_subscription_until", return_value={"role": "user", "subscribed_until": days_from_now(30)}) as set_fn:
            response = self.client.post(
                "/api/subscribe",
                json={"user_id": "someone-else"},
                headers=self.auth_headers,
            )

        self.assertEqual(response.status_code, 200)
        set_fn.assert_called_once()
        self.assertEqual(set_fn.call_args.args[0], TOKEN_USER_ID)
        body = response.get_json()
        self.assertTrue(body["has_access"])
        self.assertTrue(body["is_subscribed"])

    def test_subscribing_with_time_already_remaining_extends_from_the_existing_date_not_now(self):
        existing_until = days_from_now(20)
        with mock.patch.object(coinlens_app, "fetch_profile_access_info", return_value={"role": "user", "created_at": days_ago(400), "subscribed_until": existing_until}), \
             mock.patch.object(coinlens_app, "set_subscription_until", return_value={"subscribed_until": days_from_now(50)}) as set_fn:
            self.client.post("/api/subscribe", headers=self.auth_headers)

        new_until = datetime.fromisoformat(set_fn.call_args.args[1])
        # Should extend from the existing ~20-days-out date (+30 days = ~50
        # days out), not reset to now+30 (which would waste the 20 days the
        # user already paid for).
        self.assertGreater(new_until, datetime.now(timezone.utc) + timedelta(days=45))

    def test_backend_failure_returns_honest_error(self):
        with mock.patch.object(coinlens_app, "fetch_profile_access_info", return_value={"role": "user", "created_at": days_ago(1), "subscribed_until": None}), \
             mock.patch.object(coinlens_app, "set_subscription_until", side_effect=coinlens_app.SupabaseAdminError("boom")):
            response = self.client.post("/api/subscribe", headers=self.auth_headers)

        self.assertEqual(response.status_code, 500)
        body = response.get_json()
        self.assertEqual(body["error"]["code"], "subscribe_failed")
        self.assertNotIn("boom", body["error"]["message"])

    def test_paywall_disabled_turns_the_mock_subscribe_off(self):
        with mock.patch.object(coinlens_app, "PAYWALL_ENABLED", False), \
             mock.patch.object(coinlens_app, "set_subscription_until") as set_fn:
            response = self.client.post("/api/subscribe", headers=self.auth_headers)

        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.get_json()["error"]["code"], "subscriptions_unavailable")
        set_fn.assert_not_called()


class PublicPagesTests(unittest.TestCase):
    def test_email_confirmed_page_is_public_html(self):
        response = coinlens_app.app.test_client().get("/confirmed")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.mimetype, "text/html")
        self.assertIn(b"Email confirmed", response.data)

    def test_privacy_and_delete_account_pages_are_public(self):
        client = coinlens_app.app.test_client()
        with mock.patch.object(coinlens_app, "SUPPORT_EMAIL", "help@example.com"):
            for path in ("/privacy", "/delete-account"):
                response = client.get(path)
                self.assertEqual(response.status_code, 200)
                self.assertIn(b"help@example.com", response.data)


if __name__ == "__main__":
    unittest.main()
