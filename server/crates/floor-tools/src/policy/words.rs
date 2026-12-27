//! Cuts a line into the commands that a shell would see in it. This does not try to understand everything. It has to
//! notice what it does not understand: that is a doubt, and a line with a doubt never runs without asking.

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Shell {
    Sh,
    PowerShell,
    Cmd,
}

#[derive(Debug, Clone, Default, PartialEq)]
pub struct Word {
    pub text: String,
    /// The shell puts something in here that is only known when it runs.
    pub open: bool,
    /// `*`, `?` or `[` that stands for names of files.
    pub glob: bool,
    /// Begins with a `~` that stands for the home folder.
    pub home: bool,
    pub quoted: bool,
}

impl Word {
    pub fn plain(text: &str) -> Self {
        Self {
            text: text.into(),
            ..Self::default()
        }
    }
}

/// One program with its words.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Simple {
    /// `NAME=value` in front of it.
    pub sets: Vec<(String, Word)>,
    pub words: Vec<Word>,
    /// Files that are written with `>`.
    pub into: Vec<Word>,
    /// Files that are read with `<`.
    pub from: Vec<Word>,
    /// It reads what another one prints.
    pub piped: bool,
}

#[derive(Debug, Default, PartialEq)]
pub struct Line {
    pub commands: Vec<Simple>,
    /// What was not understood.
    pub doubts: Vec<&'static str>,
}

pub fn cut(text: &str, shell: Shell) -> Line {
    let mut cutter = Cutter {
        chars: text.chars().collect(),
        at: 0,
        line: Line::default(),
        shell,
        depth: 0,
    };
    // Letters that are not seen, or that turn the text around, are there to fool whoever reads it.
    if text.chars().any(|one| {
        (one.is_control() && !matches!(one, '\n' | '\t'))
            || matches!(one, '\u{ad}' | '\u{200b}'..='\u{200f}' | '\u{2028}'..='\u{202e}' | '\u{2060}'..='\u{206f}' | '\u{feff}')
    }) {
        cutter.doubt("It has letters that cannot be seen.");
    }
    cutter.commands(None);
    cutter.line
}

struct Cutter {
    chars: Vec<char>,
    at: usize,
    line: Line,
    shell: Shell,
    depth: usize,
}

const NESTED: usize = 20;

impl Cutter {
    fn doubt(&mut self, why: &'static str) {
        if !self.line.doubts.contains(&why) {
            self.line.doubts.push(why);
        }
    }

    fn see(&self, ahead: usize) -> Option<char> {
        self.chars.get(self.at + ahead).copied()
    }

    fn finish(&mut self, now: &mut Simple) {
        let mut done = std::mem::take(now);
        while let Some(first) = done.words.first() {
            let word = first.text.to_lowercase();
            if first.quoted || first.open {
                break;
            }
            match (self.shell, word.as_str()) {
                (Shell::Sh, "!") => {}
                (
                    Shell::Sh,
                    "if" | "then" | "elif" | "else" | "while" | "until" | "do" | "{" | "coproc",
                )
                | (Shell::Cmd, "if" | "else" | "do" | "not" | "exist") => {
                    self.doubt("It has conditions or loops.");
                }
                (
                    Shell::Sh,
                    "for" | "case" | "select" | "function" | "fi" | "done" | "esac" | "}" | "[["
                    | "((" | "alias",
                )
                | (Shell::Cmd, "for" | "goto" | "setlocal" | "set")
                | (
                    Shell::PowerShell,
                    "if" | "foreach" | "for" | "while" | "do" | "switch" | "function" | "filter"
                    | "try" | "trap" | "param" | "begin" | "process" | "end" | "class" | "using",
                ) => {
                    self.doubt("It has conditions, loops or new commands.");
                    break;
                }
                (Shell::Cmd, word) if word.starts_with('@') && word.len() > 1 => {
                    done.words[0].text.remove(0);
                    continue;
                }
                _ => break,
            }
            done.words.remove(0);
        }
        if self.shell == Shell::Sh {
            while let Some((name, value)) = done
                .words
                .first()
                .and_then(|word| word.text.split_once('='))
            {
                let name = name.strip_suffix('+').unwrap_or(name);
                let is_name = !name.is_empty()
                    && !name.starts_with(|one: char| one.is_ascii_digit())
                    && name
                        .chars()
                        .all(|one| one.is_ascii_alphanumeric() || one == '_');
                if !is_name {
                    break;
                }
                let (name, value) = (name.to_owned(), value.to_owned());
                let word = done.words.remove(0);
                done.sets.push((
                    name,
                    Word {
                        text: value,
                        ..word
                    },
                ));
            }
        }
        if done != Simple::default() {
            self.line.commands.push(done);
        }
    }

