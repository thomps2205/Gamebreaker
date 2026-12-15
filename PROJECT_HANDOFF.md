# Gamebreaker project handoff

## Single-player rating study, 14 December 2026

Work resumed from `3eb8caf` on `dev/native-baseline`. The independent native Windows build used for these experiments has SHA-256 `029ed916a598391ebf9404cc228dbbf5cfdd954407c2d88d674926d30cb4ac34`. The SHA and all meter counts refer to this build and the pinned USA retail data.

The seven verified player-selection meters are Shots (+32), Dunks (+36), Rebounds (+38), Power (+40), Blocks (+42), Steals (+44) and Handles (+46). Each mapping comes from two fresh Sandbox launches with one changed word on slot 100. The original and byte-identical overlay controls agreed. The selected player returned to the same readings after navigating to an unedited teammate and back. See [the comparisons and observed ranges](docs/PHASE2.md#ratings).

`port/tools/modkit/rating-study.js` prepares and checks the overlays. `rating-screen.ps1` drives the native window and reads the labeled meters. `profiles.js` supports waiting at the title for these trials. `desktop.js` and `phase.js` display the verified meter names in the existing player inspector and Sandbox trial selector. `profiles.test.js` checks the isolation of all eleven edits and both controls. `browser-check.cjs` checks the labels in the running Studio.

Run `node --test port/tools/modkit/*.test.js` for the synthetic suite and `node port/tools/modkit/browser-check.cjs` for the private browser integration check. Use `node port/tools/modkit/rating-study.js` for the private native series. Reports, logs, overlays, saves and screenshots reside in ignored disposable directories under `private/`. The development executable and retail tables stay local.

The native series produced 28 accepted launches across two batches, comprising 23 single-word treatments and five controls. A capture timeout interrupted the first batch during +48. The partial launch was excluded. The second batch used `node port/tools/modkit/rating-study.js 48 50 52` with fresh controls. Its final mods-off reading matched both starting stock readings for the selected player and teammate. Both observed endpoints for +34, +48, +50 and +52 left all seven meters at stock. Their on-court meaning remains open.

All 15 synthetic tests passed. Headless Chrome passed the Studio integration check, including eleven selectable offsets, seven labeled meters, the Sandbox single-word write and the other existing Studio workflows.

A separate mods-off pickup pilot drafted three players, accepted the court and rules, loaded the court archive and closed normally. The captures did not establish who possessed the ball at release, the release location or whether slot 100 registered a shot attempt. The pilot contributes no shot outcome to the comparison. The next on-court test needs a repeatable stock possession with those three observations before changing a rating.

## Local baseline, 14 December 2026

Branch `dev/native-baseline` starts at `fe7c271` (Gamebreaker 0.2.0) in [the fork](https://github.com/thomps2205/Gamebreaker). [Upstream](https://github.com/GamebreakerDev/Gamebreaker) is the reference. This review covers the local checkout, without syncing remote changes. No game behavior has been edited.

The release launcher path supplied on E: could not be resolved. The local Gamebreaker data directory under LocalAppData contained the supported retail executable and cached tools. Independent copies of all 355 game files matched by SHA-256. No installed saves or mods were imported. Keep this checkout separate from the release.

## Reproduce on this workstation

From the repository root in Windows PowerShell, with the game closed, run these commands separately.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File toolchain\dev.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File port\tools\test_mod_order.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File port\tools\run_dev.ps1 -SmokeSeconds 45
powershell -NoProfile -ExecutionPolicy Bypass -File port\tools\run_dev.ps1
```

The last command starts interactive play in private/dev. Add -Mods for private/dev/mods. Smoke runs create unique private/smoke-* profiles, mute audio, skip the intro film and request a five-second demo delay. They close only the newly started process via its window. Keep diagnostic output local.

The ignored toolchain/dev.ps1 is specific to this checkout. It uses the setup archive layout, setup/apply_patch.py and port/tools/pipeline.ps1 in place of the Git clone and py launcher expected by port/regen.ps1. For another workstation follow [BUILDING](docs/BUILDING.md) from a fresh checkout. Do not run regen.ps1 against this unpacked toolkit. Git is installed under Program Files/Git/cmd. No global PATH changes were needed.

Tool markers matched setup/tools.lock for embedded Python 3.14.10, Capstone distribution 5.0.9 (module reports 5.0.7), LLVM-MinGW 20261104, Ninja 1.13.2, CMake 4.4.5 and xboxrecomp 343b6d8. The copied interpreter uses relative paths to the local Capstone and toolkit. The pristine toolkit tree passed its 671-file hash check. Other cached packages were checked by installation marker and entry point, without re-downloading their archives.

## Source map

- Root metadata, licensing, changelog and docs describe the code-only distribution. launcher/starter launches the PowerShell/WebView2 host under launcher/prototype. launcher/mockups/src supplies the interface. setup handles tool pins, file checks, install, saves, mod packages and signed updates. Avoid release setup for development runs.
- The pipeline verifies the USA Xbox XBE, parses sections, disassembles with seed_functions.json, identifies functions, infers calling conventions and lifts to split C under port/src/recomp/gen. CMake and Ninja link these units with the patched toolkit and handwritten port. The EXE still needs game_files at runtime.
- main.c initializes guest address space, kernel imports, audio, USB and dispatch. recomp_manual.c wraps selected functions and routes optional overrides. run_env.txt supplies compiled defaults. gb_d3d11.c translates graphics work through the patched NV2A backend. gb_vsh_gpu.c and gb_vsh.hlsl run vertex programs with a CPU fallback. gb_pad*, gb_cpu*, gb_save.c and gb_crash.c handle input, placement, persistence and diagnostics.
- setup/mods_lib.ps1 handles archive validation and load order. gb_mods.c intercepts disc reads through NtCreateFile and NtOpenFile. A folder mirrors disc paths. BIG members can use names or zero-based indices. C0FB packs also support individual text lines. No nested archive-member editing or code plugins. Without load_order.txt folders sort by name. With it the first enabled match wins, commented and unlisted mods are off. GB_MODS=0 disables all.
- gb_textures.c and gb_d3d11.c use a 16-hex fingerprint of level-zero data, size, format and palette. Ctrl+F9 records a local dump and index. Supply original PNG or DDS art in a mod's textures directory under the fingerprint. Shared textures change everywhere. Limits include 8192 pixels per side, 256 MiB per file and a 2 GiB replacement budget. See [MODDING](docs/MODDING.md) for exact formats.

## Content and confidence

| Area | Evidence and remaining work |
| --- | --- |
| Rosters | database/xdbplyr.adf holds records and a name block. xdbteam.adf and xdbalias.adf are related investigation targets. Variable lengths can shift offsets. Player slots matter to saved teams. Field meanings and safe writes need round-trip tests. |
| Player models | xf/xf000001 and xf000002 contain ELF objects and SHPX textures. Neither an ELF signature nor an index establishes a specific player or mesh. Validate geometry, skeleton and material associations locally. |
| Courts | Twelve xf/*.viv BIG archives contain named pieces. Keep the court's expected names. Test individual replacements before investigating xdbcourt.adf references. |
| Jerseys and sneakers | Fingerprint replacement can target a drawn surface. Jersey art is documented. Shoe-specific textures, shared atlases, mesh variants and selection IDs remain unmapped. Compare one equipment change per scene. |
| Animation | anim/*.bin is the documented candidate. gb_rate.c handles scripted move durations and blends. File editing and xdbmove.adf relationships are unverified. |
| Physics and gameplay | Simulation, collision, AI and scoring remain in lifted logic. No separate physics API was identified. recomp_manual.c handles rate, camera, replay and cheat overrides. gb_rate.c adjusts per-step behavior above 60 Hz. Keep 120 Hz experimental per KNOWN-ISSUES. |

## Verification record

- Fresh analysis and lift succeeded. Clang linked port/build-mingw/gamebreaker.exe with exit 0. The first build log contained 995 warning lines. Treat warnings as open for triage. The developer CMake default displayed 0.1.0, so the local build now passes GB_VERSION=0.2.0-dev. All five analysis and lift steps were reused on rebuild.
- The synthetic launcher test passed default and explicit ordering, duplicate handling, disabled and unlisted folders and six path checks. A read-only check with port/tools/modkit found all member bounds valid in 12 court and four numbered BIG archives plus two C0FB packs. These checks verify structure only.
- The initial smoke harness expected a log file while the game streamed diagnostics to its parent. The runner now captures that stream inside the disposable profile.
- Retest passed on 0.2.0-dev. The 45-second mods-off 60 Hz run initialized D3D11 on an RTX 4070 and XAudio2. CPU and GPU comparisons agreed for 2,126 vertices across 27 batches. The window responded, closed normally and returned 0. No unresolved-call marker was detected. A further cached build left the EXE SHA-256 unchanged at C19CFEB98C1E3CD3DBD9F4D5AC5DAAB88FDFD08F903AC6A14BF0523C7A9EDDBE.
- Git checks excluded representative game, generated, profile, mod, tool and executable paths. Changes cover .gitignore, AGENTS.md, PROJECT_HANDOFF.md, ROADMAP.md and the two PowerShell run/test scripts. No push.
- Next test is [P0.2](ROADMAP.md) with a disposable save. No completed match, visual comparison, controller test, audible playback, save reload, actual mod replacement or physics parity test has been verified.

## Independent build and mod utilities, 14 December 2026

The following commands supersede the workstation-specific build instructions above for the independent build. Run from the repository root in separate PowerShell processes. Node is needed only for the parser tests.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File port\tools\build_check.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File port\tools\test_mod_order.ps1
node --test port/tools/modkit/inspect.test.js
powershell -NoProfile -ExecutionPolicy Bypass -File port\tools\run_dev.ps1 -Build build-check -SmokeSeconds 35 -DumpTextures
powershell -NoProfile -ExecutionPolicy Bypass -File port\tools\run_dev.ps1 -Build build-check
```

The cache-based build expects the six tools in toolchain/ with setup's marker files. For a fresh portable cache run setup/fetch.ps1 with -Root pointing at an empty toolchain directory in a fresh source checkout. Configure only the workspace copy of toolchain/python/python314._pth with four lines in this order. The conventional Git toolkit workflow remains documented in docs/BUILDING.md.

```text
python314.zip
.
..\capstone
..\..\xboxrecomp
```

- A fresh CMake/Ninja output directory under port/build-check compiled and linked from the local source and previously lifted C. Build PATH contained Windows and PowerShell only before adding local tools. The build redirected LocalAppData. No reparse points were found in the game, generated code, toolkit or toolchain trees. Neither build.ninja nor CMakeCache.txt referenced the release folders. Imported libraries were Windows components. The original installation remained on disk throughout. This verifies independent operation with the workspace's own game_files, without claiming that the EXE alone is portable.
- The committed build helper repeats this procedure. Its incremental run reused all lift stages and Ninja reported no work. The build-check EXE has a different hash from the earlier build-mingw output. Binary reproducibility across build directories has not been established.
- A 35-second test with a clean profile and Windows-only runtime PATH passed D3D11 startup, responsiveness and exit checks. XAudio2 initialized. CPU and GPU checks agreed on 2,663 vertices across 18 batches. The dump contained 77 2D and 65 3D textures. All 142 index entries parsed with matching PNG files.
- The runtime probe uses -Build build-check -SmokeSeconds 15 -ProbeIndex followed by the path to a local dump's index.txt. It uses the first fingerprint, so choose a dump captured from startup. Two disposable mods provide blank 4x4 PNGs. The log confirmed Bravo loaded over Alpha. The first assertion expected a bare mod name and failed. The corrected assertion checks the relative paths printed in the log. A fresh 15-second end-to-end retest passed and exited with code 0.
- An interactive 60 Hz session launched with normal audio, the launcher's audio timing defaults, mods off and saves under private/dev/saves. The window responded and later closed. No .sav was observed. Await user feedback on gameplay, controller, audio and replays. Confirm a completed save survives a second launch with the same profile before closing P0.2.

### Offline utilities

Open [Mod Studio](port/tools/modkit/studio.html) in Chrome or Edge. Keep inspect.js and studio.js beside it. No server or installation is required. Both views use local file selection. Reloading clears the session.

1. **Textures** - Choose a texture_dump folder directly. Capture with Ctrl+F9 under private/dev or use the smoke command above. Search by fingerprint, dimensions and format, filter 2D/3D, and open a card for a preview, mip count, first frame and suggested PNG path. Select the folder again to refresh. A fingerprint can occur on multiple surfaces.
2. **Roster** - Select game_files/database/xdbplyr.adf. Search by string or slot. Open a row for record and string offsets plus all 101 unsigned 16-bit words. The inspector never writes ADF files. Numeric words may combine into wider fields or bitfields.
3. **Validation** - Three Node tests passed with synthetic inputs, including malformed references and incomplete data. A headless Chrome test with synthetic files passed slot details, pagination, scene filtering, PNG decoding and path display. The real roster parsed into 240 records and 720 strings. These checks cover parsing and UI behavior, not visual correctness in a match.

### Investigation and next experiments

- The observed player layout starts at byte 52 with a 202-byte stride. The first two little-endian 32-bit header values describe words per row and row count. The next three values agree on the string block start. Relative 16-bit offsets at +2, +4 and +58 resolve to string starts in every record. Word zero was unique across slots but its role is unconfirmed. Test byte-identical round trips and slot preservation before building any writer. Longer replacements may require rebuilding the entire string block and updating references.
- The first two numbered BIG archives had 4,520 unnamed entries including 3,131 ELF and 1,388 SHPX signatures. Signature counts cannot identify a specific player or garment. For jerseys and sneakers, capture the same player and camera twice with only one equipment change. Compare fingerprint sets, check shared materials, then test an original marker texture. Mesh and rig associations remain unknown.
- Twelve court archives contained 196 named entries, including 108 ELF and 78 SHPX signatures. All checked member ranges were in bounds. Start with one original floor texture in a disposable mod. Check selection, match, replay and disabled fallback before attempting geometry replacement. No model imports, custom court geometry, roster writes or gameplay changes have been attempted.

## Studio launcher and editing, 14 December 2026

Work started at `fafb5a2` on `dev/native-baseline`. This section supersedes the inspection-only limitations above for the desktop launcher. The earlier file-only viewer still works independently. All changes are in ModStudio.cmd, port/tools/modkit and this handoff. No upstream C, toolkit patches, timing, save format or game assets were changed.

### Using the launcher

1. Run the independent build above once. Double-click **ModStudio.cmd** in the checkout with Node 22 or newer on PATH. It starts a loopback-only service on an ephemeral port and opens your default browser. Keep the console open. Its URL contains a private session token. Ctrl+C stops the service.
2. Choose **Original 2003** for an unmodified 60 Hz run or **Modern NBA** for a separate customizable profile. Modern starts empty. It does not include a current roster, new uniforms or any licensed content. Select the desired profile each session. The launcher always starts in Original. Use one Studio instance at a time.
3. **Roster > Open profile roster** reads the standard game files plus any Studio overlay in the selected profile. Search by name, team or slot. In Modern, select a player, edit names, change an eligible jersey number or swap with a different standard team. The separate file picker opens a read-only inspection copy. Check conflicts before playing because another mod may take priority over Studio.
4. **Player materials & courts > Index archives** scans local BIG archives. Filter by material, file, fingerprint or ELF hints. Click a texture to preview a replacement. For the original preview, launch with Capture textures enabled or toggle Ctrl+F9, then select that profile's texture_dump folder under Textures. A matching capture is required to see the original pixels. Select your own PNG and install in Modern. Restart to apply. PNG uploads are limited to 16 MiB and 8192 pixels per side. A shared fingerprint changes all its uses.
5. **Backups & mod conflicts** shows the active folder order and potential collisions. A manual backup saves the selected profile's mods and saves together. Studio also snapshots them before every edit or restore. Choose a timestamp to roll back. Snapshots are full local copies with no automatic pruning. Allow space for the entire profile. Close the game before changes and refresh after exit. Keep backups private.

Each profile uses private/studio/{original,modern}/data/{mods,saves}, with sibling backups, logs and texture_dump directories. Drop independently authored packs in a folder under Modern's data/mods. Reserve the Studio folder for the editor. Upstream load_order.txt rules still apply. The scanner checks duplicate relative paths, texture IDs, numbered xf entries and whole-file versus member overlap. It cannot prove equivalent named and numeric entries, loadability, runtime compatibility or gameplay conflicts. Review session.log locally for actual winners. Archived profiles include no logs or screenshots. If interrupted between directory renames, preserve both directories and recover the prior data folder from backups before relaunching.

### What the data establishes

- xdbteam.adf has 49 records at byte 30, 22 bytes each. The five little-endian words at +6 through +14 are player slots with 65535 for empty. The first 29 records cover each of slots 0–144 once and agree with the player's word at +6. Other lists have exceptions. Trades update both tables, keep player slots stable and leave special lists unchanged. This does not migrate existing custom teams.
- The first two name offsets at +2 and +4 resolve to family and given names in standard records. Names use printable ASCII within the existing byte allocation. The third string stays untouched. The writer validates table consistency before and after and rejects stale edits. Slot +10 matched ten reference jersey numbers. The observed standard range is 0–77 and all 29 teams had unique numbers. The editor rejects duplicates. The two apparent height words at +16 and +20 matched ten reference heights in inches and remain read-only.
- Eleven words at +32 through +52 vary within 0–99 and some distributions change considerably with position. This is insufficient to name them or assert that they represent eleven independent skills. The editor shows their offsets, values and observed ranges without writing them. Next, trace the player setup code and compare one field at a time against the on-screen skill display on a disposable profile.
- archive.js indexes BIGF member bounds and SHPX image directories, reproducing the renderer's level-zero DXT3 hash for block-aligned type 97 entries. All 50 DXT3 fingerprints in the first 142-image capture matched local archive entries. The index found 6,880 candidate images and 3,309 ELF members across four numbered and twelve court archives. Some images share a fingerprint.
- The first 725 members of xf000002 form 145 groups of three ELF objects and two texture sets. All pairs shared head, body and shoe fingerprints and differed in jersey fingerprint. The slot-times-five player association is a hypothesis. Use the candidate group in the player dialog after indexing. A head texture is not a face mesh. String hits inside ELF files do not prove mesh purpose, rigging or material bindings.
- Court archives include named ELF and SHPX entries. The cort material matched a rendered floor. This supports surface replacement. Vertex layouts, indices, collision surfaces and geometry import remain open. No model writer is provided.

### Validation

Run `node --test port/tools/modkit/inspect.test.js port/tools/modkit/profiles.test.js` for synthetic tests. The private integration command is `node port/tools/modkit/playcheck.js <startup-index.txt> <synthetic-4x4.png>`. Supply an index from a capture enabled at launch, and a disposable blank PNG. This starts three muted game windows sequentially, uses throwaway profiles, and closes only its own processes. Do not use test overlays in a playing profile.

- Seven synthetic tests passed. These include no-op byte equality, reversible edits, duplicate-number and bad-reference rejection, separate save trees, restore and conflict order. A headless Chrome integration run on a private copy passed roster selection, name and number edits, a trade, group display, court lookup, PNG preview, installation and rollback. An API request without the session key was rejected. The first UI run discovered an unrelated installed game was blocking edits. The guard now checks the full development executable path.
- The final native check passed a 40-second Modern run followed by 12 seconds each in restored Modern and Original. The engine logged both modified ADF files, the winning PNG in a deliberate collision, and replacements matching head, jers, shoe, body and cort. The restored roster hash matched its original pair and the Original run logged all mods disabled. Each window responded and returned exit 0. The harness uses the launcher's Profile.launch method directly.
- These checks establish file selection and renderer use. They do not confirm the displayed name, number, team, artwork alignment, controller feel, live save reload or a full match. Check those manually before treating a custom roster as production-ready. The custom profile is empty until populated. No real-world current roster is shipped.

## Phase 2 Studio, 14 December 2026

Resumed from c695baa with the archive and server work in progress. The earlier push completed at c695baa. The private result file recorded a stock control and all eleven rating-column loading trials. See [Phase 2 research](docs/PHASE2.md) for field offsets, measured ranges, appearance tests, ELF stream layouts and the failed expansion probe.

Run ModStudio.cmd. The desktop now has Players, Teams, Courts, Textures, Models, Mod Manager and Game Launcher views. Original starts with mods disabled. Sandbox keeps independent saves, overlays and backups. In Sandbox, Players exposes a single-field trial control and stock body and shoe previews. Models displays local geometry candidates and an OBJ workbench. Courts links each surface and model to its originating archive. The static file viewer remains available without a local server.

Teams accepts local JSON plans for Modern or Sandbox. Each change uses the same validation as the player editor. All changes are computed before one backup and publication. Example using synthetic inputs:

```json
{"changes":[{"slot":0,"names":["A","Z"]},{"slot":5,"number":77}]}
```

Choose the file, review the slots and click Apply roster plan. The existing name budgets and jersey-number constraints apply. Team swaps refer to player slots. The Modern profile starts empty.

Verification used 14 synthetic tests, a headless Chrome end-to-end test, 12 rating runs, three appearance runs and two capacity probes. The browser exercised an orbit/UV viewer entry, back-and-forth navigation, a sandbox appearance write, a single-word trial, roster import, court lookup, PNG installation and restore. The 241-player experiment crashed in its disposable process. Meaningful skill outcomes, player-level visual appearance, geometry import and full-match save/reload remain open.

Run `node --test port/tools/modkit/*.test.js`. For the private browser, rating and native checks, use Node with browser-check.cjs, trials.js, sandbox-check.js or capacity-check.js under port/tools/modkit. The browser harness creates a separate local copy. Native tests open muted game windows. Run capacity-check.js with xdbteam.adf to select the team case separately.

The reviewed work covers archive.js, server.js, the roster and profile modules, viewer and appearance modules, desktop navigation, tests, docs and Git exclusions. The audit search found no published Gamebreaker findings in accessible ChatGPT Spaces, Google Drive results or the fork's GitHub issues and audit branches. A direct audit link would allow further review.
