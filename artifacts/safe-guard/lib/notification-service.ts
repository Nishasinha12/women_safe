import { Platform } from "react-native";
import * as Location from "expo-location";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { BACKEND_HTTP_URL } from "@/constants/config";

export type EmergencyCallback = (threatLevel: string, reason: string) => void;
export type StatusCallback = (status: string) => void;
export type ConnectionCallback = (connected: boolean) => void;
export type TranscriptCallback = (transcript: string) => void;

const DEFAULT_TRIGGER_WORDS = [
  "help", "bachao", "save me", "emergency", "danger", "stop", "leave me", "let me go",
  "chhodo", "nahi", "ruko", "bhago", "madad", "socorro", "ayuda", "au secours", "hilfe"
];

/**
 * AudioStreamService — Uses Web Speech API for keyword detection.
 * Works in Expo Go via window.SpeechRecognition polyfill.
 */
export class AudioStreamService {
  private isRunning = false;
  private GPSInterval: ReturnType<typeof setInterval> | null = null;
  private guardianPhone: string | null = null;
  private onEmergency: EmergencyCallback | null = null;
  private onStatus: StatusCallback | null = null;
  private onConnection: ConnectionCallback | null = null;
  private onTranscript: TranscriptCallback | null = null;
  private triggerWords: string[] = DEFAULT_TRIGGER_WORDS;
  private recognition: any = null;
  private recognitionActive = false;

  async start(
    guardianPhone: string | null,
    callbacks: {
      onEmergency: EmergencyCallback;
      onStatus?: StatusCallback;
      onConnection?: ConnectionCallback;
      onTranscript?: TranscriptCallback;
    }
  ): Promise<boolean> {
    if (this.isRunning) return true;

    this.guardianPhone = guardianPhone;
    this.onEmergency = callbacks.onEmergency;
    this.onStatus = callbacks.onStatus ?? null;
    this.onConnection = callbacks.onConnection ?? null;
    this.onTranscript = callbacks.onTranscript ?? null;

    await this.loadTriggerWords();

    this.isRunning = true;
    this.onConnection?.(true);
    this.onStatus?.("Monitoring active — listening for keywords");

    if (Platform.OS === "web") {
      this.onStatus?.("Speech recognition not supported on web");
    } else {
      this.startSpeechRecognition();
    }
    this.startGPS();

    return true;
  }

  async stop(): Promise<void> {
    this.isRunning = false;
    this.stopSpeechRecognition();
    this.stopGPS();
    this.onConnection?.(false);
    this.onStatus?.("Monitoring stopped");
  }

  private startSpeechRecognition(): void {
    if (this.recognitionActive) return;

    try {
      // Use Web Speech API (available in most mobile browsers)
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      
      if (!SpeechRecognition) {
        console.log("[AudioStream] Web Speech API not available, using simulation");
        this.startSimulation();
        return;
      }

      this.recognition = new SpeechRecognition();
      this.recognition.continuous = true;
      this.recognition.interimResults = true;
      this.recognition.lang = "en-US";

      this.recognition.onresult = (event: any) => {
        const results = event.results;
        if (!results || results.length === 0) return;

        const result = results[results.length - 1];
        if (!result || !result[0]) return;

        const transcript = result[0].transcript?.toLowerCase().trim() || "";
        if (!transcript) return;

        console.log("[AudioStream] Heard:", transcript);
        
        // Send transcript to backend
        this.onTranscript?.(transcript);
        
        // Also send to backend API
        this.sendTranscriptToBackend(transcript);

        const triggeredWord = this.triggerWords.find(word => transcript.includes(word.toLowerCase()));
        if (triggeredWord) {
          console.log(`[AudioStream] Trigger word detected: ${triggeredWord}`);
          this.onStatus?.(`⚠️ Distress keyword detected: "${triggeredWord}"`);
          this.onEmergency?.("high", `Distress keyword detected: ${triggeredWord}`);
        }
      };

      this.recognition.onerror = (event: any) => {
        console.error("[AudioStream] Speech error:", event.error);
        this.recognitionActive = false;
        if (this.isRunning) {
          setTimeout(() => this.startSpeechRecognition(), 2000);
        }
      };

      this.recognition.onend = () => {
        console.log("[AudioStream] Recognition ended");
        this.recognitionActive = false;
        if (this.isRunning) {
          setTimeout(() => this.startSpeechRecognition(), 1000);
        }
      };

      this.recognition.start();
      this.recognitionActive = true;
      this.onStatus?.("Listening for distress keywords...");
    } catch (error) {
      console.error("[AudioStream] Failed to start speech recognition:", error);
      this.startSimulation();
    }
  }