    /// Everything up to `close`, or to the end.
    fn commands(&mut self, close: Option<char>) {
        self.depth += 1;
        if self.depth > NESTED {
            self.doubt("It is nested too deeply.");
            self.at = self.chars.len();
        }
        let mut now = Simple::default();
        loop {
            let Some(one) = self.see(0) else {
                if close.is_some() {
                    self.doubt("Something is opened and never closed.");
                }
                break;
            };
            let next = self.see(1);
            match one {
                ' ' | '\t' | '\r' => self.at += 1,
                '\n' | ';' => {
                    self.at += 1;
                    self.finish(&mut now);
                }
                '&' if self.shell == Shell::Sh && next == Some('>') => {
                    self.at += 1;
                    self.arrow(&mut now);
                }
                // The call sign of PowerShell: what follows is still a command.
                '&' if self.shell == Shell::PowerShell
                    && next != Some('&')
                    && now.words.is_empty() =>
                {
                    self.at += 1;
                }
                '&' => {
                    self.at += if next == Some('&') { 2 } else { 1 };
                    self.finish(&mut now);
                }
                '|' => {
                    self.at += if matches!(next, Some('|' | '&')) {
                        2
                    } else {
                        1
                    };
                    self.finish(&mut now);
                    now.piped = next != Some('|');
                }
                '(' => {
                    self.at += 1;
                    if self.shell == Shell::PowerShell
                        || now != Simple::default()
                        || next == Some('(')
                    {
                        self.doubt("It has brackets that are not understood.");
                    }
                    self.finish(&mut now);
                    self.commands(Some(')'));
                }
                ')' if close == Some(')') => {
                    self.at += 1;
                    break;
                }
                ')' => {
                    self.at += 1;
                    self.doubt("It has brackets that are not understood.");
                    self.finish(&mut now);
                }
                '{' | '}' | '@' if self.shell == Shell::PowerShell => {
                    self.at += 1;
                    self.doubt("It has blocks that are not understood.");
                    self.finish(&mut now);
                }
                '#' if self.shell != Shell::Cmd => {
                    while self.see(0).is_some_and(|one| one != '\n') {
                        self.at += 1;
                    }
                }
                '<' | '>' => self.arrow(&mut now),
                _ => {
                    let word = self.word();
                    let number = !word.quoted
                        && !word.text.is_empty()
                        && word.text.chars().all(|one| one.is_ascii_digit());
                    // `2>` names a pipe, and is no word of the command.
                    if number && matches!(self.see(0), Some('<' | '>')) {
                        self.arrow(&mut now);
                    } else {
                        now.words.push(word);
                    }
                }
            }
        }
        self.finish(&mut now);
        self.depth -= 1;
    }

