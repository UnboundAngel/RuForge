# Importing a playlist from a terminal

`ruforge --import` opens a playlist file in RuForge's import review (Music). It does the same thing as pasting a chatbot reply into **Import playlist**, so nothing downloads until you check the matches and press Save.

The installer adds a `ruforge` command to your own user PATH (no admin, removed on uninstall). Open a new terminal after installing and it works from any folder.

## Commands

```
ruforge --import <file>             Open a playlist file in the import review.
ruforge --import -                  Read the playlist from stdin.
ruforge --import <file> --check     Only check the file; RuForge doesn't open.
ruforge --help                      Options, the format and examples.
```

Add `--json` to any of them for machine-readable output. It works the same whether RuForge is closed, already open, or in the tray. If a review is already in progress, RuForge asks before replacing it.

Examples:

```
ruforge --import "Late Night Drive.json"
Get-Clipboard | ruforge --import -
ruforge --import list.json --check --json
```

Windows PowerShell 5.1 sends piped text to programs as ASCII by default, so accented titles can arrive as `?`. PowerShell 7, or passing a file path, avoids that.

## File format (version 1)

A sample file is in [`playlist-import-sample.json`](playlist-import-sample.json). A whole chatbot reply works too: RuForge reads the first ```` ```json ```` block, and fixes trailing commas and curly quotes.

```json
{
  "ruforge_import": 1,
  "playlist": { "name": "Late Night Drive", "source": "spotify" },
  "tracks": [
    { "title": "Blinding Lights", "artists": ["The Weeknd"], "album": "After Hours", "duration": "3:20", "unclear": false }
  ]
}
```

- `title` is required. `artists` is a list. `album`, `duration` (`m:ss`) and `unclear` are optional; use `null` when unknown.
- `source` is `spotify`, `apple_music`, `youtube_music`, `tidal`, `soundcloud`, `other` or `null`.
- Up to 1000 songs; rows without a title are skipped and listed in the output.

## Output, for scripts and agents

Every run ends with a line that starts with `Hint:` and says in plain words what happened and what to do next.

- Human output goes to stdout on success and stderr on failure, with the hint as the last line.
- With `--json`, stdout is exactly one JSON object with `ok`, `exit_code` and `hint`, plus `summary` on success or `error: { code, message }` on failure. The hint line also goes to stderr.
- Key order isn't part of the contract. A successful import has `status`: `checked` (with `--check`), `sent_to_running` (RuForge was open) or `started` (RuForge was closed and this started it).
- The command returns as soon as RuForge has the playlist. It doesn't wait for the review.

`error.code` values and exit codes are stable; the message and hint wording can change.

| Exit code | Meaning | `error.code` |
| --- | --- | --- |
| 0 | Done | |
| 2 | Bad options | `usage` |
| 3 | Can't read the file or stdin | `file_not_found`, `file_unreadable`, `file_empty`, `file_too_big`, `stdin_empty`, `stdin_unreadable` |
| 4 | Not a valid playlist | `no_json`, `invalid_json`, `not_ruforge_import`, `unsupported_version`, `no_usable_songs` |
| 5 | RuForge couldn't start, or the PATH change failed | `app_failed`, `path_failed` |

Example:

```
> ruforge --import list.json --check --json
{"exit_code":0,"file":"list.json","hint":"The file is valid and RuForge didn't open; run the same command without --check to open the review.","ok":true,"status":"checked","summary":{"dropped":[],"playlist":"Late Night Drive","repaired":false,"songs":3,"truncated":0}}
```

## PATH

The installer runs `ruforge.exe --register-path` after install and `--unregister-path` before uninstall (not on updates). They only touch your user PATH in `HKCU\Environment`: one `...\RuForge\bin` entry with a small `ruforge.cmd` inside, appended to the end, every other entry kept as it was. You can run them yourself to add or remove the command.
