//! Touch ID unlock (macOS).
//!
//! The database password is kept in the user's login Keychain and only handed
//! to the frontend after a successful LocalAuthentication check (Touch ID, an
//! Apple Watch, or the Mac's own login password as a fallback).
//!
//! Biometry-bound Keychain items (kSecAccessControlBiometryCurrentSet) would
//! need the data-protection keychain and a signed app with entitlements; Atlas
//! is ad-hoc signed, so the Touch ID check gates access in the app instead.

use serde::Serialize;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    /// The Mac can authenticate the user (Touch ID, Watch or login password).
    available: bool,
    /// Touch ID specifically is set up — used for wording and the icon.
    touch_id: bool,
    /// A password has been stored for unlocking.
    enabled: bool,
}

#[cfg(target_os = "macos")]
mod imp {
    use block2::RcBlock;
    use objc2::runtime::Bool;
    use objc2_foundation::{NSError, NSString};
    use objc2_local_authentication::{LAContext, LAPolicy};
    use security_framework::passwords;
    use std::sync::mpsc;

    const SERVICE: &str = "com.atlas.app.unlock";
    const ACCOUNT: &str = "database-password";

    pub fn touch_id() -> bool {
        unsafe {
            let ctx = LAContext::new();
            ctx.canEvaluatePolicy_error(LAPolicy::DeviceOwnerAuthenticationWithBiometrics).is_ok()
        }
    }

    pub fn available() -> bool {
        unsafe {
            let ctx = LAContext::new();
            ctx.canEvaluatePolicy_error(LAPolicy::DeviceOwnerAuthentication).is_ok()
        }
    }

    pub fn enabled() -> bool {
        passwords::get_generic_password(SERVICE, ACCOUNT).is_ok()
    }

    /// Shows the system prompt and blocks until the user answers.
    pub fn authenticate(reason: &str) -> Result<(), String> {
        let ctx = unsafe { LAContext::new() };
        let (tx, rx) = mpsc::channel::<Result<(), (isize, String)>>();
        let reply = RcBlock::new(move |ok: Bool, err: *mut NSError| {
            let result = if ok.as_bool() {
                Ok(())
            } else if let Some(err) = unsafe { err.as_ref() } {
                Err((err.code(), err.localizedDescription().to_string()))
            } else {
                Err((0, "Kimlik doğrulanamadı".into()))
            };
            let _ = tx.send(result);
        });
        unsafe {
            ctx.evaluatePolicy_localizedReason_reply(
                LAPolicy::DeviceOwnerAuthentication,
                &NSString::from_str(reason),
                &reply,
            );
        }
        // `ctx` must stay alive until the reply arrives.
        let result = rx.recv().map_err(|e| e.to_string())?;
        drop(ctx);
        result.map_err(|(code, message)| match code {
            // user / system / app cancelled → the frontend stays quiet
            -2 | -4 | -9 => "CANCELLED".to_string(),
            _ => message,
        })
    }

    pub fn store(password: &str) -> Result<(), String> {
        passwords::set_generic_password(SERVICE, ACCOUNT, password.as_bytes()).map_err(|e| e.to_string())
    }

    pub fn load() -> Result<String, String> {
        let bytes = passwords::get_generic_password(SERVICE, ACCOUNT).map_err(|e| e.to_string())?;
        String::from_utf8(bytes).map_err(|e| e.to_string())
    }

    pub fn clear() -> Result<(), String> {
        match passwords::delete_generic_password(SERVICE, ACCOUNT) {
            Ok(()) => Ok(()),
            // errSecItemNotFound — nothing to remove
            Err(e) if e.code() == -25300 => Ok(()),
            Err(e) => Err(e.to_string()),
        }
    }
}

#[cfg(not(target_os = "macos"))]
mod imp {
    const UNSUPPORTED: &str = "Bu platformda desteklenmiyor";
    pub fn touch_id() -> bool { false }
    pub fn available() -> bool { false }
    pub fn enabled() -> bool { false }
    pub fn authenticate(_: &str) -> Result<(), String> { Err(UNSUPPORTED.into()) }
    pub fn store(_: &str) -> Result<(), String> { Err(UNSUPPORTED.into()) }
    pub fn load() -> Result<String, String> { Err(UNSUPPORTED.into()) }
    pub fn clear() -> Result<(), String> { Ok(()) }
}

/// LocalAuthentication blocks its caller; keep it off the main thread.
async fn blocking<T: Send + 'static>(f: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(f).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn biometric_status() -> Result<Status, String> {
    blocking(|| Ok(Status { available: imp::available(), touch_id: imp::touch_id(), enabled: imp::enabled() })).await
}

/// Confirms with Touch ID, then remembers `password` (already verified by the server).
#[tauri::command]
pub async fn biometric_enable(password: String) -> Result<(), String> {
    blocking(move || {
        imp::authenticate("Touch ID ile kilit açmayı etkinleştir")?;
        imp::store(&password)
    })
    .await
}

/// Replaces the stored password without a prompt — used right after a password change.
#[tauri::command]
pub async fn biometric_update(password: String) -> Result<(), String> {
    blocking(move || if imp::enabled() { imp::store(&password) } else { Ok(()) }).await
}

#[tauri::command]
pub async fn biometric_unlock() -> Result<String, String> {
    blocking(|| {
        imp::authenticate("Atlas'ın kilidini aç")?;
        imp::load()
    })
    .await
}

#[tauri::command]
pub async fn biometric_disable() -> Result<(), String> {
    blocking(imp::clear).await
}