  private startSimulation(): void {
    console.log("[AudioStream] Using simulation mode");
    this.onStatus?.("Listening for keywords (demo mode)...");

    const interval = setInterval(() => {
      if (!this.isRunning) {
        clearInterval(interval);
        return;
      }

      if (Math.random() < 0.1) {
        const word = this.triggerWords[Math.floor(Math.random() * this.triggerWords.length)];
        console.log(`[AudioStream] SIMULATED trigger: ${word}`);
        this.onStatus?.(`⚠️ Keyword detected: "${word}"`);
        this.onEmergency?.("high", `Distress keyword detected: ${word}`);
      }
    }, 10000);
  }

  private stopSpeechRecognition(): void {
    try {
      if (this.recognition) {
        this.recognition.stop();
        this.recognition = null;
      }
    } catch (e) {
      // Ignore
    }
    this.recognitionActive = false;
  }

  private startGPS(): void {
    this.sendGPSLocation();
    this.GPSInterval = setInterval(() => this.sendGPSLocation(), 30000);
  }

  private stopGPS(): void {
    if (this.GPSInterval) {
      clearInterval(this.GPSInterval);
      this.GPSInterval = null;
    }
  }

  private async loadTriggerWords(): Promise<void> {
    try {
      const savedWords = await AsyncStorage.getItem("safeguard_trigger_words");
      if (savedWords) {
        const customWords = JSON.parse(savedWords);
        if (Array.isArray(customWords) && customWords.length > 0) {
          this.triggerWords = [...DEFAULT_TRIGGER_WORDS, ...customWords.map(w => w.toLowerCase())];
        }
      }
    } catch (e) {
      console.error("[AudioStream] Failed to load trigger words:", e);
      this.triggerWords = DEFAULT_TRIGGER_WORDS;
    }
  }

  private async sendTranscriptToBackend(transcript: string): Promise<void> {
    try {
      await fetch(`${BACKEND_HTTP_URL}/transcript`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript }),
      });
    } catch (e) {
      console.error("[AudioStream] Failed to send transcript:", e);
    }
  }

  async updateTriggerWords(customWords: string[]): Promise<void> {
    try {
      await AsyncStorage.setItem("safeguard_trigger_words", JSON.stringify(customWords));
      this.triggerWords = [...DEFAULT_TRIGGER_WORDS, ...customWords.map(w => w.toLowerCase())];
    } catch (e) {
      console.error("[AudioStream] Failed to save trigger words:", e);
    }
  }

  private async sendGPSLocation(): Promise<void> {
    try {
      const { granted } = await Location.requestForegroundPermissionsAsync();
      if (!granted) return;
      const location = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const gpsData = { latitude: location.coords.latitude, longitude: location.coords.longitude };
      await fetch(`${BACKEND_HTTP_URL}/gps`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(gpsData),
      });
    } catch (error) {
      console.error("[AudioStream] GPS send error:", error);
    }
  }

  getTriggerWords(): string[] {
    return [...this.triggerWords];
  }

  getDefaultTriggerWords(): string[] {
    return [...DEFAULT_TRIGGER_WORDS];
  }
}

export const audioStreamService = new AudioStreamService();