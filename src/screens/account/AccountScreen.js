import { useEffect, useState } from "react";
import { Alert, Linking, ScrollView, Text, TouchableOpacity, View } from "react-native";
import Constants from "expo-constants";
import { SafeAreaView } from "react-native-safe-area-context";
import GoldCoin from "../../components/GoldCoin";
import Header from "../../components/Header";
import styles from "../../theme/styles";
import { isAdminUser } from "../../../authLogic";
import { fetchSubscriptionStatus, subscribeNow } from "../../api/client";
import { privacyOptionsRequired, showPrivacyOptions } from "../../ads/ads";

const RECENT_SCANS_LIMIT = 5;
const PRIVACY_POLICY_URL = Constants.expoConfig?.extra?.privacyPolicyUrl?.trim() || "";

function membershipLabel(subscription) {
  if (!subscription) return "";
  if (subscription.is_admin) return "Admin - unlimited scanning";
  if (subscription.is_subscribed) {
    const until = subscription.subscribed_until ? new Date(subscription.subscribed_until).toLocaleDateString() : null;
    return until ? `Subscribed - renews ${until}` : "Subscribed";
  }
  if (subscription.in_trial) {
    const days = subscription.trial_days_remaining;
    return `Free trial - ${days} day${days === 1 ? "" : "s"} left`;
  }
  return "Trial ended";
}

