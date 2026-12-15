# Phase 2 research on the USA Xbox build

All observations refer to the pinned retail executable in docs/BUILDING.md. The research tools read locally supplied files. Use the Sandbox profile for experiments.

## Ratings

Offsets are bytes from the start of one 202-byte player record. Each candidate is a little-endian unsigned 16-bit word. The following ranges describe the 240 stock records. trials.js made a stock control overlay, then assigned the minimum of **one column at a time** to every record. Every run used a fresh profile, 60 Hz, a muted 38-second demo and the same native executable. In all twelve runs the engine read the roster overlay, accessed a court archive, passed its GPU comparison, responded to close and exited successfully.

The following measurements come from a separate, single-player experiment on slot 100 in the native pickup-game player selector.

| Record offset | Stock range across 240 slots | Slot 100 stock → treatment | Observed player-selection effect |
| --- | --- | --- | --- |
| +32 | 30–99 | 90 → 30 | Shots fell from 5 segments to 1 |
| +34 | 1–90 | 80 → 1 and 80 → 90 | All seven meters stayed at stock |
| +36 | 0–99 | 65 → 0 | Dunks fell from 4 segments to 0 |
| +38 | 5–99 | 25 → 99 | Rebounds rose from 2 segments to 5 |
| +40 | 5–90 | 55 → 5 | Power fell from 3 segments to 1 |
| +42 | 5–99 | 21 → 99 | Blocks rose from 2 segments to 5 |
| +44 | 0–99 | 90 → 0 | Steals fell from 5 segments to 0 |
| +46 | 0–99 | 90 → 0 | Handles fell from 5 segments to 0 |
| +48 | 30–99 | 90 → 30 and 90 → 99 | All seven meters stayed at stock |
| +50 | 0–99 | 90 → 0 and 90 → 99 | All seven meters stayed at stock |
| +52 | 0–99 | 90 → 0 and 90 → 99 | All seven meters stayed at stock |

Each changed meter reproduced in two independently launched Sandbox processes. In those fourteen runs the six other meters and all seven meters of the adjacent, unedited teammate matched the stock control. A zero means the game drew the label with zero filled segments. A stable five-segment meter cannot resolve changes within one display interval.

Demo team selection varies. Those trials established successful loading and rendering. The single-player study below uses a fixed selection and a visible outcome.

### Reproducing a single-player comparison

From the checkout on the private Windows host, run `node port/tools/modkit/rating-study.js`. To repeat selected offsets with fresh controls, append their decimal byte offsets, for example `node port/tools/modkit/rating-study.js 32 34`. The test uses the existing development executable, the English pickup-game menus, Windows OCR, the default keyboard mapping (K confirms) and a 1280 × 960 render target. It posts input only to the window of the process it launches.

Each launch gets a new private save and mod directory. The first control disables mods. The second loads a byte-identical player table through the Sandbox overlay. A treatment changes one little-endian word on standard-team slot 100. The harness compares both complete tables against the expected bytes before launch and checks the native log for the expected mod state after exit.

On the player-selection screen, the harness measures all seven five-segment home meters, selects an unedited teammate, and returns to the target. The stock capture establishes the label positions using OCR. Later captures must match the pixel mask of each label. The game displays the player's given name first. The opposing CPU cycles through players on this screen, so the teammate is the within-run control. Private captures and per-run measurements stay under `private/rating-study-*`.

The first treatment uses the observed endpoint farthest from the player's stock value. If all seven meters stay at baseline, the harness tries the other endpoint when it differs from stock. A changed meter must repeat in a fresh game process. A final mods-off run checks for drift. These measurements describe the selection display. On-court probabilities, timing and animations require separate drills.

## Appearance

Both material sets of each of the 145 standard slots have matching body and shoe image IDs. Across these slots +68 has a one-to-one association with six body texture IDs and +76 with thirteen sneaker IDs. Application uses both complete image payloads, preserving compatible SHPX headers and all other images in each member. All 1,740 body and 3,770 shoe source/destination combinations passed layout checks. Native tests changing one column for all standard players drew two body variants and four shoe variants, respectively. Neither capture included the chosen variant. The combined roster and member overlay mounted both edited entries in the actual game. Visual confirmation on the intended player remains pending.

The two height values at +16/+20 agree for every standard player. The apparent weight values at +18/+22 also agree across all 145 and range from 165 to 338. Body texture association alone establishes neither physical body shape nor a skin-tone scale. The alias database has 48 records of three words, including a name-block reference. Its player linkage, accessories, animation assignment and physical effect of weight remain open.

## Model format and exchange

The scanner checked 3,309 ELF entries in BIG archives and six loose animation objects. The objects carry ELF32 little-endian relocatable MIPS headers. Four archive members have section tables outside their declared member bounds and show an error in the viewer. The remaining archive objects expose data, string and symbol sections. Many have relocations against the data section. Skin and animation-buffer symbol references occur together in 1,593 archive objects. Skeleton and bone references occur in 26. These references identify investigation targets. Bone hierarchy, weights, material binding and keyframe layout still require decoding.

Vertex-buffer descriptors supply an offset, byte length and element stride. The scanner found 6,336 stride-12 float streams across the archive objects and 6,302 adjacent stride-8 streams with equal element counts. The 12-byte triples and paired floats are displayed as candidate points and UVs. The 435 objects in the 145 player groups expose morph metadata. Their 2,709 type 0xc000 chunks carry 12 bytes per element and 2,271 type 0x8000 chunks carry 8. Morph values may be deltas.

Models supports orbit, three orthographic projections, UV plots and private OBJ export. The importer accepts local OBJ positions, UVs, polygon indices and relative indices. Imported polygons render as a wireframe. Game-derived exports contain points and UV values. Triangle connectivity and UV-to-face indices remain unknown. The synthetic OBJ round trip was tested in Node. Opening the output in Blender and importing replacement geometry into the game remain pending. Keep derived exports private. Independently authored geometry can be inspected without modifying a game archive.

## Courts and capacity

Courts lists each local court, its indexed DXT3 surfaces and ELF members. The preview reads compressed pixels using validated archive descriptors. Fingerprint replacements can affect several courts or players. A previous native test loaded a replacement for the court-floor fingerprint. Collision and environment object placement require separate mappings.

The native capacity probe duplicates one existing record, gives it a new ID, updates the count and three string block pointers, and retains the original strings. The 241-player probe loaded, accessed a court and crashed with a divide-by-zero error. Its cause remains unresolved. A separate 50-team-record probe loaded and reached a court. The additional row was an unreferenced special list. A selectable thirtieth NBA team, new menu entry, persistence and expanded player allocation are all unverified. Production roster editing uses the existing 240 slots and 29 standard teams.
