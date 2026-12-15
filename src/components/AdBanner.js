import { useEffect, useState } from "react";
import { Image, Linking, Platform, Text, TouchableOpacity, View } from "react-native";

import styles from "../theme/styles";
import { chooseBanner, pickAdUnitId } from "../../adsLogic";
import { fetchSponsor, getAdsSdk, initAds } from "../ads/ads";

// Production unit ids come from the EAS build environment (public values,
// like the other EXPO_PUBLIC settings).
const UNIT_IDS = {
  ios: process.env.EXPO_PUBLIC_ADMOB_BANNER_IOS,
  android: process.env.EXPO_PUBLIC_ADMOB_BANNER_ANDROID,
};

// One banner slot at the bottom of a screen: a direct sponsor if the server
// has one running, otherwise an AdMob banner, otherwise nothing at all.
export default function AdBanner() {
  const [sponsor, setSponsor] = useState(null);
  const [adsAvailable, setAdsAvailable] = useState(false);
  const [adFailed, setAdFailed] = useState(false);

  useEffect(() => {
    let mounted = true;
    fetchSponsor().then(found => { if (mounted) setSponsor(found); });
    initAds().then(ok => { if (mounted) setAdsAvailable(ok); });
    return () => { mounted = false; };
  }, []);

  const sdk = getAdsSdk();
  const unitId = pickAdUnitId({
    platform: Platform.OS,
    // Preview builds set this in eas.json so testers only ever see test ads.
    isDev: __DEV__ || process.env.EXPO_PUBLIC_ADMOB_TEST_ADS === "true",
    testUnitId: sdk?.TestIds.ADAPTIVE_BANNER,
    unitIds: UNIT_IDS,
  });
  const banner = chooseBanner({ sponsor, adsAvailable: adsAvailable && !adFailed, unitId });

  if (banner.kind === "sponsor") {
    const { name, text, clickUrl, imageUrl } = banner.sponsor;
    return (
      <TouchableOpacity
        style={styles.adBanner}
        onPress={() => Linking.openURL(clickUrl)}
        accessibilityRole="link"
        accessibilityLabel={`Sponsored: ${name}. ${text}`}
      >
        <Text style={styles.adBannerLabel}>Sponsored</Text>
        {imageUrl ? (
          <Image source={{ uri: imageUrl }} style={styles.sponsorImage} resizeMode="contain" />
        ) : (
          <Text style={styles.sponsorText} numberOfLines={2}>
            <Text style={styles.sponsorName}>{name}</Text>
            {text ? ` - ${text}` : ""}
          </Text>
        )}
      </TouchableOpacity>
    );
  }

  if (banner.kind === "admob") {
    const { BannerAd, BannerAdSize } = sdk;
    return (
      <View style={styles.adBanner}>
        <BannerAd
          unitId={banner.unitId}
          size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
          requestOptions={{ requestNonPersonalizedAdsOnly: true }}
          onAdFailedToLoad={() => setAdFailed(true)}
        />
      </View>
    );
  }

  return null;
}
