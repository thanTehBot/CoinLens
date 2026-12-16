import { useState } from "react";
import { Text, TextInput, TouchableOpacity, View } from "react-native";
import styles from "../theme/styles";

// A password field with a Show/Hide toggle.
export default function PasswordInput({ label, value, onChangeText, autoComplete }) {
  const [visible, setVisible] = useState(false);

  return (
    <View style={styles.passwordField}>
      <TextInput
        style={[styles.input, styles.passwordInput]}
        placeholder={label}
        accessibilityLabel={label}
        placeholderTextColor="rgba(255,215,0,0.35)"
        value={value}
        onChangeText={onChangeText}
        secureTextEntry={!visible}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete={autoComplete}
      />
      <TouchableOpacity
        style={styles.passwordToggle}
        onPress={() => setVisible(current => !current)}
        accessibilityRole="button"
        accessibilityLabel={(visible ? "Hide " : "Show ") + label.toLowerCase()}
      >
        <Text style={styles.passwordToggleText}>{visible ? "Hide" : "Show"}</Text>
      </TouchableOpacity>
    </View>
  );
}
