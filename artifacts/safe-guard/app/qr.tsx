import React from "react";
import { View, Text, StyleSheet } from "react-native";
import QRCode from "react-native-qrcode-svg";
import { SafeAreaView } from "react-native-safe-area-context";

const APP_URL = "https://expo.dev/accounts/nisha167/projects/safe-guard";

export default function QRScreen() {
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.title}>📱 Expo Go Download</Text>
        <Text style={styles.subtitle}>Scan to open SafeGuard</Text>
        
        <View style={styles.qrContainer}>
          <QRCode
            value={APP_URL}
            size={250}
            color="#00D4AA"
            backgroundColor="#0D0D0D"
          />
        </View>
        
        <Text style={styles.url}>{APP_URL}</Text>
        
        <Text style={styles.instructions}>
          1. Install Expo Go app{'\n'}
          2. Scan QR code{'\n'}
          3. Start using SafeGuard
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0D0D0D" },
  content: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  title: { fontSize: 24, fontWeight: "700", color: "#fff", marginBottom: 8 },
  subtitle: { fontSize: 16, color: "#888", marginBottom: 32 },
  qrContainer: {
    padding: 20,
    backgroundColor: "#fff",
    borderRadius: 16,
    marginBottom: 24,
  },
  url: { fontSize: 14, color: "#00D4AA", marginBottom: 32 },
  instructions: {
    fontSize: 14,
    color: "#666",
    textAlign: "center",
    lineHeight: 24,
  },
});