    fn arrow(&mut self, now: &mut Simple) {
        let reads = self.see(0) == Some('<');
        self.at += 1;
        match (reads, self.see(0)) {
            (true, Some('<')) => {
                self.doubt("It carries text of its own.");
                // What follows is text for a program and not a command. Whoever is asked sees all of it.
                self.at = self.chars.len();
                return;
            }
            (_, Some('(')) => {
                self.doubt("It has brackets that are not understood.");
                self.at += 1;
                self.commands(Some(')'));
                return;
            }
            (true, Some('>')) => {
                self.doubt("It opens a file for reading and writing.");
                self.at += 1;
            }
            (false, Some('>' | '|')) => self.at += 1,
            _ => {}
        }
        let same = self.see(0) == Some('&');
        if same {
            self.at += 1;
        }
        while matches!(self.see(0), Some(' ' | '\t')) {
            self.at += 1;
        }
        let word = self.word();
        if word.text.is_empty() && !word.quoted {
            self.doubt("An arrow leads nowhere.");
            return;
        }
        // `2>&1` leads to another pipe.
        if same
            && word
                .text
                .chars()
                .all(|one| one.is_ascii_digit() || one == '-')
        {
            return;
        }
        if reads {
            now.from.push(word);
        } else {
            now.into.push(word);
        }
    }

    fn word(&mut self) -> Word {
        let mut word = Word::default();
        let start = self.at;
        while let Some(one) = self.see(0) {
            if matches!(
                one,
                ' ' | '\t' | '\r' | '\n' | ';' | '&' | '|' | '(' | ')' | '<' | '>'
            ) {
                break;
            }
            if self.shell == Shell::PowerShell && matches!(one, '{' | '}') {
                break;
            }
            match (self.shell, one) {
                (Shell::Sh, '\'') => self.quote(&mut word),
                (Shell::PowerShell, '\'' | '‘' | '’' | '‚' | '‛') => {
                    if one != '\'' {
                        self.doubt("It has unusual quotes.");
                    }
                    self.quote(&mut word);
                }
                (_, '"') => self.double(&mut word),
                (Shell::PowerShell, '“' | '”' | '„') => {
                    self.doubt("It has unusual quotes.");
                    self.at += 1;
                }
                (Shell::PowerShell, '–' | '—' | '―') => {
                    // Read as a plain dash.
                    self.doubt("It has unusual dashes.");
                    word.text.push('-');
                    self.at += 1;
                }
                (Shell::Sh, '\\') | (Shell::PowerShell, '`') | (Shell::Cmd, '^') => {
                    self.at += 1;
                    match self.see(0) {
                        Some('\n') => {}
                        Some(next) => {
                            word.quoted |= self.shell == Shell::Sh;
                            word.text.push(next);
                        }
                        None => self.doubt("Something is opened and never closed."),
                    }
                    self.at += 1;
                }
                (Shell::Sh | Shell::PowerShell, '$') => self.dollar(&mut word),
                (Shell::Sh, '`') => self.backtick(&mut word),
                (Shell::Cmd, '%' | '!') => {
                    word.open = true;
                    word.text.push(one);
                    self.at += 1;
                }
                (Shell::Sh, '~') if self.at == start => {
                    word.home = true;
                    word.text.push('~');
                    self.at += 1;
                }
                (Shell::Sh, '{') => {
                    // `a{b,c}` becomes several words. `{}` stays what it is.
                    if self.see(1) != Some('}')
                        && self.see(1).is_some_and(|one| !one.is_whitespace())
                    {
                        word.open = true;
                    }
                    word.text.push('{');
                    self.at += 1;
                }
                (_, '*' | '?') | (Shell::Sh | Shell::PowerShell, '[') => {
                    word.glob = true;
                    word.text.push(one);
                    self.at += 1;
                }
                _ => {
                    word.text.push(one);
                    self.at += 1;
                }
            }
        }
        if self.shell == Shell::PowerShell {
            if word.text.starts_with('~') && !word.quoted {
                word.home = true;
            }
            if word.text.starts_with('[') || word.text == "--%" {
                self.doubt("It has blocks that are not understood.");
            }
        }
        if self.at == start {
            // Never stand still.
            self.at += 1;
        }
        // Whether `[` begins a name or a test is told by what stands alone.
        if word.text == "[" {
            word.glob = false;
        }
        word
    }

