import AsyncStorage from "@react-native-async-storage/async-storage";
import { Accelerometer } from "expo-sensors";
import * as Location from "expo-location";
import * as SMS from "expo-sms";
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Alert, Platform, Vibration } from "react-native";

import { api, type ApiAlert } from "@/lib/api";
import { audioStreamService } from "@/lib/notification-service";

export type Contact = { id: string; name: string; phone: string; relationship: string; isPrimary: boolean; };
export type UserProfile = { name: string; phone: string; bloodGroup: string; medicalNotes: string; };

export type MonitoringSchedule = {
  enabled: boolean; alwaysOn: boolean; startHour: number; startMinute: number; endHour: number; endMinute: number;
  keywordSpotting: boolean; motionDetection: boolean; autoEscalate: boolean; sensitivity: "low" | "medium" | "high";
};

export type SOSState = "idle" | "detecting" | "verifying" | "active" | "cancelled";

type SafeGuardContextType = {
  contacts: Contact[]; userProfile: UserProfile; monitoring: MonitoringSchedule;
  sosState: SOSState; isMonitoringActive: boolean; alertCount: number; activeAlertId: string | null;
  motionAlert: boolean; isLoadingContacts: boolean; backendConnected: boolean; backendStatus: string;
  addContact: (contact: Omit<Contact, "id">) => Promise<void>; 
  updateContact: (id: string, contact: Partial<Contact>) => Promise<void>;
  removeContact: (id: string) => Promise<void>; 
  updateProfile: (profile: Partial<UserProfile>) => Promise<void>;
  updateMonitoring: (schedule: Partial<MonitoringSchedule>) => void;
  triggerSOS: (triggerType?: "manual" | "auto" | "keyword" | "motion") => void;
  confirmSOS: (triggerType?: "manual" | "auto" | "keyword" | "motion") => Promise<void>;
  deactivateSOS: () => Promise<void>;
  toggleMonitoring: () => void;
  dismissMotionAlert: () => void;
  cancelSOS: () => void;
  reloadContacts: () => Promise<void>;
  wsRef: React.RefObject<WebSocket | null>;
  customTriggerWords: string[];
  addTriggerWord: (word: string) => Promise<void>;
  removeTriggerWord: (word: string) => Promise<void>;
  getDefaultTriggerWords: () => string[];
};

const SafeGuardContext = createContext<SafeGuardContextType | null>(null);

