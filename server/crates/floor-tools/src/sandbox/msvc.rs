//! Where the compiler and the linker of Microsoft are. Rust asks the installer of Visual Studio for them, which does not
//! answer in a container, so the paths come along as settings, the way the command prompt of Visual Studio does it.

use std::{
    ffi::OsString,
    fs,
    os::windows::process::CommandExt,
    path::{Path, PathBuf},
    process::Command,
};

/// Otherwise a black window would flash up.
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

pub(super) struct Msvc {
    pub(super) bin: Vec<PathBuf>,
    pub(super) settings: Vec<(&'static str, OsString)>,
}

impl Msvc {
    /// Nothing when no Visual Studio with C++ is installed here. Then Rust says what to install.
    pub(super) fn find() -> Option<Self> {
        let programs = PathBuf::from(std::env::var_os("ProgramFiles(x86)")?);
        let mut ask = Command::new(programs.join("Microsoft Visual Studio/Installer/vswhere.exe"));
        ask.args(["-latest", "-products", "*", "-utf8"]);
        ask.args([
            "-requires",
            "Microsoft.VisualStudio.Component.VC.Tools.x86.x64",
        ]);
        ask.args(["-property", "installationPath"]);
        let answer = ask.creation_flags(CREATE_NO_WINDOW).output().ok()?;
        let studio = PathBuf::from(String::from_utf8(answer.stdout).ok()?.lines().next()?);
        let version = "VC/Auxiliary/Build/Microsoft.VCToolsVersion.default.txt";
        let version = fs::read_to_string(studio.join(version)).ok()?;
        let tools = studio.join("VC/Tools/MSVC").join(version.trim());
        Self::from(&tools, &programs.join("Windows Kits/10"))
    }

    fn from(tools: &Path, kit: &Path) -> Option<Self> {
        let newest = newest(&kit.join("Lib"))?;
        let [lib, include] = ["Lib", "Include"].map(|name| kit.join(name).join(&newest));
        let all = |folders: &[PathBuf]| std::env::join_paths(folders).ok();
        let libs = [
            tools.join("lib/x64"),
            lib.join("ucrt/x64"),
            lib.join("um/x64"),
        ];
        let includes = [
            tools.join("include"),
            include.join("ucrt"),
            include.join("um"),
            include.join("shared"),
        ];
        let bin = vec![
            tools.join("bin/Hostx64/x64"),
            kit.join("bin").join(&newest).join("x64"),
        ];
        bin[0].join("link.exe").is_file().then_some(())?;
        Some(Self {
            bin,
            settings: vec![("LIB", all(&libs)?), ("INCLUDE", all(&includes)?)],
        })
    }
}

/// Several versions may be there at once, such as `10.0.22621.0` and `10.0.26100.0`.
fn newest(folder: &Path) -> Option<String> {
    let names = fs::read_dir(folder).ok()?.flatten();
    let names = names.filter_map(|entry| entry.file_name().into_string().ok());
    let number = |name: &str| -> Option<Vec<u32>> {
        name.split('.').map(|part| part.parse().ok()).collect()
    };
    names
        .filter_map(|name| Some((number(&name)?, name)))
        .max()
        .map(|(_, name)| name)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_newest_kit_counts_and_a_missing_linker_is_no_compiler() {
        let all = tempfile::tempdir().unwrap();
        let (tools, kit) = (all.path().join("tools"), all.path().join("kit"));
        for name in ["10.0.9000.0", "10.0.26100.0", "wdf"] {
            fs::create_dir_all(kit.join("Lib").join(name)).unwrap();
        }
        assert!(Msvc::from(&tools, &kit).is_none());
        fs::create_dir_all(tools.join("bin/Hostx64/x64")).unwrap();
        fs::write(tools.join("bin/Hostx64/x64/link.exe"), "").unwrap();
        let found = Msvc::from(&tools, &kit).unwrap();
        assert!(found.bin[1].ends_with("bin/10.0.26100.0/x64"));
        let lib = found.settings[0].1.to_string_lossy();
        assert!(lib.contains("10.0.26100.0") && !lib.contains("9000"));
    }
}
