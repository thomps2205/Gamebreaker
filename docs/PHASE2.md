# Phase 2 research on the USA Xbox build

All observations refer to the pinned retail executable in docs/BUILDING.md. The research tools read locally supplied files. Use the Sandbox profile for experiments.

## Ratings

Offsets are bytes from the start of one 202-byte player record. Each candidate is a little-endian unsigned 16-bit word. The following ranges describe the 240 stock records. trials.js made a stock control overlay, then assigned the minimum of **one column at a time** to every record. Every run used a fresh profile, 60 Hz, a muted 38-second demo and the same native executable. In all twelve runs the engine read the roster overlay, accessed a court archive, passed its GPU comparison, responded to close and exited successfully.

| Byte offset | Observed minimum | Observed maximum | Verified skill or gameplay effect |
| --- | ---: | ---: | --- |
| +32 | 30 | 99 | Open |
| +34 | 1 | 90 | Open |
| +36 | 0 | 99 | Open |
| +38 | 5 | 99 | Open |
| +40 | 5 | 90 | Open |
| +42 | 5 | 99 | Open |
| +44 | 0 | 99 | Open |
| +46 | 0 | 99 | Open |
| +48 | 30 | 99 | Open |
| +50 | 0 | 99 | Open |
| +52 | 0 | 99 | Open |

Demo team selection varies. These trials measured successful loading and rendering. To test a skill, use Players in Sandbox, open one player's possible ratings, change a single word, and repeat a drill using the same team, opponent, distance, input timing, and baseline save. Record the UI bar, attempts, outcome and elapsed frames at each endpoint. Restore the pre-trial backup and repeat before assigning a label. Trace the corresponding runtime read to distinguish direct and derived ratings.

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
