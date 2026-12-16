import { useEffect, useState } from "react";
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
import { friendlyAuthError, isValidEmail, newPasswordError } from "../../../authLogic";
import { supabase } from "../../api/supabase";

// Supabase's email code is 6 digits by default and can be set up to 10.
const CODE_MIN_LENGTH = 6;
const CODE_MAX_LENGTH = 10;
// Supabase refuses a second reset email within 60 seconds.
const RESEND_WAIT_SECONDS = 60;

// Two steps: enter your email, then the code from Supabase's reset email and
// a new password. A correct code signs the user in, so Root keeps this screen
// up until the new password is saved, then onDone() shows Home.
export default function ForgotPasswordScreen({ initialEmail, onDone, onCancel }) {
  const [step, setStep] = useState("email");
  const [email, setEmail] = useState(initialEmail || "");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [codeAccepted, setCodeAccepted] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const cleanEmail = email.trim().toLowerCase();
  const resendWait = Math.max(0, Math.ceil((resendAt - now) / 1000));

  async function sendCode() {
    setError("");
    if (!isValidEmail(cleanEmail)) {
      setError("Enter a valid email address, like name@example.com.");
      return;
    }
    setLoading(true);
    try {
      // Supabase sends this whether or not the address has an account, so
      // the reply never reveals who has one.
      const { error: sendError } = await supabase.auth.resetPasswordForEmail(cleanEmail);
      if (sendError) throw sendError;
      setResendAt(Date.now() + RESEND_WAIT_SECONDS * 1000);
      setCode("");
      setStep("code");
    } catch (e) {
      setError(friendlyAuthError(e));
    } finally {
      setLoading(false);
    }
  }

  async function resetPassword() {
    setError("");
    if (!codeAccepted && code.length < CODE_MIN_LENGTH) {
      setError("Enter the code from your email.");
      return;
    }
    const passwordProblem = newPasswordError(password, confirmPassword);
    if (passwordProblem) {
      setError(passwordProblem);
      return;
    }
    setLoading(true);
    try {
      // A code works once. If saving the password fails afterwards, the user
      // is already signed in, so a retry only needs to save the password.
      if (!codeAccepted) {
        const { error: verifyError } = await supabase.auth.verifyOtp({ email: cleanEmail, token: code, type: "recovery" });
        if (verifyError) throw verifyError;
        setCodeAccepted(true);
      }
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      onDone();
    } catch (e) {
      setError(friendlyAuthError(e));
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.authContainer} keyboardShouldPersistTaps="handled">
          <View style={styles.authLogoRow}>
            <GoldCoin size={52} />
            <Text style={styles.authAppTitle}>Reset Password</Text>
            <Text style={styles.codeHint}>
              {step === "email"
                ? "Enter the email you signed up with and we'll send you a code."
                : codeAccepted
                  ? "Code accepted. Choose your new password."
                  : `If ${cleanEmail} has an account, we sent it a code. Enter it below with your new password.`}
            </Text>
          </View>

          <View style={styles.authForm}>
            {step === "email" ? (
              <TextInput
                style={styles.input}
                placeholder="Email"
                placeholderTextColor="rgba(255,215,0,0.35)"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
              />
            ) : (
              <>
                {!codeAccepted ? (
                  <TextInput
                    style={[styles.input, styles.codeInput]}
                    value={code}
                    onChangeText={text => setCode(text.replace(/\D/g, "").slice(0, CODE_MAX_LENGTH))}
                    placeholder="000000"
                    placeholderTextColor="rgba(255,215,0,0.2)"
                    keyboardType="number-pad"
                    maxLength={CODE_MAX_LENGTH}
                    autoComplete="one-time-code"
                    textContentType="oneTimeCode"
                    autoFocus
                    accessibilityLabel="Reset code"
                  />
                ) : null}
                <PasswordInput label="New Password" value={password} onChangeText={setPassword} autoComplete="new-password" />
                <PasswordInput label="Confirm New Password" value={confirmPassword} onChangeText={setConfirmPassword} autoComplete="new-password" />
              </>
            )}

            {error ? <Text style={styles.authError}>{error}</Text> : null}

            <TouchableOpacity style={styles.primaryBtn} onPress={step === "email" ? sendCode : resetPassword} disabled={loading}>
              {loading
                ? <ActivityIndicator color="#000" />
                : <Text style={styles.primaryBtnText}>{step === "email" ? "Send Code" : "Change Password"}</Text>}
            </TouchableOpacity>

            {step === "code" && !codeAccepted ? (
              <TouchableOpacity style={styles.secondaryBtn} onPress={sendCode} disabled={loading || resendWait > 0}>
                <Text style={[styles.secondaryBtnText, (loading || resendWait > 0) && { opacity: 0.4 }]}>
                  {resendWait > 0 ? `Send a New Code in ${resendWait}s` : "Send a New Code"}
                </Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity style={styles.guestBtn} onPress={onCancel} disabled={loading}>
              <Text style={styles.guestBtnText}>{codeAccepted ? "Skip for Now" : "Back to Sign In"}</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
