// Pure banner-ad decisions, kept free of React Native imports so node --test
// can cover them. src/components/AdBanner.js does the rendering.

const SPONSOR_TEXT_MAX = 90;
const SPONSOR_NAME_MAX = 40;

function isHttpsUrl(value) {
  return typeof value === "string" && /^https:\/\/[^\s]+$/i.test(value.trim());
}

// Turns the server's /api/sponsor payload into a safe sponsor object, or
// null when no direct sponsor is running. Anything malformed counts as "no
// sponsor" so a bad server setting falls back to AdMob instead of showing a
// broken banner.
function normalizeSponsor(payload) {
  const sponsor = payload && payload.sponsor;
  if (!sponsor || typeof sponsor !== "object") return null;

  const name = String(sponsor.name || "").trim().slice(0, SPONSOR_NAME_MAX);
  const text = String(sponsor.text || "").trim().slice(0, SPONSOR_TEXT_MAX);
  const clickUrl = String(sponsor.click_url || "").trim();
  if (!name || !isHttpsUrl(clickUrl)) return null;

  const imageUrl = isHttpsUrl(sponsor.image_url) ? sponsor.image_url.trim() : null;
  if (!text && !imageUrl) return null;

  return { name, text, clickUrl, imageUrl };
}

// Production AdMob unit id for this platform, or null. Development builds
// always use Google's test unit: clicking real ads during testing gets an
// AdMob account suspended.
function pickAdUnitId({ platform, isDev, testUnitId, unitIds }) {
  if (isDev) return testUnitId || null;
  const id = String((unitIds || {})[platform] || "").trim();
  return /^ca-app-pub-\d+\/\d+$/.test(id) ? id : null;
}

// What one banner slot shows. A direct sponsor wins over AdMob, because a
// sold placement is a promise to that advertiser.
function chooseBanner({ sponsor, adsAvailable, unitId }) {
  if (sponsor) return { kind: "sponsor", sponsor };
  if (adsAvailable && unitId) return { kind: "admob", unitId };
  return { kind: "none" };
}

module.exports = { normalizeSponsor, pickAdUnitId, chooseBanner };