    fn quote(&mut self, word: &mut Word) {
        word.quoted = true;
        self.at += 1;
        loop {
            match self.see(0) {
                None => return self.doubt("Something is opened and never closed."),
                Some('\'') => {
                    self.at += 1;
                    // Two of them are one, for PowerShell.
                    if self.shell == Shell::PowerShell && self.see(0) == Some('\'') {
                        word.text.push('\'');
                        self.at += 1;
                        continue;
                    }
                    return;
                }
                Some(one) => {
                    word.text.push(one);
                    self.at += 1;
                }
            }
        }
    }

    fn double(&mut self, word: &mut Word) {
        word.quoted = true;
        self.at += 1;
        loop {
            let next = self.see(1);
            match (self.shell, self.see(0)) {
                (_, None) => return self.doubt("Something is opened and never closed."),
                (_, Some('"')) => {
                    self.at += 1;
                    return;
                }
                (Shell::Sh, Some('\\')) => {
                    self.at += 2;
                    match next {
                        Some('\n') => {}
                        Some(one @ ('$' | '`' | '"' | '\\')) => word.text.push(one),
                        Some(one) => word.text.extend(['\\', one]),
                        None => {}
                    }
                }
                (Shell::PowerShell, Some('`')) => {
                    self.at += 2;
                    word.text.extend(next);
                }
                (Shell::Sh | Shell::PowerShell, Some('$')) => self.dollar(word),
                (Shell::Sh, Some('`')) => self.backtick(word),
                (Shell::Cmd, Some(one @ ('%' | '!'))) => {
                    word.open = true;
                    word.text.push(one);
                    self.at += 1;
                }
                (_, Some(one)) => {
                    word.text.push(one);
                    self.at += 1;
                }
            }
        }
    }

    fn dollar(&mut self, word: &mut Word) {
        self.at += 1;
        match self.see(0) {
            Some('(') => {
                word.open = true;
                if self.see(1) == Some('(') || self.shell == Shell::PowerShell {
                    self.doubt("It calculates something.");
                }
                self.at += 1;
                self.commands(Some(')'));
            }
            Some('{') => {
                word.open = true;
                while let Some(one) = self.see(0) {
                    self.at += 1;
                    match one {
                        '}' => return,
                        '$' | '`' | '\'' | '"' | '\\' => {
                            self.doubt("It calculates something.");
                        }
                        _ => {}
                    }
                }
                self.doubt("Something is opened and never closed.");
            }
            Some('\'') if self.shell == Shell::Sh => {
                self.doubt("It has unusual quotes.");
                word.open = true;
            }
            Some('"') if self.shell == Shell::Sh => {}
            Some(one)
                if one.is_alphanumeric()
                    || matches!(one, '_' | '@' | '*' | '#' | '?' | '$' | '!' | '-' | '^') =>
            {
                word.open = true;
                self.at += 1;
                if one.is_alphabetic() || one == '_' {
                    while self
                        .see(0)
                        .is_some_and(|one| one.is_alphanumeric() || matches!(one, '_' | ':'))
                    {
                        self.at += 1;
                    }
                }
                word.text.push('$');
            }
            _ => word.text.push('$'),
        }
    }

