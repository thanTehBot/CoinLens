import Constants, { ExecutionEnvironment } from "expo-constants";

import { API_BASE_URL } from "../api/client";
import { normalizeSponsor } from "../../adsLogic";

// The ads SDK is native code, which Expo Go doesn't include. Requiring it
// there throws, so ads simply stay off in Expo Go and appear in dev and
// store builds.
const IS_EXPO_GO = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

let sdk = null;
if (!IS_EXPO_GO) {
  try {
    sdk = require("react-native-google-mobile-ads");
  } catch {
    sdk = null;
  }
}

export function getAdsSdk() {
  return sdk;
}

let initPromise = null;

// Asks for ad consent where the law requires it (EEA, UK, Switzerland - the
// form only appears there, and only once a privacy message is published in
// the AdMob console), then starts the SDK. Resolves true when ads may be
// requested. Safe to call more than once.
export function initAds() {
  if (!sdk) return Promise.resolve(false);
  if (!initPromise) {
    initPromise = (async () => {
      const { default: mobileAds, AdsConsent, MaxAdContentRating } = sdk;
      try {
        await AdsConsent.gatherConsent();
      } catch {
        // No consent message set up or no network: fall through and let the
        // stored consent state decide.
      }
      try {
        const { canRequestAds } = await AdsConsent.getConsentInfo();
        if (!canRequestAds) return false;
        await mobileAds().setRequestConfiguration({ maxAdContentRating: MaxAdContentRating.PG });
        await mobileAds().initialize();
        return true;
      } catch {
        return false;
      }
    })();
  }
  return initPromise;
}

// True when EEA/UK users must be offered a way to change their ad consent.
export async function privacyOptionsRequired() {
  if (!sdk) return false;
  try {
    const info = await sdk.AdsConsent.getConsentInfo();
    return info.privacyOptionsRequirementStatus === sdk.AdsConsentPrivacyOptionsRequirementStatus.REQUIRED;
  } catch {
    return false;
  }
}

export async function showPrivacyOptions() {
  if (sdk) await sdk.AdsConsent.showPrivacyOptionsForm();
}

// The direct sponsor (sold by the team, configured on the server) - or null
// to fall back to AdMob. Fetched every time a banner appears: the server
// counts these requests as the impressions it reports to the sponsor.
export function fetchSponsor() {
  if (!API_BASE_URL) return Promise.resolve(null);
  return fetch(`${API_BASE_URL}/api/sponsor`)
    .then(res => (res.ok ? res.json() : null))
    .then(normalizeSponsor)
    .catch(() => null);
}
