//! Between the bytes of a file and the text in the editor, without losing the encoding or the line endings.

use floor_core::wire::{Encoding, Eol};
use similar::{Algorithm, DiffTag, capture_diff_slices_deadline};
use std::{
    hash::{DefaultHasher, Hasher},
    time::{Duration, Instant},
};

/// Tells two versions of a file apart. It protects against accidents, not against somebody who wants two files to look the same.
pub fn stamp(bytes: &[u8]) -> String {
    let mut hasher = DefaultHasher::new();
    hasher.write_usize(bytes.len());
    hasher.write(bytes);
    format!("{:016x}", hasher.finish())
}

/// The text with its own line endings, or nothing when it cannot be turned into text and back without a change.
pub fn decode(bytes: &[u8]) -> Option<(String, Encoding)> {
    let wide = |bytes: &[u8], read: fn([u8; 2]) -> u16| {
        let (pairs, rest) = bytes.as_chunks::<2>();
        let units: Vec<u16> = pairs.iter().map(|pair| read(*pair)).collect();
        rest.is_empty()
            .then(|| String::from_utf16(&units).ok())
            .flatten()
    };
    let (text, encoding) = match bytes {
        [0xEF, 0xBB, 0xBF, rest @ ..] => {
            (String::from_utf8(rest.to_vec()).ok()?, Encoding::Utf8Bom)
        }
        [0xFF, 0xFE, rest @ ..] => (wide(rest, u16::from_le_bytes)?, Encoding::Utf16le),
        [0xFE, 0xFF, rest @ ..] => (wide(rest, u16::from_be_bytes)?, Encoding::Utf16be),
        _ => (String::from_utf8(bytes.to_vec()).ok()?, Encoding::Utf8),
    };
    (!text.contains('\0')).then_some((text, encoding))
}

pub fn encode(text: &str, encoding: &Encoding) -> Vec<u8> {
    let wide = |mark: [u8; 2], write: fn(u16) -> [u8; 2]| {
        mark.into_iter()
            .chain(text.encode_utf16().flat_map(write))
            .collect()
    };
    match encoding {
        Encoding::Utf8 => text.as_bytes().to_vec(),
        Encoding::Utf8Bom => [b"\xEF\xBB\xBF", text.as_bytes()].concat(),
        Encoding::Utf16le => wide([0xFF, 0xFE], u16::to_le_bytes),
        Encoding::Utf16be => wide([0xFE, 0xFF], u16::to_be_bytes),
    }
}

/// Lines end in `\n` for the page. A `\r` alone ends a line too, as editors see it.
pub fn unify(text: &str) -> String {
    text.replace("\r\n", "\n").replace('\r', "\n")
}

/// Every line with what ends it. The last one ends in nothing.
fn pieces(text: &str) -> Vec<(&str, &str)> {
    let mut all = Vec::new();
    let mut rest = text;
    while let Some(at) = rest.find(['\r', '\n']) {
        let end = if rest[at..].starts_with("\r\n") { 2 } else { 1 };
        all.push((&rest[..at], &rest[at..at + end]));
        rest = &rest[at + end..];
    }
    all.push((rest, ""));
    all
}

pub fn eol_of(text: &str) -> Eol {
    let crlf = text.matches("\r\n").count();
    let lf = text.matches('\n').count() - crlf;
    let cr = text.matches('\r').count() - crlf;
    match (crlf, lf, cr) {
        (_, _, 0) if crlf == 0 => Eol::Lf,
        (_, 0, 0) => Eol::Crlf,
        _ => Eol::Mixed,
    }
}

/// Gives `new`, which has only `\n`, the line endings of the file it replaces.
pub fn restore(old: &str, new: &str) -> String {
    let new = unify(new);
    match eol_of(old) {
        Eol::Lf => return new,
        Eol::Crlf => return new.replace('\n', "\r\n"),
        Eol::Mixed => {}
    }
    let before = pieces(old);
    let old_lines: Vec<&str> = before.iter().map(|(line, _)| *line).collect();
    let new_lines: Vec<&str> = new.split('\n').collect();
    let count = |wanted| before.iter().filter(|(_, end)| *end == wanted).count();
    let usual = if count("\r\n") > count("\n") {
        "\r\n"
    } else {
        "\n"
    };
    // Which old line each new line was. One that was changed in place keeps its ending as well.
    let mut was = vec![None; new_lines.len()];
    let soon = Instant::now() + Duration::from_secs(2);
    for op in capture_diff_slices_deadline(Algorithm::Myers, &old_lines, &new_lines, Some(soon)) {
        if matches!(op.tag(), DiffTag::Equal | DiffTag::Replace) {
            for (from, to) in op.old_range().zip(op.new_range()) {
                was[to] = Some(from);
            }
        }
    }
    let mut out = String::with_capacity(new.len() + new_lines.len());
    let mut last = usual;
    for (n, line) in new_lines.iter().enumerate() {
        out.push_str(line);
        if n + 1 < new_lines.len() {
            last = match was[n].map(|from| before[from].1) {
                Some("") => usual,
                Some(end) => end,
                None => last,
            };
            out.push_str(last);
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_encoding_comes_back_as_it_was() {
        for encoding in [
            Encoding::Utf8,
            Encoding::Utf8Bom,
            Encoding::Utf16le,
            Encoding::Utf16be,
        ] {
            let bytes = encode("Cà phê sữa đá 🧋\r\n", &encoding);
            assert_eq!(
                decode(&bytes),
                Some(("Cà phê sữa đá 🧋\r\n".into(), encoding))
            );
        }
        assert_eq!(decode(b"\x89PNG\r\n\x1a\n\0\0"), None);
        assert_eq!(decode(b"caf\xe9"), None);
        assert_eq!(decode(b"\xff\xfea"), None);
        assert_eq!(decode(b""), Some((String::new(), Encoding::Utf8)));
    }

    #[test]
    fn endings_are_named() {
        assert_eq!(eol_of("a"), Eol::Lf);
        assert_eq!(eol_of("a\nb\n"), Eol::Lf);
        assert_eq!(eol_of("a\r\nb\r\n"), Eol::Crlf);
        assert_eq!(eol_of("a\r\nb\n"), Eol::Mixed);
        assert_eq!(eol_of("a\rb"), Eol::Mixed);
    }

    #[test]
    fn mixed_endings_stay_where_they_were() {
        let old = "one\r\ntwo\nthree\r\nfour\nfive";
        assert_eq!(restore(old, &unify(old)), old);
        assert_eq!(
            restore(old, "one\nTWO\nthree\nfour\nfive"),
            "one\r\nTWO\nthree\r\nfour\nfive"
        );
        // A new line ends like the one above it.
        assert_eq!(
            restore(old, "one\nnew\ntwo\nthree\nfour\nfive\n"),
            "one\r\nnew\r\ntwo\nthree\r\nfour\nfive\n"
        );
        assert_eq!(restore(old, "two\nthree\nfour"), "two\nthree\r\nfour");
        assert_eq!(restore("a\r\nb\r\n", "a\nx\nb\n"), "a\r\nx\r\nb\r\n");
        assert_eq!(restore("a\rb\r\nc", "a\nb\nd"), "a\rb\r\nd");
    }
}
