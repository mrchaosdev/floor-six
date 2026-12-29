//! Pictures of a project, for looking at. What a file is stands in its first bytes and not in its name, so nothing that
//! could run comes out of here as a picture. An SVG is text, and the page shows it by itself.

use crate::{
    files::{Raw, raw},
    root::{Root, clean},
};
use base64::{Engine, engine::general_purpose::STANDARD};
use floor_core::{
    problem::Result,
    wire::{ApiError, ErrorCode, Picture},
};

fn kind(bytes: &[u8]) -> Option<&'static str> {
    let box_of = |name: &[u8]| bytes.get(4..12) == Some([b"ftyp", name].concat().as_slice());
    Some(match bytes {
        [0x89, b'P', b'N', b'G', b'\r', b'\n', 0x1a, b'\n', ..] => "image/png",
        [0xff, 0xd8, 0xff, ..] => "image/jpeg",
        [b'G', b'I', b'F', b'8', b'7' | b'9', b'a', ..] => "image/gif",
        [
            b'R',
            b'I',
            b'F',
            b'F',
            _,
            _,
            _,
            _,
            b'W',
            b'E',
            b'B',
            b'P',
            ..,
        ] => "image/webp",
        [0, 0, 1, 0, ..] => "image/x-icon",
        [b'B', b'M', ..] => "image/bmp",
        _ if box_of(b"avif") => "image/avif",
        _ => return None,
    })
}

pub fn picture(root: &Root, path: &str) -> Result<Picture> {
    let place = root.real(&clean(path)?)?;
    let raw = raw(&place)?;
    root.still_inside(&place)?;
    let Raw::Bytes(bytes) = raw else {
        return Err(ApiError::new(
            ErrorCode::TooLarge,
            "This picture is larger than 5 MB.",
        ));
    };
    let Some(kind) = kind(&bytes) else {
        return Err(ApiError::new(
            ErrorCode::NotText,
            "This is no picture that a page can show.",
        ));
    };
    Ok(Picture {
        kind: kind.into(),
        data: STANDARD.encode(bytes),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn a_picture_is_known_by_what_is_in_it() {
        let dir = tempfile::tempdir().unwrap();
        let root = Root::new(dir.path()).unwrap();
        let put = |name: &str, bytes: &[u8]| fs::write(dir.path().join(name), bytes).unwrap();
        put("a.txt", b"\x89PNG\r\n\x1a\nxyz");
        put("b.png", b"<script>alert(1)</script>");
        put("c.avif", b"\0\0\0\x20ftypavif....");
        let made = picture(&root, "a.txt").unwrap();
        assert_eq!(
            (made.kind.as_str(), made.data.as_str()),
            ("image/png", "iVBORw0KGgp4eXo=")
        );
        assert_eq!(picture(&root, "c.avif").unwrap().kind, "image/avif");
        assert_eq!(
            picture(&root, "b.png").unwrap_err().code,
            ErrorCode::NotText
        );
        assert_eq!(
            picture(&root, "../b.png").unwrap_err().code,
            ErrorCode::Outside
        );
        assert_eq!(
            picture(&root, "no.png").unwrap_err().code,
            ErrorCode::NotFound
        );
    }
}
