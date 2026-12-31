# Small tasks for a first contribution

Every one of these is really open: each gap was tried on 31 December 2026. They need no key and cost nothing. How to start and what to run before you send something is in [CONTRIBUTING.md](../CONTRIBUTING.md). Take one by opening an issue with its title, so that two people do not do the same.

*Tiếng Việt: các việc nhỏ dưới đây đều còn trống, không cần key, không tốn tiền. Chọn một việc, mở issue với đúng tên việc đó rồi làm. Viết tiếng Việt cũng được.*

## Page only, no Rust needed

3AM reads what a test command prints, and shows each test and the line where it went wrong. The reading is in `src/dev/tests.ts` and `src/dev/problems.ts`, the checks for it in `test/dev.mjs`. Each task below is one more way of printing. Put a real piece of output into a check first.

| Task | What it prints | What happens now |
|---|---|---|
| **Read the values of pytest** | `E  assert 114 == 115`, then `test_tax.py:9: AssertionError` | The test is red, without the line and the two values |
| **Read the place in Go** | `tax_test.go:9: got 114, want 115` below `--- FAIL` | Red, without the line |
| **Read the values of cargo** | `panicked at src/tax.rs:9:5`, then `left: 114` and `right: 115` | Red, without the line and the values |
| **Read the values of Jest** | `Expected: 115` and `Received: 114` | Red with the line, without the values |
| **Read the values of Vitest** | `expected 114 to be 115` | Red, without the values |
| **Read the tests of .NET** | `Failed Tax.Rounds [12 ms]`, `Passed Tax.Ten [1 ms]` | No test is seen |
| **Read the tests of RSpec** | `rspec ./spec/tax_spec.rb:9 # Tax rounds` | No test is seen |
| **Read the tests of Maven** | `[ERROR] TaxTest.rounds:9 expected: <115> but was: <114>` | No test is seen |
| **Read the tests of PHPUnit** | `1) TaxTest::testRounds`, then the file and line | No test is seen |

Done when: the check with the real output passes, and all the others still do.

## With Rust

- **Understand Go.** Add `gopls` to `Kind` in `server/crates/floor-tools/src/lsp.rs`, next to rust-analyzer, and to `CodeLanguage` in `wire.rs`. Done when a definition, the uses and an error are found in a small Go project, and nothing changes on a computer without `gopls`.

## Without code

- **Open the files of the office elsewhere.** Take a finished job from the web page, open its document in LibreOffice and its calendar file in Google Calendar or Outlook, and tell what looks wrong.
- **Listen to 3AM.** Go through the [recording](https://mrchaosdev.github.io/floor-six/?look=night) with a screen reader, and write down where you got lost. No tool replaces this one.
- **Measure it.** Run [the comparison](compare.md) on your computer and send the numbers.
