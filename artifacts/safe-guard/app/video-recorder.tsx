import { CameraView, useCameraPermissions, useMicrophonePermissions } from "expo-camera";
import { router } from "expo-router";
import React, { useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { uploadVideo } from "@/lib/cloudinary";

export default function VideoRecorderScreen() {
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [micPermission, requestMicPermission] = useMicrophonePermissions();
  const [isRecording, setIsRecording] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cameraRef = useRef<CameraView>(null);

  if (!cameraPermission || !micPermission) {
    return <View style={styles.center}><ActivityIndicator color="#fff" /></View>;
  }

  if (!cameraPermission.granted || !micPermission.granted) {
    return (
      <View style={styles.center}>
        <Text style={styles.text}>Camera & microphone access needed</Text>
        <Pressable style={styles.btn} onPress={async () => {
          await requestCameraPermission();
          await requestMicPermission();
        }}>
          <Text style={styles.btnText}>Grant Permission</Text>
        </Pressable>
      </View>
    );
  }

  const startRecording = async () => {
    if (!cameraRef.current) return;
    setError(null);
    setIsRecording(true);
    try {
      console.log("[Video] Starting recording...");
      const video = await cameraRef.current.recordAsync({ maxDuration: 60 });
      console.log("[Video] Recording returned:", video);
      
      if (!video || !video.uri) {
        setError("No video recorded");
        setIsRecording(false);
        return;
      }
      
      setIsUploading(true);
      console.log("[Video] Uploading:", video.uri);
      const url = await uploadVideo(video.uri);
      console.log("[Video] Uploaded URL:", url);
      setUploadedUrl(url);
      
      // Save video URL to storage (sos-active will pick it up)
      await AsyncStorage.setItem("last_video_url", url);
    } catch (e: any) {
      console.error("[Video] Error:", e);
      setError(e.message || "Recording failed");
      Alert.alert("Error", e.message || "Failed to record/upload video");
    } finally {
      setIsRecording(false);
      setIsUploading(false);
    }
  };

  const stopRecording = () => {
    cameraRef.current?.stopRecording();
  };

  return (
    <View style={styles.container}>
      <CameraView ref={cameraRef} style={styles.camera} mode="video" facing="back">
        <View style={styles.controls}>
          {isUploading ? (
            <View style={styles.center}>
              <ActivityIndicator color="#fff" size="large" />
              <Text style={styles.text}>Uploading to cloud...</Text>
            </View>
          ) : uploadedUrl ? (
            <View style={styles.center}>
              <Text style={styles.text}>✅ Video uploaded!</Text>
              <Text style={styles.urlText} numberOfLines={2}>{uploadedUrl}</Text>
              <Pressable style={styles.btn} onPress={() => setUploadedUrl(null)}>
                <Text style={styles.btnText}>Record Another</Text>
              </Pressable>
              <Pressable style={[styles.btn, { marginTop: 8 }]} onPress={() => router.back()}>
                <Text style={styles.btnText}>Go Back</Text>
              </Pressable>
            </View>
          ) : (
            <>
              {error && (
                <View style={styles.center}>
                  <Text style={[styles.text, { color: "#ff3b30" }]}>{error}</Text>
                </View>
              )}
              <Pressable
                style={[styles.recordBtn, isRecording && styles.recordBtnActive]}
                onPress={isRecording ? stopRecording : startRecording}
              >
                <View style={isRecording ? styles.stopIcon : styles.recordIcon} />
              </Pressable>
              <Text style={styles.hint}>
                {isRecording ? "Tap to stop" : "Tap to record (max 60s)"}
              </Text>
            </>
          )}
        </View>
      </CameraView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000" },
  camera: { flex: 1 },
  controls: { flex: 1, justifyContent: "flex-end", alignItems: "center", paddingBottom: 60 },
  center: { alignItems: "center", gap: 12 },
  recordBtn: {
    width: 80, height: 80, borderRadius: 40,
    borderWidth: 4, borderColor: "#fff",
    alignItems: "center", justifyContent: "center",
  },
  recordBtnActive: { borderColor: "#ff3b30" },
  recordIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: "#ff3b30" },
  stopIcon: { width: 28, height: 28, borderRadius: 4, backgroundColor: "#ff3b30" },
  text: { color: "#fff", fontSize: 16, textAlign: "center", paddingHorizontal: 20 },
  urlText: { color: "#aaa", fontSize: 11, paddingHorizontal: 20, textAlign: "center" },
  btn: { backgroundColor: "#ff3b30", paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12 },
  btnText: { color: "#fff", fontWeight: "600" },
  hint: { color: "#aaa", fontSize: 12, marginTop: 12 },
});