"""
PayPal REST Orders v2 & Webhook Verification Service.

Handles OAuth2 token acquisition (with short-lived in-memory caching),
server-side CNY -> USD settlement conversion, Orders v2 creation/capture,
and cryptographic webhook signature verification.
"""
from __future__ import annotations

import logging
import threading
import time
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Dict, Optional

import requests
from fastapi import HTTPException

from config import get_settings

logger = logging.getLogger(__name__)

_token_lock = threading.Lock()
_token_cache: Dict[str, Any] = {
    "access_token": "",
    "expires_at": 0.0,
    "base_url": "",
}


def get_paypal_base_url() -> str:
    settings = get_settings()
    mode = (settings.PAYPAL_MODE or "live").strip().lower()
    if mode == "sandbox":
        return "https://api-m.sandbox.paypal.com"
    return "https://api-m.paypal.com"


def is_paypal_configured() -> bool:
    settings = get_settings()
    return bool((settings.PAYPAL_CLIENT_ID or "").strip() and (settings.PAYPAL_CLIENT_SECRET or "").strip())


def cny_to_paypal_amount(cny_amount: float) -> Decimal:
    """Convert an authoritative CNY price into USD for PayPal settlement."""
    settings = get_settings()
    rate = Decimal(str(settings.PAYPAL_CNY_TO_USD_RATE or 0.14))
    amt_cny = Decimal(str(cny_amount or 0))
    if amt_cny <= Decimal("0.00"):
        raise HTTPException(status_code=400, detail="Amount must be greater than zero for card payment.")
    converted = (amt_cny * rate).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    if converted < Decimal("1.00"):
        converted = Decimal("1.00")
    return converted


def get_paypal_access_token(force_refresh: bool = False) -> str:
    settings = get_settings()
    client_id = (settings.PAYPAL_CLIENT_ID or "").strip()
    client_secret = (settings.PAYPAL_CLIENT_SECRET or "").strip()
    if not client_id or not client_secret:
        raise HTTPException(
            status_code=503,
            detail="PayPal card payments are not configured yet on this server.",
        )

    base_url = get_paypal_base_url()
    now = time.monotonic()

    with _token_lock:
        if (
            not force_refresh
            and _token_cache["access_token"]
            and _token_cache["base_url"] == base_url
            and now < float(_token_cache["expires_at"]) - 60.0
        ):
            return _token_cache["access_token"]

        try:
            resp = requests.post(
                f"{base_url}/v1/oauth2/token",
                auth=(client_id, client_secret),
                data={"grant_type": "client_credentials"},
                headers={"Accept": "application/json", "Accept-Language": "en_US"},
                timeout=15,
            )
        except requests.RequestException as exc:
            logger.error("PayPal OAuth request failed: %s", exc)
            raise HTTPException(status_code=502, detail="Unable to reach PayPal gateway.")

        if resp.status_code != 200:
            logger.error("PayPal OAuth error HTTP %s: %s", resp.status_code, resp.text[:300])
            raise HTTPException(
                status_code=502,
                detail="PayPal merchant authentication failed. Verify PayPal credentials.",
            )

        data = resp.json()
        token = data.get("access_token") or ""
        expires_in = int(data.get("expires_in") or 3000)
        if not token:
            raise HTTPException(status_code=502, detail="PayPal returned an empty access token.")

        _token_cache["access_token"] = token
        _token_cache["expires_at"] = now + max(60, expires_in)
        _token_cache["base_url"] = base_url
        return token


def extract_paypal_approve_url(pp_response: Dict[str, Any]) -> Optional[str]:
    """Extract PayPal's hosted approval/checkout URL from Orders v2 HATEOAS links."""
    links = pp_response.get("links") or []
    for preferred_rel in ("payer-action", "approve"):
        for link in links:
            if isinstance(link, dict) and link.get("rel") == preferred_rel:
                href = (link.get("href") or "").strip()
                if href.startswith("https://"):
                    return href
    return None


