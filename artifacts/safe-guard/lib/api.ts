// Your PC's local IP address for the phone app to connect to
// Change to "localhost" for emulator, or your WiFi IP for device testing
const BACKEND_IP = "192.168.43.63";
const BACKEND_PORT = "9090";

const BASE_URL = `http://${BACKEND_IP}:${BACKEND_PORT}/api`;

let userId: string | null = null;

export function setUserId(id: string | null) {
  userId = id;
}

export function getUserId(): string | null {
  return userId;
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const url = `${BASE_URL}${path}`;
  console.log(`[API] Fetching: ${url}`);

  const res = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(userId ? { "x-user-id": userId } : {}),
      ...options.headers,
    },
  });

  if (!res.ok) {
    const errorText = await res.text().catch(() => "Unknown error");
    let errorMessage = `Request failed: ${res.status}`;
    try {
      const errJson = JSON.parse(errorText);
      errorMessage = errJson.error || errJson.message || errorMessage;
    } catch {
      errorMessage = errorText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  const contentType = res.headers.get("content-type");
  if (contentType && contentType.includes("application/json")) {
    return res.json();
  }
  return {} as T;
}

export type ApiContact = {
  id: string;
  name: string;
  phone: string;
  relationship: string;
  isPrimary: boolean;
  createdAt: string;
};

export type ApiProfile = {
  id: string;
  name: string;
  phone: string;
  bloodGroup: string;
  medicalNotes: string;
  createdAt: string;
  updatedAt: string;
};

export type ApiAlert = {
  id: string;
  status: "active" | "resolved" | "cancelled";
  triggerType: "manual" | "auto" | "keyword" | "motion";
  latitude?: number;
  longitude?: number;
  accuracy?: number;
  contactsNotified: number;
  audioRecorded: boolean;
  videoUrl?: string;
  notes?: string;
  createdAt: string;
  resolvedAt?: string;
};

export const api = {
  auth: {
    register: (data: { email: string; password: string; name?: string }) =>
      request<{ id: string; email: string; name: string }>("/auth/register", { method: "POST", body: JSON.stringify(data) }),
    login: (data: { email: string; password: string }) =>
      request<{ id: string; email: string; name: string; phone: string; bloodGroup: string; medicalNotes: string }>("/auth/login", { method: "POST", body: JSON.stringify(data) }),
    me: () =>
      request<{ id: string; email: string; name: string; phone: string; bloodGroup: string; medicalNotes: string }>("/auth/me"),
  },

  profile: {
    get: () => request<ApiProfile>("/profile"),
    upsert: (data: { name: string; phone: string; bloodGroup?: string; medicalNotes?: string }) =>
      request<ApiProfile>("/profile", { method: "POST", body: JSON.stringify(data) }),
  },

  contacts: {
    list: () => request<ApiContact[]>("/contacts"),
    create: (data: { name: string; phone: string; relationship: string; isPrimary: boolean }) =>
      request<ApiContact>("/contacts", { method: "POST", body: JSON.stringify(data) }),
    update: (id: string, data: { name: string; phone: string; relationship: string; isPrimary: boolean }) =>
      request<ApiContact>(`/contacts/${id}`, { method: "PUT", body: JSON.stringify(data) }),
    delete: (id: string) =>
      request<{ success: boolean }>(`/contacts/${id}`, { method: "DELETE" }),
  },

  alerts: {
    list: () => request<ApiAlert[]>("/alerts"),
    create: (data: {
      triggerType: "manual" | "auto" | "keyword" | "motion";
      latitude?: number;
      longitude?: number;
      accuracy?: number;
      contactsNotified: number;
      audioRecorded: boolean;
      guardianPhone?: string;
      threatLevel?: string;
      notes?: string;
    }) => request<ApiAlert>("/alerts", { method: "POST", body: JSON.stringify(data) }),
    update: (id: string, data: { status?: "active" | "resolved" | "cancelled"; notes?: string }) =>
      request<ApiAlert>(`/alerts/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    pushLocation: (id: string, data: { latitude: number; longitude: number; accuracy?: number }) =>
      request<{ success: boolean }>(`/alerts/${id}/location`, { method: "POST", body: JSON.stringify(data) }),
  },

  classify: {
    audio: (data: { audioBase64: string; mimeType: string; durationSeconds?: number }) =>
      request<{
        isDistress: boolean;
        confidence: number;
        detectedKeywords: string[];
        reasoning: string;
        triggerSOS: boolean;
      }>("/classify/audio", { method: "POST", body: JSON.stringify(data) }),
    text: (text: string) =>
      request<{
        isDistress: boolean;
        confidence: number;
        detectedKeywords: string[];
      }>("/classify/text", { method: "POST", body: JSON.stringify({ text }) }),
  },

  transcript: {
    send: (data: { transcript: string; alertId?: string }) =>
      request<{ success: boolean; distressDetected: boolean; keywords?: string[] }>("/transcript/transcript", { method: "POST", body: JSON.stringify(data) }),
    recent: () => request<{ transcripts: { transcript: string; timestamp: string }[] }>("/transcript/recent"),
  },
};
