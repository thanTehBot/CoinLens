import { useCallback, useEffect, useRef, useState } from "react";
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
import styles from "../../theme/styles";
import { sendLoginCode, verifyLoginCode } from "../../api/client";

const CODE_LENGTH = 6;

function formatSeconds(totalSeconds) {
  const s = Math.max(0, Math.ceil(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export default function VerifyCodeScreen({ email, onVerified, onCancel }) {
  const [code, setCode] = useState("");
  const [sending, setSending] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState("");
  const [expiresAt, setExpiresAt] = useState(null);
  const [resendAt, setResendAt] = useState(null);
  const [now, setNow] = useState(Date.now());
  const inputRef = useRef(null);
  const onVerifiedRef = useRef(onVerified);
  onVerifiedRef.current = onVerified;

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const requestCode = useCallback(async () => {
    setSending(true);
    setError("");
    try {
      const result = await sendLoginCode();
      if (result.verified) {
        onVerifiedRef.current();
        return;
      }
      const received = Date.now();
      setExpiresAt(received + result.expires_in_seconds * 1000);
      setResendAt(received + result.resend_in_seconds * 1000);
      setNow(received);
      if (result.sent) setCode("");
    } catch (e) {
      setError(e.message || "Could not send your code. Try again.");
    } finally {
      setSending(false);
    }
  }, []);

  useEffect(() => { requestCode(); }, [requestCode]);

  async function submit(value) {
    if (value.length !== CODE_LENGTH || verifying) return;
    setVerifying(true);
    setError("");
    try {
      await verifyLoginCode(value);
      onVerifiedRef.current();
    } catch (e) {
      setError(e.message || "Could not check your code. Try again.");
      setCode("");
      inputRef.current?.focus();
    } finally {
      setVerifying(false);
    }
  }

  function handleChange(text) {
    const digits = text.replace(/\D/g, "").slice(0, CODE_LENGTH);
    setCode(digits);
    if (digits.length === CODE_LENGTH) submit(digits);
  }

  const secondsLeft = expiresAt ? (expiresAt - now) / 1000 : 0;
  const expired = expiresAt !== null && secondsLeft <= 0;
  const resendWait = resendAt ? (resendAt - now) / 1000 : 0;
  const canResend = !sending && !verifying && (expired || resendWait <= 0);

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.authContainer} keyboardShouldPersistTaps="handled">
          <View style={styles.authLogoRow}>
            <GoldCoin size={52} />
            <Text style={styles.authAppTitle}>Check Your Email</Text>
            <Text style={styles.codeHint}>
              Enter the 6-digit code we sent to {email || "your email"}.
            </Text>
          </View>

          <View style={styles.authForm}>
            <TextInput
              ref={inputRef}
              style={[styles.input, styles.codeInput]}
              value={code}
              onChangeText={handleChange}
              placeholder="000000"
              placeholderTextColor="rgba(255,215,0,0.2)"
              keyboardType="number-pad"
              maxLength={CODE_LENGTH}
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              autoFocus
              editable={!verifying && !expired && expiresAt !== null}
              accessibilityLabel="Verification code"
            />

            {sending && expiresAt === null ? (
              <Text style={styles.codeHint}>Sending your code...</Text>
            ) : expired ? (
              <Text style={styles.codeHintExpired}>This code has expired. Send a new one.</Text>
            ) : expiresAt !== null ? (
              <Text style={styles.codeHint}>Code expires in {formatSeconds(secondsLeft)}</Text>
            ) : null}

            {error ? <Text style={styles.authError}>{error}</Text> : null}

            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => submit(code)}
              disabled={verifying || expired || code.length !== CODE_LENGTH}
            >
              {verifying
                ? <ActivityIndicator color="#000" />
                : <Text style={styles.primaryBtnText}>Verify</Text>}
            </TouchableOpacity>

            <TouchableOpacity style={styles.secondaryBtn} onPress={requestCode} disabled={!canResend}>
              {sending && expiresAt !== null
                ? <ActivityIndicator color="#FFD700" />
                : <Text style={[styles.secondaryBtnText, !canResend && { opacity: 0.4 }]}>
                    {canResend || expired ? "Send a New Code" : `Send a New Code in ${formatSeconds(resendWait)}`}
                  </Text>}
            </TouchableOpacity>

            <TouchableOpacity style={styles.guestBtn} onPress={onCancel} disabled={verifying}>
              <Text style={styles.guestBtnText}>Sign in with a different account</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
