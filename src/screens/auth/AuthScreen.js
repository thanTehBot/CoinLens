import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import GoldCoin from "../../components/GoldCoin";
import PasswordInput from "../../components/PasswordInput";
import styles from "../../theme/styles";
import { EMAIL_NOT_CONFIRMED_MESSAGE, isValidEmail } from "../../../authLogic";

export default function AuthScreen({ onSignIn, onSignUp, onResendConfirmation, onForgotPassword, onGuest }) {
  const [tab, setTab] = useState("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [offerSignUp, setOfferSignUp] = useState(false);
  const [notice, setNotice] = useState("");
  const [offerResend, setOfferResend] = useState(false);

  function switchToSignUp() {
    setTab("signup");
    setConfirmPassword("");
    setError("");
    setOfferSignUp(false);
  }

  async function resendConfirmation() {
    setError("");
    setLoading(true);
    try {
      await onResendConfirmation(email.trim().toLowerCase());
      setOfferResend(false);
      setNotice(`We sent a new link to ${email.trim().toLowerCase()}. Tap it, then sign in here.`);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit() {
    setError("");
    setNotice("");
    setOfferSignUp(false);
    setOfferResend(false);
    setLoading(true);
    try {
      if (tab === "signup") {
        if (!name.trim()) throw new Error("Username is required.");
        if (!email.trim()) throw new Error("Email is required.");
        if (!isValidEmail(email)) throw new Error("Enter a valid email address, like name@example.com.");
        if (password.length < 6) throw new Error("Password must be at least 6 characters.");
        if (!confirmPassword) throw new Error("Please confirm your password.");
        if (password !== confirmPassword) throw new Error("Passwords do not match.");
        const { needsConfirmation } = await onSignUp(name.trim(), email.trim().toLowerCase(), password);
        if (needsConfirmation) {
          setTab("signin");
          setPassword("");
          setConfirmPassword("");
          setNotice(`Almost done! We sent a link to ${email.trim().toLowerCase()}. Tap it to confirm your email, then sign in here.`);
        }
      } else {
        if (!email.trim() || !password) throw new Error("Enter your email and password.");
        if (!isValidEmail(email)) throw new Error("Enter a valid email address, like name@example.com.");
        await onSignIn(email.trim().toLowerCase(), password);
      }
    } catch (e) {
      setError(e.message);
      if (e.message.includes("Email not found")) setOfferSignUp(true);
      if (e.message === EMAIL_NOT_CONFIRMED_MESSAGE) setOfferResend(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.authContainer} keyboardShouldPersistTaps="handled">
          <View style={styles.authLogoRow}>
            <GoldCoin size={52} />
            <Text style={styles.authAppTitle}>Obverse</Text>
          </View>

          <View style={styles.authTabRow}>
            {["signin", "signup"].map(t => (
              <TouchableOpacity key={t} style={[styles.authTab, tab === t && styles.authTabActive]} onPress={() => { setTab(t); setConfirmPassword(""); setError(""); setNotice(""); setOfferResend(false); }}>
                <Text style={[styles.authTabText, tab === t && styles.authTabTextActive]}>{t === "signin" ? "Sign In" : "Sign Up"}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.authForm}>
            {tab === "signup" && (
              <TextInput style={styles.input} placeholder="Username" placeholderTextColor="rgba(255,215,0,0.35)" value={name} onChangeText={setName} autoCapitalize="none" />
            )}
            <TextInput style={styles.input} placeholder="Email" placeholderTextColor="rgba(255,215,0,0.35)" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" />
            <PasswordInput key={tab} label="Password" value={password} onChangeText={setPassword} autoComplete={tab === "signup" ? "new-password" : "current-password"} />
            {tab === "signup" && (
              <PasswordInput label="Confirm Password" value={confirmPassword} onChangeText={setConfirmPassword} autoComplete="new-password" />
            )}
            {tab === "signin" && (
              <TouchableOpacity style={styles.forgotPasswordBtn} onPress={() => onForgotPassword(email.trim().toLowerCase())}>
                <Text style={styles.forgotPasswordText}>Forgot password?</Text>
              </TouchableOpacity>
            )}
            {notice ? <Text style={styles.authNotice}>{notice}</Text> : null}
            {error ? <Text style={styles.authError}>{error}</Text> : null}
            {offerResend ? (
              <TouchableOpacity style={styles.authRecoverBtn} onPress={resendConfirmation} disabled={loading}>
                <Text style={styles.authRecoverText}>Send the confirmation link again</Text>
              </TouchableOpacity>
            ) : null}
            {offerSignUp ? (
              <TouchableOpacity style={styles.authRecoverBtn} onPress={switchToSignUp}>
                <Text style={styles.authRecoverText}>No account found — create one with this email?</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity style={styles.primaryBtn} onPress={handleSubmit} disabled={loading}>
              {loading
                ? <ActivityIndicator color="#000" />
                : <Text style={styles.primaryBtnText}>{tab === "signup" ? "Create Account" : "Sign In"}</Text>}
            </TouchableOpacity>
            <TouchableOpacity style={styles.guestBtn} onPress={onGuest}>
              <Text style={styles.guestBtnText}>Use as Guest</Text>
              <Text style={styles.guestBtnSubtext}>Try the camera without an account — sign in to identify a coin and see its value.</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
