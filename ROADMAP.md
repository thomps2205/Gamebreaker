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

## Phase 2 checkpoints

- Seven single-player edits reproducibly changed the corresponding player-selection meter. Run matched on-court drills for the remaining four offsets (+34, +48, +50 and +52) and for the link between displayed meters and play. Begin with repeated stock attempts from one marked court location. Record the ball handler, lineup, shot distance, defender position, release frame and make or miss before comparing an edited run. Keep the observed meter mappings in docs/PHASE2.md.
- Validate each player appearance variant in selection, match and replay, including shared materials. Resolve accessories and nickname references separately.
- Establish triangle indices and stream semantics for one named court object. Compare an OBJ in Blender against a known court view before attempting an original replacement. Then identify collision geometry separately.
- Trace the 241-player divide-by-zero. Establish allocator bounds, save layout and UI enumeration before adding a thirtieth NBA team. A 50th team-table record reached a court.
- Verify manual gameplay and save reload for an edited Modern roster. Profiles, paired team swaps, batch imports and restoration already have automated checks.