def create_paypal_order(
    *,
    amount_value: Decimal,
    currency_code: str,
    description: str,
    custom_id: str,
    invoice_id: str,
    return_url: Optional[str] = None,
    cancel_url: Optional[str] = None,
) -> Dict[str, Any]:
    token = get_paypal_access_token()
    base_url = get_paypal_base_url()

    app_context: Dict[str, Any] = {
        "brand_name": "Sound It",
        "landing_page": "NO_PREFERENCE",
        "shipping_preference": "NO_SHIPPING",
        "user_action": "PAY_NOW",
    }
    if return_url:
        app_context["return_url"] = return_url
    if cancel_url:
        app_context["cancel_url"] = cancel_url

    payload = {
        "intent": "CAPTURE",
        "purchase_units": [
            {
                "reference_id": invoice_id[:127],
                "custom_id": custom_id[:127],
                "invoice_id": invoice_id[:127],
                "description": description[:127],
                "amount": {
                    "currency_code": currency_code.upper(),
                    "value": f"{amount_value:.2f}",
                },
            }
        ],
        "application_context": app_context,
    }

    try:
        resp = requests.post(
            f"{base_url}/v2/checkout/orders",
            json=payload,
            headers={
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json",
                "PayPal-Request-Id": invoice_id[:108],
            },
            timeout=20,
        )
        if resp.status_code == 401:
            token = get_paypal_access_token(force_refresh=True)
            resp = requests.post(
                f"{base_url}/v2/checkout/orders",
                json=payload,
                headers={
                    "Authorization": f"Bearer {token}",
                    "Content-Type": "application/json",
                    "PayPal-Request-Id": invoice_id[:108],
                },
                timeout=20,
            )
    except requests.RequestException as exc:
        logger.error("PayPal create order request failed: %s", exc)
        raise HTTPException(status_code=502, detail="Unable to create PayPal checkout order.")

    if resp.status_code not in (200, 201):
        logger.error("PayPal create order error HTTP %s: %s", resp.status_code, resp.text[:400])
        raise HTTPException(status_code=502, detail="PayPal declined order initialization.")

    return resp.json()


def capture_paypal_order(paypal_order_id: str) -> Dict[str, Any]:
    token = get_paypal_access_token()
    base_url = get_paypal_base_url()

    try:
        resp = requests.post(
            f"{base_url}/v2/checkout/orders/{paypal_order_id}/capture",
            json={},
            headers={
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json",
            },
            timeout=20,
        )
        if resp.status_code == 401:
            token = get_paypal_access_token(force_refresh=True)
            resp = requests.post(
                f"{base_url}/v2/checkout/orders/{paypal_order_id}/capture",
                json={},
                headers={
                    "Authorization": f"Bearer {token}",
                    "Content-Type": "application/json",
                },
                timeout=20,
            )
    except requests.RequestException as exc:
        logger.error("PayPal capture request failed for %s: %s", paypal_order_id, exc)
        raise HTTPException(status_code=502, detail="Unable to capture PayPal payment.")

    if resp.status_code not in (200, 201):
        logger.error("PayPal capture error HTTP %s for %s: %s", resp.status_code, paypal_order_id, resp.text[:400])
        raise HTTPException(status_code=400, detail="Card or PayPal payment was not completed.")

    return resp.json()


def verify_webhook_signature(headers: Dict[str, str], event_body: Dict[str, Any]) -> bool:
    """Verify PayPal webhook authenticity via PayPal's signature verification API (fail-closed)."""
    settings = get_settings()
    webhook_id = (settings.PAYPAL_WEBHOOK_ID or "").strip()
    if not webhook_id or not is_paypal_configured():
        logger.warning("PayPal webhook verification skipped/rejected: PAYPAL_WEBHOOK_ID not configured")
        return False

    lower_headers = {k.lower(): v for k, v in headers.items()}
    transmission_id = lower_headers.get("paypal-transmission-id", "")
    transmission_time = lower_headers.get("paypal-transmission-time", "")
    cert_url = lower_headers.get("paypal-cert-url", "")
    auth_algo = lower_headers.get("paypal-auth-algo", "")
    transmission_sig = lower_headers.get("paypal-transmission-sig", "")

    if not all([transmission_id, transmission_time, cert_url, auth_algo, transmission_sig]):
        return False

    token = get_paypal_access_token()
    base_url = get_paypal_base_url()
    payload = {
        "auth_algo": auth_algo,
        "cert_url": cert_url,
        "transmission_id": transmission_id,
        "transmission_sig": transmission_sig,
        "transmission_time": transmission_time,
        "webhook_id": webhook_id,
        "webhook_event": event_body,
    }

    try:
        resp = requests.post(
            f"{base_url}/v1/notifications/verify-webhook-signature",
            json=payload,
            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
            timeout=15,
        )
        if resp.status_code != 200:
            return False
        data = resp.json()
        return data.get("verification_status") == "SUCCESS"
    except Exception as exc:
        logger.error("PayPal webhook verification error: %s", exc)
        return False
