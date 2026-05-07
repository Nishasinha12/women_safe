import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
  ActivityIndicator,
} from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { MaterialCommunityIcons } from "@expo/vector-icons";

import { api, setUserId } from "@/lib/api";
import { COLORS } from "@/constants/colors";

export default function LoginScreen() {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    async function checkExistingAuth() {
      try {
        const userId = await AsyncStorage.getItem("user_id");
        const guestMode = await AsyncStorage.getItem("guest_mode");
        if (userId) {
          setUserId(userId);
          router.replace("/(tabs)");
        } else if (guestMode === "true") {
          router.replace("/(tabs)");
        }
      } catch (e) {
        console.log("[Login] Auth check error:", e);
      }
    }
    checkExistingAuth();
  }, []);

  const handleSubmit = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert("Error", "Please enter email and password");
      return;
    }

    if (!isLogin && !name.trim()) {
      Alert.alert("Error", "Please enter your name");
      return;
    }

    setLoading(true);
    try {
      if (isLogin) {
        const user = await api.auth.login({ email: email.trim(), password });
        await AsyncStorage.setItem("user_id", user.id);
        await AsyncStorage.setItem("user_name", user.name);
        await AsyncStorage.removeItem("guest_mode"); // Remove guest mode on login
        setUserId(user.id);
        router.replace("/(tabs)");
      } else {
        const user = await api.auth.register({ email: email.trim(), password, name: name.trim() });
        await AsyncStorage.setItem("user_id", user.id);
        await AsyncStorage.setItem("user_name", user.name);
        await AsyncStorage.removeItem("guest_mode"); // Remove guest mode on register
        setUserId(user.id);
        router.replace("/(tabs)");
      }
    } catch (e: any) {
      console.error("[Login] Error:", e);
      Alert.alert("Error", e.message || "Something went wrong. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.keyboardView}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.header}>
            <MaterialCommunityIcons name="shield-check" size={64} color={COLORS.primary} />
            <Text style={styles.title}>SafeGuard</Text>
            <Text style={styles.subtitle}>
              {isLogin ? "Welcome back!" : "Create your account"}
            </Text>
          </View>

          <View style={styles.form}>
            {!isLogin && (
              <View style={styles.inputGroup}>
                <Text style={styles.label}>Name</Text>
                <TextInput
                  style={styles.input}
                  value={name}
                  onChangeText={setName}
                  placeholder="Your name"
                  placeholderTextColor={COLORS.textMuted}
                  autoCapitalize="words"
                />
              </View>
            )}

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Email</Text>
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                placeholder="your@email.com"
                placeholderTextColor={COLORS.textMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Password</Text>
              <View style={styles.passwordContainer}>
                <TextInput
                  style={[styles.input, styles.passwordInput]}
                  value={password}
                  onChangeText={setPassword}
                  placeholder="••••••••"
                  placeholderTextColor={COLORS.textMuted}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                />
                <Pressable
                  style={styles.eyeBtn}
                  onPress={() => setShowPassword(!showPassword)}
                >
                  <MaterialCommunityIcons
                    name={showPassword ? "eye-off" : "eye"}
                    size={20}
                    color={COLORS.textMuted}
                  />
                </Pressable>
              </View>
            </View>

            <Pressable
              style={[styles.submitBtn, loading && styles.submitBtnDisabled]}
              onPress={handleSubmit}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.submitBtnText}>
                  {isLogin ? "Sign In" : "Create Account"}
                </Text>
              )}
            </Pressable>

            <Pressable
              style={styles.switchBtn}
              onPress={() => {
                setIsLogin(!isLogin);
                setPassword("");
              }}
            >
              <Text style={styles.switchText}>
                {isLogin
                  ? "Don't have an account? "
                  : "Already have an account? "}
                <Text style={styles.switchLink}>
                  {isLogin ? "Sign Up" : "Sign In"}
                </Text>
              </Text>
            </Pressable>
          </View>

          <Pressable
            style={styles.skipBtn}
            onPress={async () => {
              await AsyncStorage.setItem("guest_mode", "true");
              router.replace("/(tabs)");
            }}
          >
            <Text style={styles.skipText}>Continue as Guest</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  keyboardView: { flex: 1 },
  scrollContent: { flexGrow: 1, justifyContent: "center", padding: 24 },
  header: { alignItems: "center", marginBottom: 40 },
  title: {
    fontSize: 32,
    fontFamily: "Inter_700Bold",
    color: COLORS.text,
    marginTop: 16,
  },
  subtitle: {
    fontSize: 16,
    fontFamily: "Inter_400Regular",
    color: COLORS.textMuted,
    marginTop: 8,
  },
  form: { gap: 20 },
  inputGroup: { gap: 8 },
  label: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    color: COLORS.textSub,
  },
  input: {
    backgroundColor: COLORS.cardBg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: COLORS.text,
  },
  passwordContainer: { position: "relative" },
  passwordInput: { paddingRight: 48 },
  eyeBtn: {
    position: "absolute",
    right: 16,
    top: 0,
    bottom: 0,
    justifyContent: "center",
  },
  submitBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    padding: 16,
    alignItems: "center",
    marginTop: 8,
  },
  submitBtnDisabled: { opacity: 0.7 },
  submitBtnText: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    color: "#fff",
  },
  switchBtn: { alignItems: "center", marginTop: 8 },
  switchText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: COLORS.textMuted,
  },
  switchLink: {
    fontFamily: "Inter_600SemiBold",
    color: COLORS.primary,
  },
  skipBtn: { alignItems: "center", marginTop: 32 },
  skipText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: COLORS.textMuted,
    textDecorationLine: "underline",
  },
});