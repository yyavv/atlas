// Touch ID unlock — only inside the Tauri app on macOS (src-tauri/src/biometric.rs).
// In a plain browser every call reports "unavailable".
import { invoke, isTauri } from "@tauri-apps/api/core";

const UNAVAILABLE = { available: false, touchId: false, enabled: false };

export const CANCELLED = "CANCELLED";

export async function biometricStatus() {
  if (!isTauri()) return UNAVAILABLE;
  try {
    return await invoke("biometric_status");
  } catch {
    return UNAVAILABLE;
  }
}

/** Rejects with `CANCELLED` when the user dismisses the system prompt. */
export const enableBiometric = (password) => invoke("biometric_enable", { password });
export const updateBiometric = (password) => invoke("biometric_update", { password });
export const unlockWithBiometric = () => invoke("biometric_unlock");
export const disableBiometric = () => invoke("biometric_disable");
