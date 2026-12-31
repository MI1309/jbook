import json
from io import StringIO

from django.core import mail
from django.core.management import call_command, CommandError
from django.test import TestCase, override_settings
from django.test import RequestFactory
from django.contrib.auth import get_user_model
from django.db.models.signals import post_save
from unittest.mock import patch
from ninja_jwt.tokens import RefreshToken
from users.privacy import email_lookup_digest
from users.services import build_password_reset_url, get_client_ip, request_password_reset, send_reset_email
from users.models import TTSPointSession, UserProfile


class TokenRefreshApiTests(TestCase):
	def setUp(self):
		self.user = get_user_model().objects.create_user(
			username="refresh-user",
			password="refresh-password-123",
		)
		self.refresh = str(RefreshToken.for_user(self.user))

	def test_refresh_returns_rotated_refresh_and_access_tokens(self):
		response = self.client.post(
			"/api/auth/token/refresh",
			data=json.dumps({"refresh": self.refresh}),
			content_type="application/json",
			secure=True,
		)

		self.assertEqual(response.status_code, 200, response.content)
		tokens = response.json()
		self.assertTrue(tokens["access"])
		self.assertTrue(tokens["refresh"])
		self.assertNotEqual(tokens["refresh"], self.refresh)

		user_response = self.client.get(
			"/api/auth/me",
			HTTP_AUTHORIZATION=f"Bearer {tokens['access']}",
			secure=True,
		)
		self.assertEqual(user_response.status_code, 200, user_response.content)
		self.assertEqual(user_response.json()["username"], self.user.username)

	def test_refresh_rejects_invalid_token_without_server_error(self):
		response = self.client.post(
			"/api/auth/token/refresh",
			data=json.dumps({"refresh": "invalid-token"}),
			content_type="application/json",
			secure=True,
		)

		self.assertEqual(response.status_code, 401, response.content)


class TtsSessionResetApiTests(TestCase):
	def setUp(self):
		self.user = get_user_model().objects.create_user(
			username="tts-reset-user",
			password="tts-reset-password-123",
			tts_points=100,
		)
		profile = self.user.profile
		profile.total_tts_points = 100
		profile.save(update_fields=["total_tts_points"])
		self.token = str(RefreshToken.for_user(self.user).access_token)
		self.headers = {"HTTP_AUTHORIZATION": f"Bearer {self.token}"}
		self.session_id = "8a1d7d7f-ec9c-4ade-8962-ad86c3484cd1"

	def test_hint_and_completion_points_are_reset_to_session_start(self):
		hint_response = self.client.post(
			"/api/auth/me/tts-points/deduct",
			data=json.dumps({"points": 10, "reason": "hint", "session_id": self.session_id}),
			content_type="application/json",
			secure=True,
			**self.headers,
		)
		self.assertEqual(hint_response.status_code, 200, hint_response.content)

		claim_response = self.client.post(
			"/api/auth/me/tts-points",
			data=json.dumps({"session_id": self.session_id, "points": 35}),
			content_type="application/json",
			secure=True,
			**self.headers,
		)
		self.assertEqual(claim_response.status_code, 200, claim_response.content)
		self.assertEqual(claim_response.json()["tts_points"], 125)

		reset_response = self.client.post(
			"/api/auth/me/tts-points/reset-session",
			data=json.dumps({"session_id": self.session_id}),
			content_type="application/json",
			secure=True,
			**self.headers,
		)
		self.assertEqual(reset_response.status_code, 200, reset_response.content)
		self.assertEqual(reset_response.json()["tts_points"], 100)

		self.user.refresh_from_db()
		self.user.profile.refresh_from_db()
		self.assertEqual(self.user.profile.total_tts_points, 100)
		self.assertFalse(TTSPointSession.objects.filter(session_id=self.session_id).exists())

	def test_reset_is_idempotent_after_session_record_is_removed(self):
		for _ in range(2):
			response = self.client.post(
				"/api/auth/me/tts-points/reset-session",
				data=json.dumps({"session_id": self.session_id}),
				content_type="application/json",
				secure=True,
				**self.headers,
			)
			self.assertEqual(response.status_code, 200, response.content)
			self.assertEqual(response.json()["tts_points"], 100)