export default function AccountScreen({ navigate, user, userScans, onSignOut, onDeleteAccount }) {
  const scans = userScans || [];
  const initials = user.name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2);
  // userScans is oldest-first (for badge streak logic); show newest-first here.
  const recentScans = [...scans].reverse().slice(0, RECENT_SCANS_LIMIT);
  const [subscription, setSubscription] = useState(null);
  const [subscribing, setSubscribing] = useState(false);
  const [subscribeError, setSubscribeError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [showAdPrivacy, setShowAdPrivacy] = useState(false);

  function confirmDeleteAccount() {
    Alert.alert(
      "Delete Account?",
      "This permanently deletes your account and all of your saved scans. This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: handleDeleteAccount },
      ],
    );
  }

  async function handleDeleteAccount() {
    setDeleting(true);
    setDeleteError("");
    try {
      await onDeleteAccount();
    } catch (e) {
      setDeleteError(e.message || "Could not delete your account. Try again.");
      setDeleting(false);
    }
  }

  useEffect(() => {
    let mounted = true;
    fetchSubscriptionStatus()
      .then(status => { if (mounted) setSubscription(status); })
      .catch(() => {
        // Non-fatal: the rest of the Account screen still works without it.
      });
    privacyOptionsRequired().then(required => { if (mounted) setShowAdPrivacy(required); });
    return () => { mounted = false; };
  }, []);

  async function handleSubscribe() {
    setSubscribing(true);
    setSubscribeError("");
    try {
      setSubscription(await subscribeNow());
    } catch (e) {
      setSubscribeError(e.message || "Could not complete the subscription. Try again.");
    } finally {
      setSubscribing(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header title="Account" onBack={() => navigate("home")} />
      <ScrollView contentContainerStyle={styles.accountContainer}>
        <View style={styles.profileSection}>
          <View style={[styles.avatarCircle, styles.avatarCircleLarge]}>
            <Text style={styles.avatarInitials}>{initials}</Text>
          </View>
          <Text style={styles.profileName}>{user.name}</Text>
          <Text style={styles.profileEmail}>{user.email}</Text>
          <View style={isAdminUser(user) ? styles.roleBadgeAdmin : styles.roleBadgeMember}>
            <Text style={styles.roleBadgeText}>{isAdminUser(user) ? "🛡 Admin" : "Member"}</Text>
          </View>
          {subscription && !subscription.is_admin && subscription.paywall_enabled !== false ? (
            <View style={styles.membershipRow}>
              <Text style={styles.membershipText}>{membershipLabel(subscription)}</Text>
              {!subscription.has_access ? (
                <TouchableOpacity style={styles.membershipBtn} onPress={handleSubscribe} disabled={subscribing}>
                  <Text style={styles.membershipBtnText}>{subscribing ? "Subscribing..." : "Subscribe for $5/mo"}</Text>
                </TouchableOpacity>
              ) : null}
              {subscribeError ? <Text style={styles.authError}>{subscribeError}</Text> : null}
            </View>
          ) : null}
        </View>

        {(() => {
          const netWorth = scans.reduce((sum, s) => sum + (s.estimated_value ?? 0), 0);
          const timeLabel = (() => {
            if (!user.createdAt) return "New";
            const days = Math.floor((Date.now() - user.createdAt) / 86400000);
            if (days < 1) return "Today";
            if (days < 30) return `${days}d`;
            if (days < 365) return `${Math.floor(days / 30)}mo`;
            return `${Math.floor(days / 365)}yr`;
          })();
          return (
            <View style={styles.statsGrid}>
              <View style={styles.statBox}>
                <Text style={styles.statNumber}>{scans.length}</Text>
                <Text style={styles.statLabel}>Coins Scanned</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statNumber}>{timeLabel}</Text>
                <Text style={styles.statLabel}>Time as Member</Text>
              </View>
              <View style={[styles.statBox, styles.statBoxWide]}>
                <Text style={styles.statNumber}>${netWorth.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}</Text>
                <Text style={styles.statLabel}>Est. Net Worth</Text>
              </View>
            </View>
          );
        })()}

        <TouchableOpacity style={styles.detailedStatsBtn} onPress={() => navigate("stats")}>
          <Text style={styles.detailedStatsBtnText}>Detailed Stats →</Text>
        </TouchableOpacity>

        <Text style={styles.sectionTitle}>Recent Scans</Text>

        {recentScans.length === 0 ? (
          <Text style={styles.searchEmpty}>No coins scanned yet.</Text>
        ) : recentScans.map((scan) => (
          <View key={scan.id} style={styles.recentItem}>
            <GoldCoin size={38} />
            <View style={styles.recentText}>
              <Text style={styles.recentName}>{scan.coin_name}</Text>
              <Text style={styles.recentDetail}>
                {new Date(scan.scanned_at).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })}
                {scan.estimated_value != null ? `  ·  ~$${scan.estimated_value.toLocaleString(undefined, { maximumFractionDigits: 2 })}` : ""}
              </Text>
            </View>
          </View>
        ))}

        {isAdminUser(user) && (
          <View style={styles.adminPanelGlow}>
            <TouchableOpacity style={styles.adminPanelBtn} onPress={() => navigate("admin")}>
              <Text style={styles.adminPanelBtnText}>🛡 Admin Panel</Text>
            </TouchableOpacity>
          </View>
        )}

        <TouchableOpacity style={styles.signOutBtn} onPress={onSignOut} disabled={deleting}>
          <Text style={styles.signOutText}>Sign Out</Text>
        </TouchableOpacity>

        {PRIVACY_POLICY_URL ? (
          <TouchableOpacity style={styles.accountLinkBtn} onPress={() => Linking.openURL(PRIVACY_POLICY_URL)}>
            <Text style={styles.accountLinkText}>Privacy Policy</Text>
          </TouchableOpacity>
        ) : null}

        {showAdPrivacy ? (
          <TouchableOpacity style={styles.accountLinkBtn} onPress={() => showPrivacyOptions().catch(() => {})}>
            <Text style={styles.accountLinkText}>Ad Privacy Choices</Text>
          </TouchableOpacity>
        ) : null}

        <TouchableOpacity style={styles.accountLinkBtn} onPress={confirmDeleteAccount} disabled={deleting}>
          <Text style={styles.deleteAccountText}>{deleting ? "Deleting Account..." : "Delete Account"}</Text>
        </TouchableOpacity>
        {deleteError ? <Text style={styles.authError}>{deleteError}</Text> : null}
      </ScrollView>
    </SafeAreaView>
  );
}
