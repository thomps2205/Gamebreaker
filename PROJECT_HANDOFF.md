# Gamebreaker project handoff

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
