"""API error format.

The API returns machine-readable codes, never translated text; the frontend
maps codes to its translation keys (`errors.<code>`).

    {"code": "validation_error", "fields": {"email": ["email_taken"]}, "errors": []}
    {"code": "permission_denied"}
"""
from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.db import IntegrityError
from django.http import Http404
from rest_framework import status
from rest_framework.exceptions import APIException, NotFound, PermissionDenied, ValidationError
from rest_framework.views import exception_handler


class Conflict(APIException):
    """The request is valid but conflicts with the current state."""

    status_code = status.HTTP_409_CONFLICT
    default_detail = "Conflict."
    default_code = "conflict"


def _is_unique_violation(exc):
    return getattr(exc.__cause__, "sqlstate", None) == "23505"


def _flatten(codes):
    if isinstance(codes, str):
        return [codes]
    if isinstance(codes, dict):
        return [code for value in codes.values() for code in _flatten(value)]
    return [code for item in codes for code in _flatten(item)]


def api_exception_handler(exc, context):
    # DRF converts these Django exceptions internally; do it here too so the code is kept.
    if isinstance(exc, Http404):
        exc = NotFound()
    elif isinstance(exc, DjangoPermissionDenied):
        exc = PermissionDenied()
    elif isinstance(exc, IntegrityError) and _is_unique_violation(exc):
        # Two identical requests at once: the services' checks passed, the database said no.
        exc = Conflict(code="duplicate_record")

    response = exception_handler(exc, context)
    if response is None:
        return None

    if isinstance(exc, ValidationError):
        codes = exc.get_codes()
        if isinstance(codes, dict):
            fields = {name: _flatten(value) for name, value in codes.items()}
            errors = fields.pop("non_field_errors", [])
        else:
            fields, errors = {}, _flatten(codes)
        response.data = {"code": "validation_error", "fields": fields, "errors": errors}
    else:
        code = exc.get_codes() if hasattr(exc, "get_codes") else "error"
        response.data = {"code": code if isinstance(code, str) else "error"}
    return response
