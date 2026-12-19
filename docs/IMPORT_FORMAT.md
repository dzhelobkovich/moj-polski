# Material package v1
Root: schemaVersion: 1, words?: array, topics?: array. At least one array is required. Word fields: polish, russian, example, category (strings); optional folder, grammarNote, conjugation (six nonempty strings keyed ja, ty, on, my, wy, oni). Existing word pairs are skipped by default. Topic fields: id, title, group, rules [{title,content}], exercises [{id,type,question,fields:[{hint,answers:[string]}],explanation,tags:[string],translation?,options?}]. Use existing topic ID to append. Existing exercise IDs cannot be changed. See exported AI context for example. No progress is accepted for new cards. Archive and grouping are managed in the app.

Optional enrichment (off by default): exact normalized word pairs can fill empty example, grammarNote and conjugation fields; existing values, IDs and progress remain unchanged. Ambiguous matches are skipped. The JSON Schema describes the recommended AI output contract; runtime validation is separate. See examples/ for four valid packages.


## Named practice sets
A visible catalog topic can contain multiple independent source records. A new practice inside an existing catalog topic uses a new unique source `id`, a `catalogKey` matching the existing catalog topic ID (see the exported `catalog`), its exact `catalogTitle` and `catalogGroup`, and a `practiceName`. Keep `rules: []` for practice-only sources. Existing source IDs append to that practice without replacing content or progress.

Inside Grammar → topic → Practice → Add, the person can import a standard schemaVersion 1 file with topics or a smaller schemaVersion 1 file with exercises. Only exercises are imported into the selected practice, and exercise IDs must be unique within the resulting set. The global Materials importer still accepts the original words/topics format.
