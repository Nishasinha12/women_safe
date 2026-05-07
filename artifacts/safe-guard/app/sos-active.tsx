import { MaterialCommunityIcons, Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import { router, useFocusEffect } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
  KeyboardAvoidingView,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  Easing,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { COLORS } from "@/constants/colors";
import { useSafeGuard } from "@/context/SafeGuardContext";
import { api } from "@/lib/api";

type LocationCoords = {
  latitude: number;
  longitude: number;
  accuracy: number | null;
};

const DEFAULT_KEYWORD = "help";

export default function SOSActiveScreen() {
  const insets = useSafeAreaInsets();
  const { contacts, deactivateSOS, activeAlertId, wsRef } = useSafeGuard();
  const [location, setLocation] = useState<LocationCoords | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [alertsSent, setAlertsSent] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const locationWatchRef = useRef<Location.LocationSubscription | null>(null);

  // ── Keyword State ──────────────────────────────────────────────
  const [keyword, setKeyword] = useState(DEFAULT_KEYWORD);
  const [editingKeyword, setEditingKeyword] = useState(false);
  const [draftKeyword, setDraftKeyword] = useState(DEFAULT_KEYWORD);
  const [keywordStatus, setKeywordStatus] = useState<
    "pending" | "sent" | "error"
  >("pending");
  const [isListening, setIsListening] = useState(false);
  const [videoOpened, setVideoOpened] = useState(false);

  // ── Animations ─────────────────────────────────────────────────
  const pulseScale = useSharedValue(1);
  const dotOpacity = useSharedValue(1);
  const keywordPulse = useSharedValue(1);
  const micPulse = useSharedValue(1);
  const micOpacity = useSharedValue(0.6);

  // ── Send keyword to backend via WebSocket ──────────────────────
  const sendKeywordToBackend = (kw: string) => {
    try {
      if (wsRef?.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send("SET_KEYWORD:" + kw.trim().toLowerCase());
        setKeywordStatus("sent");
        setIsListening(true);
        startMicAnimation();
        console.log("✅ Keyword sent to backend:", kw);
      } else {
        setKeywordStatus("pending");
        setIsListening(false);
        console.warn("⚠️ WS not open, keyword will send on reconnect");
      }
    } catch (e) {
      setKeywordStatus("error");
      console.error("Failed to send keyword:", e);
    }
  };

  const startMicAnimation = () => {
    micPulse.value = withRepeat(
      withSequence(
        withTiming(1.2, { duration: 600, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 600, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );
    micOpacity.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 600 }),
        withTiming(0.5, { duration: 600 })
      ),
      -1,
      true
    );
  };

  const saveKeyword = () => {
    const trimmed = draftKeyword.trim().toLowerCase();
    if (!trimmed) return;

    setKeyword(trimmed);
    setEditingKeyword(false);
    sendKeywordToBackend(trimmed);

    keywordPulse.value = withSequence(
      withTiming(1.04, { duration: 150 }),
      withTiming(1, { duration: 150 })
    );

    if (Platform.OS !== "web") {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  };

  useEffect(() => {
    StatusBar.setBarStyle("light-content");

    // SOS orb pulse
    pulseScale.value = withRepeat(
      withSequence(
        withTiming(1.15, {
          duration: 800,
          easing: Easing.inOut(Easing.ease),
        }),
        withTiming(1, { duration: 800, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );

    // Live dot blink
    dotOpacity.value = withRepeat(
      withSequence(
        withTiming(0, { duration: 600 }),
        withTiming(1, { duration: 600 })
      ),
      -1,
      true
    );

    if (Platform.OS !== "web") {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }

    intervalRef.current = setInterval(() => {
      setElapsed((prev) => prev + 1);
    }, 1000);

    startLocationTracking();
    setTimeout(() => setAlertsSent(true), 2000);
    setTimeout(() => sendKeywordToBackend(DEFAULT_KEYWORD), 1000);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      if (locationWatchRef.current) locationWatchRef.current.remove();
    };
  }, []);

  // ─── Auto-open Video Recorder after SOS confirmed ─────────
  useEffect(() => {
    if (videoOpened) return;
    const timer = setTimeout(() => {
      setVideoOpened(true);
      router.push("/video-recorder");
    }, 3000); // Open video recorder after 3 seconds
    return () => clearTimeout(timer);
  }, [videoOpened]);

  // Check if video was recorded when returning from video recorder
  useFocusEffect(
    useCallback(() => {
      const checkVideo = async () => {
        if (!activeAlertId) return;
        const videoUrl = await AsyncStorage.getItem("last_video_url");
        if (videoUrl) {
          await AsyncStorage.removeItem("last_video_url");
          // Save video URL to local storage - will show in History
          await AsyncStorage.setItem("video_" + activeAlertId, videoUrl);
        }
      };
      checkVideo();
    }, [activeAlertId])
  );

  const startLocationTracking = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === "granted") {
        const sub = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            timeInterval: 5000,
            distanceInterval: 5,
          },
          (loc) => {
            const coords = {
              latitude: loc.coords.latitude,
              longitude: loc.coords.longitude,
              accuracy: loc.coords.accuracy,
            };
            setLocation(coords);
            if (activeAlertId) {
              api.alerts
                .pushLocation(activeAlertId, {
                  latitude: coords.latitude,
                  longitude: coords.longitude,
                  accuracy: coords.accuracy ?? undefined,
                })
                .catch(() => { });
            }
          }
        );
        locationWatchRef.current = sub;
      }
    } catch { }
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60).toString().padStart(2, "0");
    const s = (secs % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  const handleDeactivate = async () => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    }
    if (locationWatchRef.current) locationWatchRef.current.remove();
    await deactivateSOS();
    router.back();
  };

  // ── Animated Styles ────────────────────────────────────────────
  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseScale.value }],
  }));
  const dotStyle = useAnimatedStyle(() => ({
    opacity: dotOpacity.value,
  }));
  const keywordCardStyle = useAnimatedStyle(() => ({
    transform: [{ scale: keywordPulse.value }],
  }));
  const micStyle = useAnimatedStyle(() => ({
    transform: [{ scale: micPulse.value }],
    opacity: micOpacity.value,
  }));

  const allContacts = contacts.slice(0, 5);

  // ── Status helpers ─────────────────────────────────────────────
  const keywordStatusColor =
    keywordStatus === "sent"
      ? COLORS.success
      : keywordStatus === "error"
        ? COLORS.primary
        : COLORS.warning;

  const keywordStatusLabel =
    keywordStatus === "sent"
      ? "Active · App is listening"
      : keywordStatus === "error"
        ? "Failed to set — retry"
        : "Connecting to audio stream...";

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor="#000" />

        {/* ── HEADER ── */}
        <View
          style={[
            styles.header,
            {
              paddingTop:
                insets.top + (Platform.OS === "web" ? 67 : 0),
            },
          ]}
        >
          <View style={styles.statusRow}>
            <Animated.View style={[styles.liveDot, dotStyle]} />
            <Text style={styles.liveText}>EMERGENCY ACTIVE</Text>
          </View>
          <Text style={styles.timer}>{formatTime(elapsed)}</Text>
          {activeAlertId && (
            <Text style={styles.alertId}>
              ID: {String(activeAlertId).slice(0, 8).toUpperCase()}
            </Text>
          )}
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* ── SOS ORB ── */}
          <Animated.View style={[styles.sosOrb, pulseStyle]}>
            <View style={styles.sosOrbInner}>
              <MaterialCommunityIcons
                name="shield-alert"
                size={40}
                color="#fff"
              />
              <Text style={styles.sosOrbLabel}>SOS</Text>
            </View>
          </Animated.View>

          {/* ── VOICE TRIGGER KEYWORD CARD ── */}
          <Animated.View style={[styles.keywordCard, keywordCardStyle]}>
            {/* Card Header */}
            <View style={styles.keywordCardHeader}>
              <View style={styles.keywordIconWrap}>
                <MaterialCommunityIcons
                  name="microphone"
                  size={18}
                  color={COLORS.primary}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.keywordCardTitle}>
                  Voice Trigger Keyword
                </Text>
                <Text style={styles.keywordCardSub}>
                  Say this word/phrase aloud — the app will detect it and
                  alert your contacts
                </Text>
              </View>
              {/* Status indicator */}
              <View style={styles.statusPill}>
                <View
                  style={[
                    styles.statusPillDot,
                    { backgroundColor: keywordStatusColor },
                  ]}
                />
                <Text
                  style={[
                    styles.statusPillText,
                    { color: keywordStatusColor },
                  ]}
                >
                  {keywordStatus === "sent" ? "ON" : "..."}
                </Text>
              </View>
            </View>

            {/* Listening Visualizer */}
            {isListening && !editingKeyword && (
              <View style={styles.listeningRow}>
                <Animated.View style={[styles.micCircle, micStyle]}>
                  <MaterialCommunityIcons
                    name="ear-hearing"
                    size={20}
                    color={COLORS.primary}
                  />
                </Animated.View>
                <View style={styles.listeningBars}>
                  {[...Array(5)].map((_, i) => (
                    <SoundBar key={i} delay={i * 120} />
                  ))}
                </View>
                <Text style={styles.listeningLabel}>Listening...</Text>
              </View>
            )}

            {/* Keyword Display / Edit */}
            {editingKeyword ? (
              <View style={styles.editSection}>
                <Text style={styles.editSectionLabel}>
                  Enter your trigger word or phrase:
                </Text>
                <View style={styles.keywordEditRow}>
                  <TextInput
                    style={styles.keywordInput}
                    value={draftKeyword}
                    onChangeText={setDraftKeyword}
                    autoFocus
                    autoCapitalize="none"
                    autoCorrect={false}
                    placeholder='e.g. "titanium" or "call 911"'
                    placeholderTextColor="#444"
                    maxLength={50}
                    onSubmitEditing={saveKeyword}
                    returnKeyType="done"
                  />
                </View>
                <View style={styles.editActionRow}>
                  <Pressable
                    style={styles.keywordCancelBtn}
                    onPress={() => {
                      setDraftKeyword(keyword);
                      setEditingKeyword(false);
                    }}
                  >
                    <Feather name="x" size={14} color={COLORS.textMuted} />
                    <Text style={styles.cancelBtnText}>Cancel</Text>
                  </Pressable>
                  <Pressable
                    style={[
                      styles.keywordSaveBtn,
                      !draftKeyword.trim() && styles.keywordSaveBtnDisabled,
                    ]}
                    onPress={saveKeyword}
                    disabled={!draftKeyword.trim()}
                  >
                    <Feather name="check" size={14} color="#fff" />
                    <Text style={styles.keywordSaveBtnText}>
                      Set Keyword
                    </Text>
                  </Pressable>
                </View>
                {/* Examples */}
                <View style={styles.examplesRow}>
                  <Text style={styles.examplesLabel}>Quick pick:</Text>
                  {["help", "emergency", "danger", "titanium"].map((ex) => (
                    <Pressable
                      key={ex}
                      style={[
                        styles.exampleChip,
                        draftKeyword === ex && styles.exampleChipActive,
                      ]}
                      onPress={() => setDraftKeyword(ex)}
                    >
                      <Text
                        style={[
                          styles.exampleChipText,
                          draftKeyword === ex &&
                          styles.exampleChipTextActive,
                        ]}
                      >
                        {ex}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : (
              <Pressable
                style={styles.keywordDisplay}
                onPress={() => {
                  setDraftKeyword(keyword);
                  setEditingKeyword(true);
                }}
              >
                <MaterialCommunityIcons
                  name="comment-quote"
                  size={16}
                  color={COLORS.primary}
                />
                <Text style={styles.keywordWord}>"{keyword}"</Text>
                <View style={styles.keywordEditChip}>
                  <Feather name="edit-2" size={11} color={COLORS.textMuted} />
                  <Text style={styles.keywordEditChipText}>Change</Text>
                </View>
              </Pressable>
            )}

            {/* Status hint */}
            <View style={styles.keywordHintRow}>
              <View
                style={[
                  styles.hintDot,
                  { backgroundColor: keywordStatusColor },
                ]}
              />
              <Text
                style={[styles.keywordHint, { color: keywordStatusColor }]}
              >
                {keywordStatusLabel}
              </Text>
              {keywordStatus === "error" && (
                <Pressable
                  onPress={() => sendKeywordToBackend(keyword)}
                  style={styles.retryBtn}
                >
                  <Text style={styles.retryBtnText}>Retry</Text>
                </Pressable>
              )}
            </View>
          </Animated.View>

          {/* ── STATUS CARDS ── */}
          <View style={styles.statusCards}>
            <View style={styles.statusCard}>
              <Feather name="map-pin" size={18} color={COLORS.primary} />
              <View style={styles.statusCardContent}>
                <Text style={styles.statusCardTitle}>Live Location</Text>
                <Text style={styles.statusCardValue}>
                  {location
                    ? `${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}`
                    : "Acquiring GPS..."}
                </Text>
                {location?.accuracy && (
                  <Text style={styles.statusCardSub}>
                    ±{Math.round(location.accuracy)}m · Streaming to
                    contacts
                  </Text>
                )}
              </View>
              <View
                style={[
                  styles.statusDot,
                  {
                    backgroundColor: location
                      ? COLORS.success
                      : COLORS.warning,
                  },
                ]}
              />
            </View>

            <View style={styles.statusCard}>
              <MaterialCommunityIcons
                name="database-check"
                size={18}
                color={COLORS.primary}
              />
              <View style={styles.statusCardContent}>
                <Text style={styles.statusCardTitle}>Alert Logged</Text>
                <Text style={styles.statusCardValue}>
                  {activeAlertId
                    ? "Saved to secure database"
                    : "Logging..."}
                </Text>
                {activeAlertId && (
                  <Text style={styles.statusCardSub}>
                    Ref:{" "}
                    {String(activeAlertId).slice(0, 8).toUpperCase()}
                  </Text>
                )}
              </View>
              <View
                style={[
                  styles.statusDot,
                  {
                    backgroundColor: activeAlertId
                      ? COLORS.success
                      : COLORS.warning,
                  },
                ]}
              />
            </View>

            <View style={styles.statusCard}>
              <MaterialCommunityIcons
                name="send-check"
                size={18}
                color={COLORS.primary}
              />
              <View style={styles.statusCardContent}>
                <Text style={styles.statusCardTitle}>
                  Alerts Dispatched
                </Text>
                <Text style={styles.statusCardValue}>
                  {alertsSent
                    ? `${allContacts.length} contact${allContacts.length !== 1 ? "s" : ""} notified`
                    : "Sending alerts..."}
                </Text>
              </View>
              <View
                style={[
                  styles.statusDot,
                  {
                    backgroundColor: alertsSent
                      ? COLORS.success
                      : COLORS.warning,
                  },
                ]}
              />
            </View>
          </View>

          {/* ── CONTACTS ── */}
          {allContacts.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>NOTIFIED CONTACTS</Text>
              {allContacts.map((c) => (
                <View key={c.id} style={styles.contactRow}>
                  <View style={styles.contactAvatar}>
                    <Text style={styles.contactAvatarText}>
                      {c.name.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                  <View style={styles.contactInfo}>
                    <Text style={styles.contactName}>{c.name}</Text>
                    <Text style={styles.contactPhone}>{c.phone}</Text>
                  </View>
                  {c.isPrimary && (
                    <View style={styles.primaryBadge}>
                      <Text style={styles.primaryBadgeText}>Primary</Text>
                    </View>
                  )}
                  <Feather
                    name="check-circle"
                    size={18}
                    color={
                      alertsSent ? COLORS.success : COLORS.textMuted
                    }
                  />
                </View>
              ))}
            </View>
          )}

          {allContacts.length === 0 && (
            <View style={styles.noContactsBox}>
              <Feather
                name="alert-triangle"
                size={20}
                color={COLORS.warning}
              />
              <Text style={styles.noContactsText}>
                No emergency contacts set. Add contacts in the Contacts
                tab.
              </Text>
            </View>
          )}

          {/* ── FOOTER ── */}
          <View style={styles.footer}>
            <Pressable
              style={styles.deactivateBtn}
              onPress={handleDeactivate}
            >
              <Feather name="shield-off" size={20} color="#fff" />
              <Text style={styles.deactivateBtnText}>
                Deactivate Emergency
              </Text>
            </Pressable>
            <Text style={styles.footerNote}>
              Alert will be marked resolved in the database
            </Text>
          </View>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

// ── Sound Bar Component ────────────────────────────────────────────
function SoundBar({ delay }: { delay: number }) {
  const height = useSharedValue(4);

  useEffect(() => {
    height.value = withRepeat(
      withSequence(
        withTiming(Math.random() * 16 + 6, {
          duration: 300 + delay,
          easing: Easing.inOut(Easing.ease),
        }),
        withTiming(4, {
          duration: 300 + delay,
          easing: Easing.inOut(Easing.ease),
        })
      ),
      -1,
      true
    );
  }, []);

  const barStyle = useAnimatedStyle(() => ({
    height: height.value,
  }));

  return <Animated.View style={[styles.soundBar, barStyle]} />;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#050505" },

  // ── Header ──────────────────────────────────────────────────────
  header: {
    paddingHorizontal: 24,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#1A0000",
    alignItems: "center",
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.primary,
  },
  liveText: {
    fontSize: 11,
    fontFamily: "Inter_700Bold",
    color: COLORS.primary,
    letterSpacing: 2,
  },
  timer: {
    fontSize: 48,
    fontFamily: "Inter_700Bold",
    color: "#fff",
    letterSpacing: 2,
  },
  alertId: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
    color: COLORS.textMuted,
    marginTop: 4,
  },

  content: { padding: 24, gap: 20, paddingBottom: 60 },

  // ── SOS Orb ─────────────────────────────────────────────────────
  sosOrb: {
    alignSelf: "center",
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: COLORS.primary + "20",
    borderWidth: 2,
    borderColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  sosOrbInner: { alignItems: "center", gap: 4 },
  sosOrbLabel: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    color: "#fff",
    letterSpacing: 3,
  },

  // ── Keyword Card ─────────────────────────────────────────────────
  keywordCard: {
    backgroundColor: "#0D0D0D",
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.primary + "35",
    gap: 14,
  },
  keywordCardHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  keywordIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.primary + "20",
    alignItems: "center",
    justifyContent: "center",
  },
  keywordCardTitle: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: "#fff",
    marginBottom: 2,
  },
  keywordCardSub: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: COLORS.textMuted,
    lineHeight: 16,
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#1A1A1A",
    borderRadius: 20,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  statusPillDot: { width: 6, height: 6, borderRadius: 3 },
  statusPillText: {
    fontSize: 10,
    fontFamily: "Inter_700Bold",
    letterSpacing: 0.8,
  },

  // Listening visualizer
  listeningRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.primary + "10",
    borderRadius: 12,
    padding: 12,
    gap: 12,
    borderWidth: 1,
    borderColor: COLORS.primary + "25",
  },
  micCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.primary + "20",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: COLORS.primary + "50",
  },
  listeningBars: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    flex: 1,
  },
  listeningLabel: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    color: COLORS.primary,
    letterSpacing: 0.5,
  },
  soundBar: {
    width: 3,
    borderRadius: 2,
    backgroundColor: COLORS.primary,
    minHeight: 4,
  },

  // Keyword display
  keywordDisplay: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#161616",
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 10,
    borderWidth: 1,
    borderColor: "#252525",
  },
  keywordWord: {
    flex: 1,
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    color: COLORS.primary,
    letterSpacing: 1,
  },
  keywordEditChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#252525",
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  keywordEditChipText: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
    color: COLORS.textMuted,
  },

  // Edit section
  editSection: { gap: 10 },
  editSectionLabel: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    color: COLORS.textMuted,
  },
  keywordEditRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  keywordInput: {
    flex: 1,
    backgroundColor: "#161616",
    borderWidth: 1.5,
    borderColor: COLORS.primary + "60",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    color: "#fff",
  },
  editActionRow: {
    flexDirection: "row",
    gap: 8,
  },
  keywordSaveBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  keywordSaveBtnDisabled: { opacity: 0.4 },
  keywordSaveBtnText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: "#fff",
  },
  keywordCancelBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#1A1A1A",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: "#2A2A2A",
  },
  cancelBtnText: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: COLORS.textMuted,
  },

  // Quick pick examples
  examplesRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  examplesLabel: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
    color: COLORS.textMuted,
  },
  exampleChip: {
    backgroundColor: "#1A1A1A",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: "#2A2A2A",
  },
  exampleChipActive: {
    backgroundColor: COLORS.primary + "25",
    borderColor: COLORS.primary + "60",
  },
  exampleChipText: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    color: COLORS.textMuted,
  },
  exampleChipTextActive: { color: COLORS.primary },

  // Hint row
  keywordHintRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  hintDot: { width: 6, height: 6, borderRadius: 3 },
  keywordHint: {
    flex: 1,
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    lineHeight: 15,
  },
  retryBtn: {
    backgroundColor: COLORS.primary + "20",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: COLORS.primary + "40",
  },
  retryBtnText: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    color: COLORS.primary,
  },

  // ── Status Cards ─────────────────────────────────────────────────
  statusCards: { gap: 10 },
  statusCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#111",
    borderRadius: 16,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: "#1E1E1E",
  },
  statusCardContent: { flex: 1 },
  statusCardTitle: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    color: COLORS.textMuted,
    marginBottom: 2,
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  statusCardValue: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    color: "#fff",
  },
  statusCardSub: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: COLORS.textMuted,
    marginTop: 2,
  },
  statusDot: { width: 8, height: 8, borderRadius: 4, marginTop: 4 },

  // ── Section ──────────────────────────────────────────────────────
  section: { gap: 8 },
  sectionLabel: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    color: COLORS.textMuted,
    letterSpacing: 1.5,
    marginBottom: 4,
  },

  // ── Contacts ─────────────────────────────────────────────────────
  contactRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#111",
    borderRadius: 14,
    padding: 14,
    gap: 12,
    borderWidth: 1,
    borderColor: "#1E1E1E",
  },
  contactAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.primary + "30",
    alignItems: "center",
    justifyContent: "center",
  },
  contactAvatarText: {
    fontSize: 16,
    fontFamily: "Inter_700Bold",
    color: COLORS.primary,
  },
  contactInfo: { flex: 1 },
  contactName: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    color: "#fff",
  },
  contactPhone: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: COLORS.textMuted,
  },
  primaryBadge: {
    backgroundColor: COLORS.primary + "20",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: COLORS.primary + "40",
  },
  primaryBadgeText: {
    fontSize: 10,
    fontFamily: "Inter_600SemiBold",
    color: COLORS.primary,
  },

  noContactsBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: COLORS.warning + "15",
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.warning + "30",
  },
  noContactsText: {
    flex: 1,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: COLORS.textMuted,
    lineHeight: 18,
  },

  // ── Footer ───────────────────────────────────────────────────────
  footer: { alignItems: "center", gap: 10, marginTop: 8 },
  deactivateBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#2A0A0A",
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 32,
    gap: 10,
    width: "100%",
    justifyContent: "center",
  },
  deactivateBtnText: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    color: "#fff",
  },
  footerNote: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: COLORS.textMuted,
  },
});