@override_settings(EMAIL_ENCRYPTION_KEY="test-email-encryption-key")
class ProfileImageApiTests(TestCase):
	def setUp(self):
		self.user = get_user_model().objects.create_user(
			username="profile-user",
			email="profile@example.com",
			password="test-password-123",
		)
		access_token = str(RefreshToken.for_user(self.user).access_token)
		self.auth_headers = {"HTTP_AUTHORIZATION": f"Bearer {access_token}"}

	def test_user_can_update_own_profile_image(self):
		response = self.client.patch(
			"/api/auth/me/profile",
			data=json.dumps({"profile_image": "https://example.com/avatar.webp"}),
			content_type="application/json",
			secure=True,
			**self.auth_headers,
		)

		self.assertEqual(response.status_code, 200)
		self.assertEqual(response.json()["profile_image"], "https://example.com/avatar.webp")
		self.user.refresh_from_db()
		self.assertEqual(self.user.profile_image, "https://example.com/avatar.webp")

	def test_user_can_update_display_name_without_changing_username_or_avatar(self):
		self.user.profile_image = "https://example.com/avatar.webp"
		self.user.save(update_fields=["profile_image"])

		response = self.client.patch(
			"/api/auth/me/profile",
			data=json.dumps({"display_name": "Nama Belajar"}),
			content_type="application/json",
			secure=True,
			**self.auth_headers,
		)

		self.assertEqual(response.status_code, 200)
		self.assertEqual(response.json()["display_name"], "Nama Belajar")
		self.assertEqual(response.json()["username"], "profile-user")
		self.assertEqual(response.json()["profile_image"], "https://example.com/avatar.webp")
		self.user.refresh_from_db()
		self.assertEqual(self.user.display_name, "Nama Belajar")
		self.assertEqual(self.user.profile_image, "https://example.com/avatar.webp")

	def test_display_name_cannot_be_blank(self):
		response = self.client.patch(
			"/api/auth/me/profile",
			data=json.dumps({"display_name": "   "}),
			content_type="application/json",
			secure=True,
			**self.auth_headers,
		)

		self.assertEqual(response.status_code, 422)

	def test_profile_image_must_use_https(self):
		response = self.client.patch(
			"/api/auth/me/profile",
			data=json.dumps({"profile_image": "http://example.com/avatar.webp"}),
			content_type="application/json",
			secure=True,
			**self.auth_headers,
		)

		self.assertEqual(response.status_code, 422)

	def test_tts_points_are_added_once_for_each_session(self):
		session_id = "8a1d7d7f-b240-4293-a137-571f854ec171"
		payload = json.dumps({"session_id": session_id, "points": 35})

		first_response = self.client.post(
			"/api/auth/me/tts-points",
			data=payload,
			content_type="application/json",
			secure=True,
			**self.auth_headers,
		)
		second_response = self.client.post(
			"/api/auth/me/tts-points",
			data=payload,
			content_type="application/json",
			secure=True,
			**self.auth_headers,
		)

		self.assertEqual(first_response.status_code, 200)
		self.assertEqual(second_response.status_code, 200)
		self.assertEqual(second_response.json()["tts_points"], 35)
		self.user.refresh_from_db()
		self.assertEqual(self.user.tts_points, 35)
		self.assertEqual(self.user.profile.total_tts_points, 35)

	def test_user_profile_is_created_automatically(self):
		self.assertTrue(UserProfile.objects.filter(user=self.user).exists())

	def test_user_profile_signal_skips_raw_fixture_saves(self):
		UserProfile.objects.filter(user=self.user).delete()

		post_save.send(sender=get_user_model(), instance=self.user, created=True, raw=True)

		self.assertFalse(UserProfile.objects.filter(user=self.user).exists())


