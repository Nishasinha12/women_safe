import { Audio } from "expo-av";
import * as Location from "expo-location";
import { Platform } from "react-native";

import { BACKEND_HTTP_URL, BACKEND_WS_URL } from "@/constants/config";

export type EmergencyCallback = (threatLevel: string, reason: string) => void;
export type StatusCallback = (status: string) => void;
export type ConnectionCallback = (connected: boolean) => void;

export class AudioStreamService {
  private ws: WebSocket | null = null;
  private recording: Audio.Recording | null = null;
  private isRunning = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private recordingInterval: ReturnType<typeof setInterval> | null = null;
  
  // The phone number we want the backend to notify during emergencies
  private guardianPhone: string | null = null;

  private onEmergency: EmergencyCallback | null = null;
  private onStatus: StatusCallback | null = null;
  private onConnection: ConnectionCallback | null = null;

  async start(
    guardianPhone: string | null,
    callbacks: {
      onEmergency: EmergencyCallback;
      onStatus?: StatusCallback;
      onConnection?: ConnectionCallback;
    }
  ): Promise<boolean> {
    if (this.isRunning) return true;

    this.guardianPhone = guardianPhone;
    this.onEmergency = callbacks.onEmergency;
    this.onStatus = callbacks.onStatus ?? null;
    this.onConnection = callbacks.onConnection ?? null;

    const micPermission = await Audio.requestPermissionsAsync();
    if (!micPermission.granted) {
      this.onStatus?.("Microphone permission denied");
      return false;
    }

    await Audio.setAudioModeAsync({
      allowsRecordingIOS: true,
      playsInSilentModeIOS: true,
    });

    this.isRunning = true;
    this.connectWebSocket();
    this.sendGPSLocation();

    return true;
  }

  async stop(): Promise<void> {
    this.isRunning = false;
    if (this.recordingInterval) clearInterval(this.recordingInterval);
    await this.stopCurrentRecording();
    if (this.ws) {
      this.ws.close(1000, "User stopped monitoring");
      this.ws = null;
    }
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.onConnection?.(false);
  }

  private connectWebSocket(): void {
    if (!this.isRunning) return;

    try {
      this.ws = new WebSocket(BACKEND_WS_URL);
      this.ws.binaryType = "arraybuffer";

      this.ws.onopen = () => {
        this.onConnection?.(true);
        this.onStatus?.("Connected to backend");

        // Send the guardian contact number to the backend immediately!
        if (this.guardianPhone) {
          this.ws?.send(`SET_CONTACT:${this.guardianPhone}`);
          console.log("[AudioStream] Sent guardian contact: " + this.guardianPhone);
        }

        this.startRecordingLoop();
      };

      this.ws.onmessage = (event: MessageEvent) => {
        const data = String(event.data);
        if (data.startsWith("EMERGENCY:")) {
          const parts = data.split(":");
          this.onEmergency?.(parts[1] || "high", parts.slice(2).join(":") || "Distress detected");
        } else if (data.startsWith("STATUS:")) {
          this.onStatus?.(data.substring(7));
        }
      };

      this.ws.onclose = () => {
        this.onConnection?.(false);
        if (this.isRunning) {
          this.reconnectTimer = setTimeout(() => this.connectWebSocket(), 3000);
        }
      };
    } catch (error) {
      if (this.isRunning) setTimeout(() => this.connectWebSocket(), 3000);
    }
  }

  private startRecordingLoop(): void {
    if (!this.isRunning) return;
    this.recordChunk();
    this.recordingInterval = setInterval(() => {
      if (this.isRunning) this.recordChunk();
    }, 5000);
  }

  private async recordChunk(): Promise<void> {
    try {
      await this.stopCurrentRecording();
      if (!this.isRunning) return;

      const { recording } = await Audio.Recording.createAsync({
        isMeteringEnabled: false,
        android: {
          extension: ".wav",
          outputFormat: Audio.AndroidOutputFormat.DEFAULT,
          audioEncoder: Audio.AndroidAudioEncoder.DEFAULT,
          sampleRate: 16000,
          numberOfChannels: 1,
          bitRate: 256000,
        },
        ios: {
          extension: ".wav",
          outputFormat: Audio.IOSOutputFormat.LINEARPCM,
          audioQuality: Audio.IOSAudioQuality.LOW,
          sampleRate: 16000,
          numberOfChannels: 1,
          bitRate: 256000,
          linearPCMBitDepth: 16,
          linearPCMIsBigEndian: false,
          linearPCMIsFloat: false,
        },
        web: {},
      });

      this.recording = recording;
      setTimeout(async () => {
        if (this.recording === recording && this.isRunning) {
          await this.stopAndSendRecording(recording);
        }
      }, 4500);
    } catch (error) {
      this.onStatus?.("Recording error");
    }
  }

  private async stopAndSendRecording(recording: Audio.Recording): Promise<void> {
    try {
      await recording.stopAndUnloadAsync();
      const uri = recording.getURI();
      if (uri && this.ws && this.ws.readyState === WebSocket.OPEN) {
        const response = await fetch(uri);
        const blob = await response.blob();
        const arrayBuffer = await blob.arrayBuffer();
        this.ws.send(arrayBuffer);
      }
    } catch (error) {}
  }

  private async stopCurrentRecording(): Promise<void> {
    if (this.recording) {
      try { await this.recording.stopAndUnloadAsync(); } catch {}
      this.recording = null;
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
    } catch (error) {}
    if (this.isRunning) setTimeout(() => this.sendGPSLocation(), 30000);
  }
}

export const audioStreamService = new AudioStreamService();
