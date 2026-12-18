export interface Channel {
  id: string;
  name: string;
  channelNumber: number;
  group: string;
  language: string;
  logoUrl: string;
  emblemCode: string;
  emblemColor: string;
  isHd: boolean;
  hasCatchup: boolean;
  isDrm: boolean;
}

export interface EpgProgram {
  id: string;
  title: string;
  description: string;
  startMs: number;
  stopMs: number;
  srno?: string;
  showId?: string;
  showtime?: string;
}

export interface PlaybackInfo {
  channelId: string;
  name: string;
  url: string;
  isDrm: boolean;
  isCatchup: boolean;
  licenseUrl: string | null;
}

export interface AccessCode {
  code: string;
  name: string;
  createdAt: number;
}

export interface ProblemReport {
  id: string;
  kind: "crash" | "anr" | "native";
  at: number;
  receivedAt: number;
  appVersion: string;
  device: string;
  android: string;
  text: string;
}

export interface AdminStatus {
  loggedIn: boolean;
  mobile: string;
  updatedAt: number;
  crmid: string;
  userId: string;
  uniqueId: string;
  deviceId: string;
  hasRefreshToken: boolean;
  upstreamUrl?: string;
}

async function req<T = unknown>(path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    ...(init?.headers as Record<string, string> | undefined),
  };
  if (init?.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  const res = await fetch(path, { ...init, headers });
  if (!res.ok) {
    const errData = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errData.error ?? `HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

export const api = {
  status: () => req<{ ok: boolean; hasCredentials: boolean }>("/api/status"),
  setupState: () => req<{ needsSetup: boolean; authEnabled: boolean }>("/api/setup/state"),
  setup: (body: { password?: string; disableAuth?: boolean }) =>
    req<{ ok: boolean }>("/api/setup", { method: "POST", body: JSON.stringify(body) }),
  setPassword: (password: string) =>
    req<{ ok: boolean }>("/api/admin/set-password", {
      method: "POST",
      body: JSON.stringify({ password }),
    }),
  disableAuth: () =>
    req<{ ok: boolean }>("/api/admin/disable-auth", { method: "POST", body: "{}" }),
  codes: () => req<{ codes: AccessCode[] }>("/api/admin/codes"),
  addCode: (body: { name: string; code?: string }) =>
    req<AccessCode>("/api/admin/codes", { method: "POST", body: JSON.stringify(body) }),
  deleteCode: (code: string) =>
    req<{ ok: boolean }>(`/api/admin/codes/${encodeURIComponent(code)}`, { method: "DELETE" }),
  reports: () => req<{ reports: ProblemReport[] }>("/api/admin/reports"),
  deleteReport: (id: string) =>
    req<{ ok: boolean }>(`/api/admin/reports/${encodeURIComponent(id)}`, { method: "DELETE" }),
  https: () => req<{ httpsPort: number; hasCert: boolean }>("/api/admin/https"),
  regenerateHttps: () =>
    req<{ ok: boolean; note: string }>("/api/admin/https/regenerate", {
      method: "POST",
      body: "{}",
    }),
  epgConfig: () =>
    req<{
      mode: "native" | "xmltv";
      url: string;
      status: string;
      lastSync: number;
      channels: number;
    }>("/api/admin/epg"),
  setEpgConfig: (mode: "native" | "xmltv", url: string) =>
    req<{ ok: boolean }>("/api/admin/epg", {
      method: "POST",
      body: JSON.stringify({ mode, url }),
    }),
  refreshEpg: (url?: string) =>
    req<{ ok: boolean; status: string; channels: number }>("/api/admin/epg/refresh", {
      method: "POST",
      body: JSON.stringify(url ? { url } : {}),
    }),
  adminStatus: () => req<AdminStatus>("/api/admin/status"),
  setUpstream: (upstreamUrl: string) =>
    req<{ ok: boolean; upstreamUrl: string }>("/api/admin/upstream", {
      method: "POST",
      body: JSON.stringify({ upstreamUrl }),
    }),
  login: (password: string) =>
    req<{ ok: boolean }>("/api/admin/login", {
      method: "POST",
      body: JSON.stringify({ password }),
    }),
  logout: () => req<{ ok: boolean }>("/api/admin/logout", { method: "POST", body: "{}" }),
  sendOtp: (mobile: string) =>
    req<{ ok: boolean; hint?: string }>("/api/login/otp/send", {
      method: "POST",
      body: JSON.stringify({ mobile }),
    }),
  verifyOtp: (mobile: string, otp: string) =>
    req<{ ok: boolean }>("/api/login/otp/verify", {
      method: "POST",
      body: JSON.stringify({ mobile, otp }),
    }),
  refresh: () => req<{ ok: boolean }>("/api/admin/refresh", { method: "POST", body: "{}" }),
  logoutJio: () =>
    req<{ ok: boolean }>("/api/admin/logout-jio", { method: "POST", body: "{}" }),
  channels: () => req<{ channels: Channel[] }>("/api/channels"),
  playInfo: (id: string) => req<PlaybackInfo>(`/api/play/${encodeURIComponent(id)}`),
  epg: (id: string) => req<{ programs: EpgProgram[] }>(`/api/epg/${encodeURIComponent(id)}`),
  favorites: () => req<{ ids: string[] }>("/api/favorites"),
  toggleFavorite: (id: string) =>
    req<{ favorited: boolean }>(`/api/favorites/${encodeURIComponent(id)}/toggle`, {
      method: "POST",
      body: "{}",
    }),
};
