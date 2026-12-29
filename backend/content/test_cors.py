from django.test import SimpleTestCase, override_settings


@override_settings(
    CORS_ALLOWED_ORIGINS=["https://jbook.my.id"],
    CORS_ALLOW_ALL_ORIGINS=False,
    CORS_ALLOW_CREDENTIALS=True,
)
class FrontendCorsTests(SimpleTestCase):
    def test_preflight_allows_custom_frontend_origin(self):
        response = self.client.options(
            "/api/auth/login",
            secure=True,
            HTTP_ORIGIN="https://jbook.my.id",
            HTTP_ACCESS_CONTROL_REQUEST_METHOD="POST",
            HTTP_ACCESS_CONTROL_REQUEST_HEADERS="content-type,authorization",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.headers["Access-Control-Allow-Origin"],
            "https://jbook.my.id",
        )
        self.assertEqual(response.headers["Access-Control-Allow-Credentials"], "true")
