import os
import sys
import unittest
from datetime import date
from unittest import mock

SERVER_DIR = os.path.dirname(os.path.dirname(__file__))
if SERVER_DIR not in sys.path:
    sys.path.insert(0, SERVER_DIR)

os.environ.setdefault("REQUIRE_LOGIN_CODE", "false")
import app as coinlens_app

SPONSOR_ENV = {
    "SPONSOR_NAME": "Main St Coins",
    "SPONSOR_TEXT": "Free appraisals every Saturday",
    "SPONSOR_URL": "https://mainstcoins.example.com/?utm_source=obverse",
    "SPONSOR_IMAGE_URL": "",
    "SPONSOR_ENDS": "",
}


class SponsorTests(unittest.TestCase):
    def setUp(self):
        self.client = coinlens_app.app.test_client()

    def configure(self, **overrides):
        values = {**SPONSOR_ENV, **overrides}
        for name, value in values.items():
            patcher = mock.patch.object(coinlens_app, name, value)
            patcher.start()
            self.addCleanup(patcher.stop)

    def test_no_sponsor_configured_returns_null(self):
        self.configure(SPONSOR_NAME="", SPONSOR_URL="")
        self.assertEqual(self.client.get("/api/sponsor").get_json(), {"sponsor": None})

    def test_active_sponsor_is_served_with_an_https_click_url_behind_render(self):
        self.configure()
        with self.assertLogs(coinlens_app.app.logger, "INFO") as logs:
            body = self.client.get("/api/sponsor", headers={"X-Forwarded-Proto": "https"}).get_json()

        self.assertEqual(body["sponsor"]["name"], "Main St Coins")
        self.assertEqual(body["sponsor"]["click_url"], "https://localhost/sponsor/click")
        self.assertNotIn("url", body["sponsor"])
        self.assertTrue(any("[sponsor] impression" in line for line in logs.output))

    def test_click_redirects_only_to_the_configured_url(self):
        self.configure()
        with self.assertLogs(coinlens_app.app.logger, "INFO") as logs:
            response = self.client.get("/sponsor/click?to=https://evil.example.com")

        self.assertEqual(response.status_code, 302)
        self.assertEqual(response.headers["Location"], SPONSOR_ENV["SPONSOR_URL"])
        self.assertTrue(any("[sponsor] click" in line for line in logs.output))

    def test_click_without_a_sponsor_goes_to_our_own_page(self):
        self.configure(SPONSOR_NAME="")
        response = self.client.get("/sponsor/click")
        self.assertEqual(response.status_code, 302)
        self.assertTrue(response.headers["Location"].endswith("/privacy"))

    def test_sponsor_turns_off_after_its_end_date(self):
        self.configure(SPONSOR_ENDS="2026-12-31")
        self.assertIsNotNone(coinlens_app.active_sponsor(today=date(2026, 12, 31)))
        self.assertIsNone(coinlens_app.active_sponsor(today=date(2027, 1, 1)))

    def test_unsafe_or_incomplete_settings_mean_no_sponsor(self):
        self.configure(SPONSOR_URL="http://mainstcoins.example.com")
        self.assertIsNone(coinlens_app.active_sponsor())
        self.configure(SPONSOR_TEXT="", SPONSOR_IMAGE_URL="")
        self.assertIsNone(coinlens_app.active_sponsor())
        self.configure(SPONSOR_ENDS="next friday")
        self.assertIsNone(coinlens_app.active_sponsor())


class AppAdsTxtTests(unittest.TestCase):
    def test_publishes_the_admob_seller_line(self):
        with mock.patch.object(coinlens_app, "ADMOB_PUBLISHER_ID", "pub-1234567890"):
            response = coinlens_app.app.test_client().get("/app-ads.txt")
        self.assertEqual(response.mimetype, "text/plain")
        self.assertEqual(response.get_data(as_text=True), "google.com, pub-1234567890, DIRECT, f08c47fec0942fa0\n")

    def test_empty_until_a_valid_publisher_id_is_set(self):
        with mock.patch.object(coinlens_app, "ADMOB_PUBLISHER_ID", "ca-app-pub-123~456"):
            self.assertEqual(coinlens_app.app.test_client().get("/app-ads.txt").get_data(as_text=True), "")


if __name__ == "__main__":
    unittest.main()
