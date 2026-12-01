import { invoke } from "@tauri-apps/api/core";
import type {
  AuthStatus,
  CreateItemRequest,
  GeneratedPassword,
  LoginOutcome,
  LoginRequest,
  PasswordGenOptions,
  PasswordHistoryEntry,
  ProviderInfo,
  ProviderKind,
  QuickUnlockStatus,
  SyncMode,
  UpdateInfo,
  UpdateItemRequest,
  VaultItemDetail,
  VaultItemSummary,
} from "./types";

export function formatApiError(err: unknown, fallback = "Unexpected error"): string {
  if (typeof err === "string") return err;
  if (err && typeof err === "object") {
    const obj = err as { kind?: string; message?: string };
    if (obj.message) return obj.message;
    if (obj.kind) return obj.kind;
  }
  return fallback;
}

export const api = {
  listProviders: () => invoke<ProviderInfo[]>("list_providers"),
  selectProvider: (kind: ProviderKind) =>
    invoke<AuthStatus>("select_provider", { kind }),
  authStatus: () => invoke<AuthStatus>("auth_status"),
  login: (req: LoginRequest) => invoke<LoginOutcome>("login", { req }),
  logout: () => invoke<void>("logout"),
  lockVault: () => invoke<void>("lock_vault"),
  quickUnlockStatus: () => invoke<QuickUnlockStatus>("quick_unlock_status"),
  quickUnlock: () => invoke<AuthStatus>("quick_unlock"),
  pollPushLogin: () => invoke<AuthStatus | null>("poll_push_login"),
  cancelPushLogin: () => invoke<void>("cancel_push_login"),
  syncVault: () => invoke<void>("sync_vault"),
  listItems: (syncMode: SyncMode = "auto") =>
    invoke<VaultItemSummary[]>("list_items", { syncMode }),
  getItem: (id: string) => invoke<VaultItemDetail>("get_item", { id }),
  createItem: (req: CreateItemRequest) => invoke<void>("create_item", { req }),
  updateItem: (id: string, req: UpdateItemRequest) =>
    invoke<void>("update_item", { id, req }),
  deleteItem: (id: string) => invoke<void>("delete_item", { id }),
  generatePassword: (opts: PasswordGenOptions) =>
    invoke<GeneratedPassword>("generate_new_password", { opts }),
  copySecret: (secret: string, clearAfterSecs = 180) =>
    invoke<void>("copy_secret", { secret, clearAfterSecs }),
  clearClipboardNow: () => invoke<void>("clear_clipboard_now"),
  getGeneratorHistory: () =>
    invoke<PasswordHistoryEntry[]>("get_generator_history"),
  pushGeneratorHistory: (entry: PasswordHistoryEntry) =>
    invoke<PasswordHistoryEntry[]>("push_generator_history", { entry }),
  clearGeneratorHistory: () => invoke<void>("clear_generator_history"),
  hideQuickSearch: () => invoke<void>("hide_quick_search"),
  openItemInMain: (id?: string) =>
    invoke<void>("open_item_in_main", { id: id ?? null }),
  checkForUpdate: () => invoke<UpdateInfo | null>("check_for_update"),
  quitApp: () => invoke<void>("quit_app"),
};