export function SafeGuardProvider({ children }: { children: React.ReactNode }) {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [isLoadingContacts, setIsLoadingContacts] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile>({ name: "", phone: "", bloodGroup: "", medicalNotes: "" });
  const [monitoring, setMonitoring] = useState<MonitoringSchedule>({
    enabled: false, alwaysOn: false, startHour: 22, startMinute: 0, endHour: 6, endMinute: 0,
    keywordSpotting: true, motionDetection: true, autoEscalate: true, sensitivity: "medium",
  });
  const [sosState, setSosState] = useState<SOSState>("idle");
  const [isMonitoringActive, setIsMonitoringActive] = useState(false);
  const [alertCount, setAlertCount] = useState(0);
  const [activeAlertId, setActiveAlertId] = useState<string | null>(null);
  const [motionAlert, setMotionAlert] = useState(false);
  const [backendConnected, setBackendConnected] = useState(false);
  const [backendStatus, setBackendStatus] = useState("Not connected");
  const accelSubscriptionRef = useRef<{ remove: () => void } | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const [currentLocation, setCurrentLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [customTriggerWords, setCustomTriggerWords] = useState<string[]>([]);
  const hasTriggeredRef = useRef(false);

  useEffect(() => { loadLocalData(); loadRemoteData(); loadCustomTriggerWords(); }, []);

  // ─── Monitoring Effect ───────────────────────────────────────────
  useEffect(() => {
    if (isMonitoringActive && Platform.OS !== "web") {
      // AUTO TRIGGER SOS IMMEDIATELY when monitoring turns ON (only once)
      if (!hasTriggeredRef.current) {
        hasTriggeredRef.current = true;
        console.log("[SafeGuard] Auto-triggering SOS when monitoring ON");
        
        // Trigger SOS immediately
        getCurrentLocation();
        setSosState("verifying");
        
        // Show alert for user confirmation
        Alert.alert("🔴 SOS Activated!", "Emergency mode started.\n\nSOS activates in 8s. Cancel if safe.",
          [{ text: "I'm Safe", style: "cancel", onPress: () => { setSosState("idle"); hasTriggeredRef.current = false; } },
           { text: "Confirm", style: "destructive", onPress: () => { confirmSOS(); sendEmergencySMS(); } }], { cancelable: false });
        
        // Auto-confirm after 8 seconds if not cancelled
        setTimeout(() => {
          if (sosState === "verifying") {
            confirmSOS();
            sendEmergencySMS();
          }
        }, 8000);
      }
      
      // Find primary contact phone number, safely!
      const primaryContact = Array.isArray(contacts) ? contacts.find(c => c && c.isPrimary) : null;
      const guardianPhone = (primaryContact && primaryContact.phone) ? primaryContact.phone : null;

      audioStreamService.start(guardianPhone, {
        onEmergency: (threatLevel, reason) => {
          Vibration.vibrate([0, 500, 200, 500]);
          setSosState("verifying");
          // Get location when distress detected
          getCurrentLocation();
          Alert.alert("⚠️ Distress Detected!", `Threat: ${threatLevel}\nReason: ${reason}\n\nSOS activates in 8s. Cancel if safe.`,
            [{ text: "I'm Safe", style: "cancel", onPress: () => setSosState("idle") },
             { text: "Confirm", style: "destructive", onPress: () => { confirmSOS(); sendEmergencySMS(); } }], { cancelable: false });
          setTimeout(() => setSosState(curr => curr === "verifying" ? (confirmSOS(), sendEmergencySMS(), "active") : curr), 8000);
        },
        onStatus: setBackendStatus,
        onConnection: setBackendConnected,
      });
    } else {
      hasTriggeredRef.current = false; // Reset when monitoring turned off
      audioStreamService.stop();
    }
  }, [isMonitoringActive, contacts]); // Now reacts to contact changes too!

  const loadLocalData = async () => {
    const monitoringData = await AsyncStorage.getItem("safeguard_monitoring_v2");
    if (monitoringData) setMonitoring(JSON.parse(monitoringData));
  };

  const loadRemoteData = async () => {
    setIsLoadingContacts(true);
    try {
      // 1. Fetch Contacts
      const apiContacts = await api.contacts.list();
      if (Array.isArray(apiContacts)) {
        setContacts(apiContacts.map(c => ({ 
          id: String(c.id), name: c.name || "Unknown", phone: c.phone || "", 
          relationship: c.relationship || "Contact", isPrimary: !!c.isPrimary 
        })));
      }

      // 2. Fetch Profile
      const apiProfile = await api.profile.get();
      if (apiProfile) {
        setUserProfile({
          name: apiProfile.name || "", 
          phone: apiProfile.phone || "", 
          bloodGroup: apiProfile.bloodGroup || "", 
          medicalNotes: apiProfile.medicalNotes || ""
        });
      }
    } catch (e) {
      console.error("[SafeGuard] Error loading remote data:", e);
    } finally { setIsLoadingContacts(false); }
  };

  const addContact = async (contact: Omit<Contact, "id">) => {
    const created = await api.contacts.create(contact);
    setContacts(prev => [...prev, { id: created.id, name: created.name, phone: created.phone, relationship: created.relationship, isPrimary: created.isPrimary }]);
  };

  const updateContact = async (id: string, contact: Partial<Contact>) => {
    await api.contacts.update(id, contact as any);
    await loadRemoteData(); // Reload to ensure sync
  };

  const removeContact = async (id: string) => {
    await api.contacts.delete(id);
    setContacts(prev => prev.filter(c => c.id !== id));
  };

  // Load custom trigger words from storage
  const loadCustomTriggerWords = async () => {
    try {
      const savedWords = await AsyncStorage.getItem("safeguard_trigger_words");
      if (savedWords) {
        const words = JSON.parse(savedWords);
        if (Array.isArray(words) && words.length > 0) {
          setCustomTriggerWords(words.map(w => w.toLowerCase()));
          // Update the audio service
          audioStreamService.updateTriggerWords(words);
        }
      }
    } catch (e) {
      console.error("[SafeGuard] Failed to load trigger words:", e);
    }
  };

  // Add a custom trigger word
  const addTriggerWord = async (word: string) => {
    const trimmed = word.trim().toLowerCase();
    if (!trimmed || customTriggerWords.includes(trimmed)) return;
    
    const updated = [...customTriggerWords, trimmed];
    setCustomTriggerWords(updated);
    try {
      await AsyncStorage.setItem("safeguard_trigger_words", JSON.stringify(updated));
      audioStreamService.updateTriggerWords(updated);
    } catch (e) {
      console.error("[SafeGuard] Failed to save trigger word:", e);
    }
  };

  // Remove a custom trigger word
  const removeTriggerWord = async (word: string) => {
    const updated = customTriggerWords.filter(w => w !== word.toLowerCase());
    setCustomTriggerWords(updated);
    try {
      await AsyncStorage.setItem("safeguard_trigger_words", JSON.stringify(updated));
      audioStreamService.updateTriggerWords(updated);
    } catch (e) {
      console.error("[SafeGuard] Failed to save trigger words:", e);
    }
  };

  const confirmSOS = async () => {
    setSosState("active");
    const primaryContact = Array.isArray(contacts) ? contacts.find(c => c && c.isPrimary) : null;
    const guardianPhone = (primaryContact && primaryContact.phone) ? primaryContact.phone : null;

    if (!guardianPhone) {
      Alert.alert("No Primary Contact", "You haven't set a Primary Contact. Please go to the Contacts tab and mark one person as your Primary contact first.");
      setSosState("idle");
      return;
    }

    // Get current location before sending alert
    await getCurrentLocation();

    try {
      const alert = await api.alerts.create({ 
        triggerType: "manual", 
        contactsNotified: contacts.length, 
        audioRecorded: true,
        guardianPhone: guardianPhone,
        threatLevel: "SOS_MANUAL",
        notes: "Manual SOS triggered from app"
      });
      setActiveAlertId(String(alert.id));
      // Send emergency SMS
      await sendEmergencySMS();
    } catch (e) {
      console.error("[SafeGuard] SOS Trigger Failed:", e);
      Alert.alert("Error", "Could not send the SOS alert. Is the backend running?");
      setSosState("idle");
    }
  };

  const deactivateSOS = async () => {
    if (activeAlertId) { await api.alerts.update(activeAlertId, { status: "resolved" }); setActiveAlertId(null); }
    setSosState("idle");
  };

  const cancelSOS = () => setSosState("idle");

  const toggleMonitoring = () => setIsMonitoringActive(p => !p);
  const dismissMotionAlert = () => setMotionAlert(false);

  const getCurrentLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") return null;
      const location = await Location.getCurrentPositionAsync({});
      const coords = { latitude: location.coords.latitude, longitude: location.coords.longitude };
      setCurrentLocation(coords);
      return coords;
    } catch (e) {
      console.error("[SafeGuard] Location error:", e);
      return null;
    }
  };

  const sendEmergencySMS = async () => {
    const isAvailable = await SMS.isAvailableAsync();
    if (!isAvailable) {
      Alert.alert("SMS Not Available", "Your device does not support SMS or no SIM card is detected.");
      return;
    }

    const phoneNumbers = contacts.map(c => c.phone).filter(Boolean);
    if (phoneNumbers.length === 0) {
      Alert.alert("No Contacts", "No emergency contacts found. Please add contacts first.");
      return;
    }

    // Get fresh location before sending SMS
    let locationStr = "Location unavailable";
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === "granted") {
        const location = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        const lat = location.coords.latitude;
        const lng = location.coords.longitude;
        setCurrentLocation({ latitude: lat, longitude: lng });
        locationStr = `Lat: ${lat.toFixed(6)}, Lng: ${lng.toFixed(6)} - https://maps.google.com/?q=${lat},${lng}`;
      }
    } catch (e) {
      console.error("[SafeGuard] Location error:", e);
      if (currentLocation?.latitude && currentLocation?.longitude) {
        const lat = currentLocation.latitude;
        const lng = currentLocation.longitude;
        locationStr = `Lat: ${lat.toFixed(6)}, Lng: ${lng.toFixed(6)} - https://maps.google.com/?q=${lat},${lng}`;
      }
    }

    const userName = userProfile?.name || 'Someone';
    const message = `EMERGENCY: ${userName} needs help! Location: ${locationStr} - Sent via SafeGuard`;

    try {
      await SMS.sendSMSAsync(phoneNumbers, message);
      Alert.alert("SMS Opened", "Tap Send to alert your guardian!");
    } catch (e) {
      console.error("[SafeGuard] SMS failed:", e);
    }
  };

  return (
    <SafeGuardContext.Provider value={{
        contacts, userProfile, monitoring, sosState, isMonitoringActive, alertCount, activeAlertId, motionAlert, isLoadingContacts,
        backendConnected, backendStatus, 
        addContact, updateContact, removeContact, 
        updateProfile: async (p) => {
          try {
            const updated = await api.profile.upsert(p as any);
            setUserProfile({
              name: updated.name || "", phone: updated.phone || "", 
              bloodGroup: updated.bloodGroup || "", medicalNotes: updated.medicalNotes || ""
            });
          } catch (e) {}
        }, 
        updateMonitoring: (s) => setMonitoring(p => ({...p, ...s})),
        triggerSOS: () => setSosState("verifying"), confirmSOS, deactivateSOS, cancelSOS, toggleMonitoring, dismissMotionAlert, reloadContacts: loadRemoteData,
        wsRef,
        customTriggerWords,
        addTriggerWord,
        removeTriggerWord,
        getDefaultTriggerWords: () => audioStreamService.getDefaultTriggerWords(),
      }}>
      {children}
    </SafeGuardContext.Provider>
  );
}

export function useSafeGuard() {
  const ctx = useContext(SafeGuardContext);
  if (!ctx) throw new Error("useSafeGuard must be used within SafeGuardProvider");
  return ctx;
}
