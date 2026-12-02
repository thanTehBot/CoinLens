import { StatusBar } from "expo-status-bar";
import { Text, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import ErrorBoundary from "./src/ErrorBoundary";
import Root from "./src/Root";
import { isSupabaseConfigured } from "./src/api/supabase";
import { API_BASE_URL } from "./src/api/client";
import styles from "./src/theme/styles";

function MissingConfig() {
  return (
    <View style={[styles.safeArea, styles.center]}>
      <Text style={styles.pageTitle}>Obverse Is Unavailable</Text>
      <Text style={styles.pageSubtitle}>This build is missing its server configuration. Please update the app or try again later.</Text>
    </View>
  );
}

export default function App() {
  const configured = isSupabaseConfigured && Boolean(API_BASE_URL);
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <ErrorBoundary>
        {configured ? <Root /> : <MissingConfig />}
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
