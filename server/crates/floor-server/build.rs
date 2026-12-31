//! With the feature `page` the built page goes into the program, so that one file is all somebody needs.

use std::{
    env, fs,
    io::{self, Write},
    path::{Path, PathBuf},
};

fn files(folder: &Path, all: &mut Vec<PathBuf>) -> io::Result<()> {
    for one in fs::read_dir(folder)? {
        let path = one?.path();
        if path.is_dir() {
            files(&path, all)?;
        } else {
            all.push(path);
        }
    }
    Ok(())
}

fn main() -> io::Result<()> {
    println!("cargo:rerun-if-changed=build.rs");
    let mut all = Vec::new();
    let page = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../dist");
    if env::var_os("CARGO_FEATURE_PAGE").is_some() {
        println!("cargo:rerun-if-changed={}", page.display());
        if !page.join("index.html").is_file() {
            return Err(io::Error::other(
                "There is no page to put into the program. Run `npm install` and `npm run build` in the main folder first.",
            ));
        }
        files(&page, &mut all)?;
        // For links that people send each other and for search engines. Nobody sends a link to a program at home.
        all.retain(|file| {
            !file.starts_with(page.join("images/previews"))
                && file.file_name().is_none_or(|name| name != "sitemap.xml")
        });
    }
    let out = env::var_os("OUT_DIR").ok_or(io::Error::other("no OUT_DIR"))?;
    let mut code = io::BufWriter::new(fs::File::create(Path::new(&out).join("inside.rs"))?);
    writeln!(code, "&[")?;
    for file in &all {
        let name = file.strip_prefix(&page).map_err(io::Error::other)?;
        let name = name.to_string_lossy().replace('\\', "/");
        writeln!(
            code,
            "({name:?}, include_bytes!({:?})),",
            file.to_string_lossy()
        )?;
    }
    writeln!(code, "]")
}