    fn backtick(&mut self, word: &mut Word) {
        word.open = true;
        self.at += 1;
        let mut inner = String::new();
        loop {
            match self.see(0) {
                None => {
                    self.doubt("Something is opened and never closed.");
                    break;
                }
                Some('`') => {
                    self.at += 1;
                    break;
                }
                Some('\\') if matches!(self.see(1), Some('`' | '\\' | '$')) => {
                    inner.extend(self.see(1));
                    self.at += 2;
                }
                Some(one) => {
                    inner.push(one);
                    self.at += 1;
                }
            }
        }
        if self.depth >= NESTED {
            return self.doubt("It is nested too deeply.");
        }
        let mut inside = Cutter {
            chars: inner.chars().collect(),
            at: 0,
            line: Line::default(),
            shell: self.shell,
            depth: self.depth,
        };
        inside.commands(None);
        self.line.commands.append(&mut inside.line.commands);
        for doubt in inside.line.doubts {
            self.doubt(doubt);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn texts(line: &str, shell: Shell) -> Vec<Vec<String>> {
        cut(line, shell)
            .commands
            .iter()
            .map(|one| one.words.iter().map(|word| word.text.clone()).collect())
            .collect()
    }

    #[test]
    fn a_line_is_cut_the_way_a_shell_does_it() {
        for (line, wanted) in [
            ("npm test", vec![vec!["npm", "test"]]),
            (r#"a 'b  c'"d e"\ f"#, vec![vec!["a", "b  cd e f"]]),
            (
                "a&&b||c;d|e&f\ng",
                vec![
                    vec!["a"],
                    vec!["b"],
                    vec!["c"],
                    vec!["d"],
                    vec!["e"],
                    vec!["f"],
                    vec!["g"],
                ],
            ),
            ("g\\it pu''sh", vec![vec!["git", "push"]]),
            ("gi\\\nt push", vec![vec!["git", "push"]]),
            (
                "echo \"$(git push)\"",
                vec![vec!["git", "push"], vec!["echo", ""]],
            ),
            (
                "echo `git push`",
                vec![vec!["git", "push"], vec!["echo", ""]],
            ),
            ("a 2>&1 >out <in # b", vec![vec!["a"]]),
            ("(cd x; rm y)", vec![vec!["cd", "x"], vec!["rm", "y"]]),
        ] {
            assert_eq!(texts(line, Shell::Sh), wanted, "{line}");
            assert_eq!(cut(line, Shell::Sh).doubts, [""; 0], "{line}");
        }
        assert_eq!(
            texts("g^it push & del \"a b\"", Shell::Cmd),
            [vec!["git", "push"], vec!["del", "a b"]]
        );
        assert_eq!(
            texts("& 'git' pu`sh; ls", Shell::PowerShell),
            [vec!["git", "push"], vec!["ls"]]
        );
    }

    #[test]
    fn what_is_not_understood_is_a_doubt() {
        for line in [
            "if true; then ls; fi",
            "for a in b; do ls; done",
            "f() { ls; }; f",
            "cat <<END\nhello\nEND",
            "ls 'a",
            "ls \"a",
            "ls $(pwd",
            "echo $((1+1))",
            "diff <(ls) <(ls)",
            "echo ${a:-$(ls)}",
            "echo $'\\x67'",
            "a=(1 2)",
            "ls )",
            "ls \u{202e}a",
            "ls \u{1b}[2K",
        ] {
            assert!(!cut(line, Shell::Sh).doubts.is_empty(), "{line}");
        }
        for line in [
            "ls {a}",
            "[IO.File]::Delete('a')",
            "ls (pwd)",
            "git –force",
            "ls ‘a’",
        ] {
            assert!(!cut(line, Shell::PowerShell).doubts.is_empty(), "{line}");
        }
    }

    #[test]
    fn no_text_makes_it_hang_or_break() {
        let letters: Vec<char> = "ab '\"\\$(){}`|&;<>#~*=\n%^!".chars().collect();
        let mut seed = 7u64;
        for _ in 0..20_000 {
            let mut line = String::new();
            for _ in 0..14 {
                seed = seed.wrapping_mul(6_364_136_223_846_793_005).wrapping_add(1);
                line.push(letters[(seed >> 33) as usize % letters.len()]);
            }
            for shell in [Shell::Sh, Shell::PowerShell, Shell::Cmd] {
                cut(&line, shell);
            }
        }
        cut(&"$(".repeat(100_000), Shell::Sh);
        cut(&"`".repeat(100_001), Shell::Sh);
    }
}
