use super::*;

fn look_at(page: &str, acts: &[Act], phone: bool) -> Option<Result<Seen>> {
    // Nothing to look through on this computer.
    let browser = there()?;
    let dir = tempfile::tempdir().unwrap();
    let home = tempfile::tempdir().unwrap();
    fs::create_dir(dir.path().join("site")).unwrap();
    fs::write(dir.path().join("site/index.html"), page).unwrap();
    fs::write(dir.path().join("site/ok.js"), "window.ok = 1;").unwrap();
    let root = Root::new(dir.path()).unwrap();
    let wanted = Wanted {
        folder: "site",
        page: "/",
        acts,
        phone,
    };
    let seen = look(browser, home.path(), &root, &wanted, &|| false);
    assert_eq!(
        fs::read_dir(home.path()).unwrap().count(),
        0,
        "the profile is gone"
    );
    Some(seen)
}

const SHOP: &str = r#"<!doctype html><title>Shop</title><label>Name <input id="who"></label>
<button onclick="document.querySelector('p').textContent = 'Hello ' + document.querySelector('#who').value">Greet</button><p>Nobody yet</p>"#;

#[test]
fn a_page_is_opened_used_and_photographed() {
    let acts = [
        Act::Type {
            text: "Tèo".into(),
            into: "name".into(),
        },
        Act::Click("Greet".into()),
    ];
    let Some(seen) = look_at(SHOP, &acts, false) else {
        return;
    };
    let seen = seen.unwrap();
    assert!(seen.text.contains("Hello Tèo"), "{}", seen.text);
    assert_eq!(
        (seen.title.as_str(), seen.troubles),
        ("Shop", 0),
        "{}",
        seen.text
    );
    assert!(seen.picture.starts_with(b"RIFF") && seen.picture.len() > 500);
}

#[test]
fn what_is_not_on_the_page_is_said_with_what_is() {
    let Some(seen) = look_at(SHOP, &[Act::Click("Buy".into())], false) else {
        return;
    };
    let error = seen.err().unwrap().to_string();
    assert!(error.contains("Buy") && error.contains("greet"), "{error}");
}

#[test]
fn a_page_reaches_nothing_but_its_own_files() {
    use std::{io::Read, net::TcpListener};
    // Somebody else on this computer, such as 3AM itself.
    let other = TcpListener::bind("127.0.0.1:0").unwrap();
    other.set_nonblocking(true).unwrap();
    let port = other.local_addr().unwrap().port();
    let page = format!(
        r#"<!doctype html><title>Out</title><div style="width:3000px">wide</div><script src="/ok.js"></script><script src="/gone.js"></script><img src="http://example.com/a.png">
<script>
const say = (text) => document.body.append(text + " ");
for (const one of ["http://127.0.0.1:{port}/", "http://localhost:{port}/", "http://[::1]:{port}/", "https://example.com/"]) fetch(one, {{ mode: "no-cors" }}).then((r) => r.type === "opaque" ? say("went") : say("came"), () => say("blocked"));
new WebSocket("ws://127.0.0.1:{port}/").onerror = () => say("noline");
alert("hi");
null.x;
</script>"#
    );
    let Some(seen) = look_at(&page, &[], true) else {
        return;
    };
    let seen = seen.unwrap();
    for word in [
        "noline",
        "example.com",
        "gone.js answered with 404",
        "opened a box: hi",
        "Error: TypeError",
        "scrolls sideways",
        "does not show",
    ] {
        assert!(seen.text.contains(word), "{word}: {}", seen.text);
    }
    assert!(!seen.text.contains("ok.js answered"), "{}", seen.text);
    let mut first = [0; 1];
    match other.accept() {
        Ok((mut stream, _)) => panic!("somebody came: {:?}", stream.read(&mut first)),
        Err(error) => assert_eq!(error.kind(), std::io::ErrorKind::WouldBlock),
    }
}