@override_settings(
	EMAIL_ENCRYPTION_KEY="test-email-encryption-key",
	EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
	EMAIL_HOST_USER="sender@example.com",
	EMAIL_HOST_PASSWORD="test-password",
	CACHES={
		"default": {
			"BACKEND": "django.core.cache.backends.locmem.LocMemCache",
			"LOCATION": "users-private-email-tests",
		}
	},
)
class PrivateEmailTests(TestCase):
	def setUp(self):
		self.email = "private@example.com"
		self.user = get_user_model().objects.create_user(
			username="private-email-user",
			email=self.email,
			password="test-password-123",
		)

	def test_database_stores_ciphertext_and_random_alias(self):
		User = get_user_model()
		stored = User.objects.values("email", "email_ciphertext", "email_lookup_hash").get(pk=self.user.pk)

		self.assertNotEqual(stored["email"], self.email)
		self.assertTrue(stored["email"].endswith("@privacy.invalid"))
		self.assertNotIn(self.email, stored["email_ciphertext"])
		self.assertEqual(stored["email_lookup_hash"], email_lookup_digest(self.email))
		self.assertEqual(self.user.get_private_email(), self.email)

	def test_email_storage_audit_passes_for_protected_record(self):
		output = StringIO()

		call_command("audit_email_storage", stdout=output)

		self.assertIn("Protected and verified: 1", output.getvalue())
		self.assertIn("Email storage audit passed.", output.getvalue())
		self.assertNotIn(self.email, output.getvalue())

	def test_email_storage_audit_can_show_one_selected_ciphertext_and_plaintext(self):
		output = StringIO()
		stored = get_user_model().objects.values("email_ciphertext").get(pk=self.user.pk)

		call_command(
			"audit_email_storage",
			username="private-email-user",
			reveal=True,
			stdout=output,
		)

		self.assertIn(f"Encrypted email_ciphertext: {stored['email_ciphertext']}", output.getvalue())
		self.assertIn(f"Decrypted email: {self.email}", output.getvalue())
		self.assertIn("Integrity check: PASSED", output.getvalue())

	def test_email_storage_audit_requires_explicit_single_user_reveal(self):
		output = StringIO()

		with self.assertRaises(CommandError):
			call_command("audit_email_storage", reveal=True, stdout=output)

		self.assertNotIn(self.email, output.getvalue())

	def test_email_storage_audit_fails_for_plaintext_without_exposing_it(self):
		User = get_user_model()
		User.objects.filter(pk=self.user.pk).update(email=self.email)
		output = StringIO()

		with self.assertRaises(CommandError):
			call_command("audit_email_storage", stdout=output)

		self.assertIn("Plaintext or invalid records: 1", output.getvalue())
		self.assertNotIn(self.email, output.getvalue())

	def test_login_accepts_real_email_but_returns_masked_email(self):
		response = self.client.post(
			"/api/auth/login",
			data=json.dumps({"identifier": self.email, "password": "test-password-123"}),
			content_type="application/json",
			secure=True,
		)

		self.assertEqual(response.status_code, 200)
		self.assertEqual(response.json()["user"]["email"], "p***@example.com")
		self.assertNotIn(self.email, response.content.decode())

	def test_email_lookup_is_case_insensitive(self):
		self.assertEqual(
			email_lookup_digest("PRIVATE@EXAMPLE.COM"),
			email_lookup_digest(self.email),
		)

	def test_me_endpoint_returns_masked_email(self):
		access_token = str(RefreshToken.for_user(self.user).access_token)
		response = self.client.get(
			"/api/auth/me",
			HTTP_AUTHORIZATION=f"Bearer {access_token}",
			secure=True,
		)

		self.assertEqual(response.status_code, 200)
		self.assertEqual(response.json()["email"], "p***@example.com")
		self.assertNotIn(self.email, response.content.decode())

	def test_password_reset_sends_to_decrypted_address_without_returning_it(self):
		response = self.client.post(
			"/api/auth/password-reset",
			data=json.dumps({"email": self.email}),
			content_type="application/json",
			secure=True,
		)

		self.assertEqual(response.status_code, 200)
		self.assertNotIn(self.email, response.content.decode())
		self.assertTrue(response.json()["account_exists"])
		self.assertTrue(response.json()["email_sent"])
		self.assertEqual(response.json()["message"], "Link reset sudah dikirim ke email Anda.")
		self.assertEqual(len(mail.outbox), 1)
		self.assertEqual(mail.outbox[0].to, [self.email])

	def test_password_reset_reports_when_email_is_not_registered(self):
		unknown_email = "unknown@example.com"
		response = self.client.post(
			"/api/auth/password-reset",
			data=json.dumps({"email": unknown_email}),
			content_type="application/json",
			secure=True,
		)

		self.assertEqual(response.status_code, 200)
		self.assertFalse(response.json()["account_exists"])
		self.assertFalse(response.json()["email_sent"])
		self.assertEqual(response.json()["message"], "Email tersebut belum terdaftar.")
		self.assertNotIn(unknown_email, response.content.decode())
		self.assertEqual(len(mail.outbox), 0)

	@patch("users.services.send_mail", side_effect=OSError("SMTP unavailable"))
	def test_password_reset_reports_mail_delivery_failure(self, send_mail_mock):
		response = self.client.post(
			"/api/auth/password-reset",
			data=json.dumps({"email": self.email}),
			content_type="application/json",
			secure=True,
		)

		self.assertEqual(response.status_code, 200)
		self.assertTrue(response.json()["account_exists"])
		self.assertFalse(response.json()["email_sent"])
		self.assertEqual(
			response.json()["message"],
			"Email belum berhasil dikirim. Silakan hubungi admin.",
		)
		send_mail_mock.assert_called_once()


