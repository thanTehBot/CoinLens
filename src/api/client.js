import Constants from "expo-constants";

import { getAccessToken } from "./supabase";
import { ScanError, makeErrorDetail } from "../../scanErrorLogic";

export { ScanError, makeErrorDetail };

function resolveApiBaseUrl() {
  const envUrl = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();
  const configUrl = Constants.expoConfig?.extra?.apiBaseUrl?.trim();
  const url = envUrl || configUrl;

  return url ? url.replace(/\/$/, "") : "";
}

export const API_BASE_URL = resolveApiBaseUrl();

// General Flask fetch wrapper. Protected scan and listing requests use
// authenticatedRequest below to reject missing sessions before network access. Reads the
// current Supabase session and sends `Authorization: Bearer <access_token>`.
// Never sends user_id as proof of identity.
export async function apiFetch(path, options = {}) {
  const token = await getAccessToken();
  const headers = { ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const url = /^https?:\/\//.test(path) ? path : `${API_BASE_URL}${path}`;
  return fetch(url, { ...options, headers });
}

async function readJsonResponse(res) {
  try {
    return await res.json();
  } catch {
    throw new ScanError("server_error", `Server sent an unreadable response (HTTP ${res.status}).`);
  }
}

function throwForErrorResponse(res, data) {
  if (res.ok) return;

  const code = data?.error?.code || (res.status === 401 ? "auth_invalid" : res.status >= 500 ? "server_error" : "unknown");
  const message = data?.error?.message || `Obverse request failed (HTTP ${res.status}).`;
  const retryAfterSeconds = typeof data?.error?.retry_after_seconds === "number"
    ? data.error.retry_after_seconds
    : undefined;
  throw new ScanError(code, message, { retryAfterSeconds });
}

export function toLegacyScanResult(result) {
  if (!result) return null;
  return {
    coinData: result.identification || null,
    numistaData: result.numista || null,
    pcgsData: result.pcgs || null,
    valueEstimate: result.valuation?.status === "available" ? result.valuation : null,
    summary: result.summary || null,
    coinLensResult: result,
  };
}

export async function authenticatedRequest(path, { method = "GET", body, acceptResponse } = {}) {
  let token;
  try {
    token = await getAccessToken();
  } catch {
    throw new ScanError("auth_invalid", "Unable to read your session. Please sign in again.");
  }
  if (!token) {
    throw new ScanError("auth_required", "Sign in to identify and value coins.");
  }

  let res;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new ScanError("network", "No internet connection. Could not reach Obverse.");
  }

  const data = await readJsonResponse(res);
  if (acceptResponse?.(res, data)) {
    return data;
  }
  throwForErrorResponse(res, data);
  return data;
}

export async function identifyCoin(frontImage, backImage = null, sourceOrOptions = "camera") {
  const source = typeof sourceOrOptions === "string" ? sourceOrOptions : sourceOrOptions?.source;
  if (source !== "camera" && source !== "gallery") {
    throw new ScanError("photo", "Choose a camera or gallery photo before scanning.");
  }
  return authenticatedRequest("/api/identify-coin", {
    method: "POST",
    body: {
      front_image: frontImage,
      back_image: backImage || undefined,
      source,
      tz_offset_minutes: new Date().getTimezoneOffset(),
    },
    acceptResponse: (res, data) => res.status === 422 && data?.identification?.identifiable === false,
  });
}

export async function generateEbayListing(coinLensResultOrCoinData, numistaData, valueEstimate, summary) {
  const payload = coinLensResultOrCoinData?.identification
    ? coinLensResultOrCoinData
    : {
        identification: coinLensResultOrCoinData,
        numista: numistaData,
        valuation: valueEstimate,
        summary,
      };

  return authenticatedRequest("/api/generate-ebay-listing", { method: "POST", body: payload });
}

// Authoritative badges for the signed-in user: identity comes from the JWT
// server-side (never a client-supplied id), and eligibility is decided once
// in server/badges.py - see src/badges/badges.js for why the client no
// longer evaluates badge predicates itself.
export async function fetchMyBadges() {
  let res;
  try {
    res = await apiFetch(`/api/badges/me`);
  } catch {
    throw new ScanError("network", "No internet connection. Could not reach Obverse.");
  }
  const data = await readJsonResponse(res);
  throwForErrorResponse(res, data);
  return data;
}

// Trial/subscription status for the signed-in user - identity comes from the
// JWT server-side, never a client-supplied id. No real payment processor is
// wired up yet: subscribeNow() just extends the server's subscribed_until,
// simulating a successful monthly payment.
export async function fetchSubscriptionStatus() {
  return authenticatedRequest("/api/subscription-status");
}

export async function subscribeNow() {
  return authenticatedRequest("/api/subscribe", { method: "POST" });
}

export async function sendLoginCode() {
  return authenticatedRequest("/api/login-code/send", { method: "POST" });
}

export async function verifyLoginCode(code) {
  return authenticatedRequest("/api/login-code/verify", { method: "POST", body: { code } });
}

export async function deleteAccount() {
  return authenticatedRequest("/api/account", { method: "DELETE" });
}

