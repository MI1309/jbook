from django_ratelimit.decorators import ratelimit
from django_ratelimit.exceptions import Ratelimited
from ninja.errors import HttpError
from functools import wraps
from ninja_jwt.authentication import JWTAuth


def block_automation():
    """Block obvious scripted/API scanners at public content routes."""
    import re

    def decorator(func):
        @wraps(func)
        def wrapped_func(request, *args, **kwargs):
            user_agent = (request.META.get('HTTP_USER_AGENT') or '').strip()
            automation = re.compile(
                r'(?i)(?:curl|wget|python-requests|httpx|scrapy|aiohttp|go-http-client|'
                r'node-fetch|undici|axios|postman|headlesschrome|phantomjs|libwww-perl)'
            )
            if automation.search(user_agent):
                raise HttpError(403, "Automated catalogue access is not allowed.")
            return func(request, *args, **kwargs)
        return wrapped_func
    return decorator


def rate_limit(key='ip', rate='100/m', block=False):
    """Decorator for Django Ninja endpoints to rate limit requests.
    
    Keys supported:
    - 'ip': By IP address (default)
    - 'user': By authenticated user (works with JWT
    """
    def decorator(func):
        @wraps(func)
        @ratelimit(key=key, rate=rate, block=block)
        def wrapped_func(request, *args, **kwargs):
            if getattr(request, 'limited', False):
                raise HttpError(429, "Too many requests. Please try again later.")
            return func(request, *args, **kwargs)
        return wrapped_func
    return decorator