@override_settings(EMAIL_ENCRYPTION_KEY="test-email-encryption-key", FRONTEND_URL="https://jbook.example")
class PasswordResetServiceTests(TestCase):
	def setUp(self):
		self.user = get_user_model().objects.create_user(
			username="reset-service-user",
			email="reset-service@example.com",
			password="test-password-123",
		)
		self.request = RequestFactory().post("/api/auth/password-reset")

	def test_request_password_reset_returns_not_found_without_sending_email(self):
		with patch("users.services.send_reset_email") as send_email:
			outcome = request_password_reset("missing@example.com", self.request)

		self.assertFalse(outcome.account_exists)
		self.assertFalse(outcome.email_sent)
		send_email.assert_not_called()

	@patch("users.services.generate_reset_token", return_value="signed-token")
	@patch("users.services.send_reset_email", return_value=True)
	def test_request_password_reset_sends_email_with_origin_url(self, send_email, generate_token):
		request = RequestFactory().post(
			"/api/auth/password-reset",
			HTTP_ORIGIN="https://web.jbook.example/",
		)

		outcome = request_password_reset("reset-service@example.com", request)

		self.assertTrue(outcome.account_exists)
		self.assertTrue(outcome.email_sent)
		reset_url = send_email.call_args.args[2]
		self.assertTrue(reset_url.startswith("https://web.jbook.example/reset-password?"))
		self.assertIn("token=signed-token", reset_url)
		generate_token.assert_called_once_with(self.user)

	@patch("users.services.generate_reset_token", return_value="signed-token")
	@patch("users.services.send_reset_email", return_value=False)
	def test_request_password_reset_reports_email_failure(self, send_email, generate_token):
		outcome = request_password_reset("reset-service@example.com", self.request)

		self.assertTrue(outcome.account_exists)
		self.assertFalse(outcome.email_sent)
		send_email.assert_called_once()

	def test_reset_url_uses_referer_host_then_configured_fallback(self):
		referer_request = RequestFactory().post(
			"/api/auth/password-reset",
			HTTP_REFERER="https://web.jbook.example/account/reset?source=profile",
		)
		fallback_request = RequestFactory().post("/api/auth/password-reset")

		self.assertEqual(
			build_password_reset_url(referer_request, "uid", "token"),
			"https://web.jbook.example/reset-password?uid=uid&token=token",
		)
		self.assertEqual(
			build_password_reset_url(fallback_request, "uid", "token"),
			"https://jbook.example/reset-password?uid=uid&token=token",
		)

	@override_settings(EMAIL_HOST_USER="sender@example.com", EMAIL_HOST_PASSWORD="smtp-password")
	@patch("users.services.get_ip_location", return_value="Jakarta, Jakarta, Indonesia")
	@patch("users.services.send_mail", return_value=1)
	def test_reset_email_includes_request_ip_and_approximate_location(self, send_mail_mock, location_lookup):
		request = RequestFactory().post(
			"/api/auth/password-reset",
			REMOTE_ADDR="127.0.0.1",
			HTTP_X_FORWARDED_FOR="203.0.113.18",
		)

		self.assertTrue(send_reset_email(self.user, "token", "https://jbook.example/reset", request))

		message = send_mail_mock.call_args.args[1]
		self.assertIn("Alamat IP: 203.0.113.18", message)
		self.assertIn("Lokasi perkiraan: Jakarta, Jakarta, Indonesia", message)
		self.assertIn("Waktu:", message)
		self.assertIn("VPN atau proxy", message)
		location_lookup.assert_called_once_with("203.0.113.18")

	@override_settings(TRUSTED_PROXY_IPS=())
	def test_client_ip_ignores_forwarded_header_from_untrusted_remote(self):
		request = RequestFactory().post(
			"/api/auth/password-reset",
			REMOTE_ADDR="198.51.100.20",
			HTTP_X_FORWARDED_FOR="203.0.113.18",
		)

		self.assertEqual(get_client_ip(request), "198.51.100.20")
