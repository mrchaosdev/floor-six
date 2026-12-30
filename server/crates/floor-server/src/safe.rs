//! The place where the system keeps passwords. A key is kept there or not at all, never in a file of ours.

use floor_core::{
    problem::Result,
    wire::{ApiError, ErrorCode},
};

/// `what` is `claude`, or `own` with its address: a key can never go to another address than the one it was given for.
pub trait Safe: Send + Sync {
    /// What the system calls it. Nothing when there is none.
    fn name(&self) -> Option<&str>;
    fn read(&self, what: &str) -> Result<Option<String>>;
    fn write(&self, what: &str, key: &str) -> Result<()>;
    /// Also fine when there was nothing.
    fn forget(&self, what: &str) -> Result<()>;
}

/// For tests, and for systems where we cannot use one.
pub struct NoSafe;

impl Safe for NoSafe {
    fn name(&self) -> Option<&str> {
        None
    }

    fn read(&self, _: &str) -> Result<Option<String>> {
        Ok(None)
    }

    fn write(&self, _: &str, _: &str) -> Result<()> {
        Err(ApiError::new(
            ErrorCode::NotAllowed,
            "There is no safe place for a key on this computer.",
        ))
    }

    fn forget(&self, _: &str) -> Result<()> {
        Ok(())
    }
}

#[cfg(any(windows, target_os = "macos"))]
mod system {
    use super::{ApiError, ErrorCode, Result, Safe};
    use keyring_core::{Entry, Error, api::CredentialStoreApi};
    use std::sync::Arc;

    const NAME: &str = if cfg!(windows) {
        "Windows Credential Manager"
    } else {
        "Keychain"
    };

    pub struct System(Arc<dyn CredentialStoreApi + Send + Sync>);

    /// Without the reason of the library: some of them show what they could not read.
    fn closed(_: Error) -> ApiError {
        ApiError::new(
            ErrorCode::Internal,
            "The place of the system for passwords does not open.",
        )
    }

    impl System {
        pub fn open() -> Result<Self> {
            #[cfg(windows)]
            let store = windows_native_keyring_store::Store::new();
            #[cfg(target_os = "macos")]
            let store = apple_native_keyring_store::keychain::Store::new();
            Ok(Self(store.map_err(closed)?))
        }

        fn entry(&self, what: &str) -> Result<Entry> {
            self.0.build("Floor Six 3AM", what, None).map_err(closed)
        }
    }

    impl Safe for System {
        fn name(&self) -> Option<&str> {
            Some(NAME)
        }

        fn read(&self, what: &str) -> Result<Option<String>> {
            match self.entry(what)?.get_password() {
                Ok(key) => Ok(Some(key)),
                Err(Error::NoEntry) => Ok(None),
                Err(error) => Err(closed(error)),
            }
        }

        fn write(&self, what: &str, key: &str) -> Result<()> {
            self.entry(what)?.set_password(key).map_err(closed)
        }

        fn forget(&self, what: &str) -> Result<()> {
            match self.entry(what)?.delete_credential() {
                Ok(()) | Err(Error::NoEntry) => Ok(()),
                Err(error) => Err(closed(error)),
            }
        }
    }
}

#[cfg(target_os = "linux")]
#[path = "safe/linux.rs"]
mod system;

/// The one of this system.
pub fn system() -> Box<dyn Safe> {
    #[cfg(any(windows, target_os = "macos", target_os = "linux"))]
    if let Ok(safe) = system::System::open() {
        return Box::new(safe);
    }
    Box::new(NoSafe)
}

#[cfg(all(test, any(windows, target_os = "macos", target_os = "linux")))]
mod tests {
    use super::{Safe, system::System};

    /// With an entry of its own, which is gone afterwards. Only GitHub sets the word: on the Mac or the Linux of a
    /// person a test may not open the place where the passwords are.
    #[test]
    fn a_key_is_kept_and_forgotten() {
        if !cfg!(windows) && std::env::var_os("FLOOR_TRY_KEYS").is_none() {
            return;
        }
        let safe = System::open().unwrap();
        let what = format!("test {}", std::process::id());
        assert_eq!(safe.read(&what).unwrap(), None);
        safe.write(&what, "not-a-real-key").unwrap();
        let read = System::open().unwrap().read(&what);
        safe.forget(&what).unwrap();
        assert_eq!(read.unwrap().as_deref(), Some("not-a-real-key"));
        assert_eq!(safe.read(&what).unwrap(), None);
        safe.forget(&what).unwrap();
    }
}
