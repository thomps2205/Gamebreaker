# Gamebreaker development roadmap

Keep a mods-off reference build for every milestone. Preserve stock timing, controls and save compatibility by default. Each row has a completion test.

| Priority | Work | Completion test |
| --- | --- | --- |
| P0.1 | Establish a private native build and repeatable smoke test | Fresh lift and link, responsive D3D11 window, clean exit, second cached build, no game output in Git |
| P0.2 | Verify gameplay at 60 Hz before major changes | Compare with v0.2.0 on the same PC. Complete a pickup game, exercise tricks, Gamebreaker, replay, pause, audio, keyboard and controller. Save, restart and reload a disposable profile. Record crashes, frame pacing and unresolved calls |
| P1.1 | Test mod precedence and rollback | Use original synthetic assets. Test two competing texture replacements, a loose file, an archive entry, disabled mods and malformed input. Confirm log winners and unchanged disc hashes |
| P1.2 | Build a local texture browser and content index | Link dump metadata to scenes. Identify a court surface, jersey and shoe independently. Flag shared fingerprints. Validate PNG and DDS mip chains, alpha, memory use and removal |
| P1.3 | Make a read-only roster inspector, then a validated writer | Map records, strings, team references and slots. Prove a byte-identical no-op round trip. Test one reversible edit, invalid offsets, changed name length and save isolation |
| P2.1 | Map courts, player meshes and apparel | Resolve archive indices to player, material, skeleton and variant locally. Validate one original replacement at a time in selection, match and replay, with stock fallback |
| P2.2 | Add mod profiles and diagnostics | Preview conflicts and dependencies, pin profile to saves, recover from missing packs and verify an unmodified launch after removal |
| P3.1 | Characterize animation and physics | Capture local timing metrics for shot release, jump, ball flight, collisions, steals, dunks and blends. Compare 60 and experimental 120 Hz, including known toss and fade discrepancies |
| P3.2 | Prototype optional gameplay tuning | Add one bounded, versioned setting through a manual wrapper. Default off must reproduce the baseline. Test replay, scoring, AI and reset before expanding |
| P4 | Release engineering | Test clean setup and upgrade with a separate profile, audit licenses and distribution contents, document rollback. Publish only approved code and independently authored assets |

Run synthetic tests on code-only machines. Keep all tests requiring a disc on a private Windows host. Prioritize regressions in saves, game speed and input over cosmetic features.
