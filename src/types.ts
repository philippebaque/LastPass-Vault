export type ProviderKind = "lpassCli" | "nativeRust";

export interface ProviderInfo {
  kind: ProviderKind;
  name: string;
  available: boolean;
  active: boolean;
  badge: string;
}

export interface AuthStatus {
  loggedIn: boolean;
  username: string | null;
  providerName: string;
  providerKind: ProviderKind;
  cliVersion: string | null;
}

export interface LoginRequest {
  username: string;
  password: string;
  otp?: string | null;
  trustDevice: boolean;
}

export type LoginOutcome =
  | { status: "loggedIn"; auth: AuthStatus }
  | { status: "requiresOtp"; prompt: string }
  | { status: "requiresPushOrOtp"; prompt: string };

export interface QuickUnlockStatus {
  available: boolean;
  username: string | null;
}

export type SyncMode = "auto" | "now" | "no";

export interface VaultItemSummary {
  id: string;
  name: string;
  fullname: string;
  group: string;
  username: string;
  url: string;
  favorite: boolean;
  isSecureNote: boolean;
  lastModifiedGmt: string;
  lastTouch: string;
}

export interface CustomField {
  name: string;
  value: string;
}

export interface VaultItemDetail {
  id: string;
  name: string;
  fullname: string;
  group: string;
  share: string;
  username: string;
  password: string;
  url: string;
  note: string;
  isSecureNote: boolean;
  lastModifiedGmt: string;
  lastTouch: string;
  customFields: CustomField[];
}

export interface CreateItemRequest {
  name: string;
  group: string;
  username: string;
  password: string;
  url: string;
  note: string;
  isSecureNote: boolean;
}

export interface UpdateItemRequest {
  name: string;
  group: string;
  username: string;
  password: string;
  url: string;
  note: string;
}

export interface PasswordGenOptions {
  length: number;
  uppercase: boolean;
  lowercase: boolean;
  digits: boolean;
  symbols: boolean;
  avoidAmbiguous: boolean;
}

export interface GeneratedPassword {
  password: string;
  entropyBits: number;
  strengthLabel: string;
  strengthScore: number;
}

export interface PasswordHistoryEntry {
  id: string;
  password: string;
  strengthLabel: string;
  strengthScore: number;
  generatedAt: string;
}

export type CategoryFilter =
  | { kind: "all" }
  | { kind: "favorites" }
  | { kind: "passwords" }
  | { kind: "notes" }
  | { kind: "recent" }
  | { kind: "folder"; group: string }
  | { kind: "generator" };

export type SortMode = "name" | "recent" | "modified";

export interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  releaseName: string;
  releaseUrl: string;
  hasUpdate: boolean;
}
