/// <reference path="../pb_data/types.d.ts" />

// The whole schema, for an empty database.
//
// Only creates collections that don't exist yet, and never changes or deletes one
// that does, so it is safe to run against a database restored from an older
// deployment. It replaces the auto-generated migrations now in
// pb_migrations_archive, which started by deleting collections that no migration
// had created.
migrate((app) => {
  const verifiedUser = "@request.auth.id != '' && @request.auth.verified = true"

  const collections = [
    {
      name: "shelf",
      fields: [
        { name: "title", type: "text", required: true },
        { name: "author", type: "text" },
        { name: "coverImage", type: "text" },
        { name: "genres", type: "json" },
        { name: "rating", type: "number" },
        { name: "chapters", type: "json" },
        { name: "sizeOnDisk", type: "text" },
        { name: "lastUpdated", type: "text" },
        { name: "origin", type: "select", values: ["KR", "JP", "CN", "TW"] },
      ],
    },
    {
      name: "chapterDownloads",
      fields: [
        { name: "mangaId", type: "text", required: true },
        { name: "chapterNum", type: "number" },
        { name: "episodeTitle", type: "text" },
        { name: "images", type: "file", maxSelect: 999, maxSize: 104857600 },
        { name: "sizeBytes", type: "number" },
        { name: "downloadedAt", type: "number" },
      ],
      indexes: [
        "CREATE INDEX idx_chapterDownloads_mangaId ON chapterDownloads (mangaId)",
      ],
    },
    {
      name: "readingHistory",
      fields: [
        { name: "userId", type: "text", required: true },
        { name: "mangaId", type: "text", required: true },
        { name: "chapterNum", type: "number", required: true },
        { name: "pageIndex", type: "number" },
        { name: "totalPages", type: "number" },
        { name: "mangaTitle", type: "text" },
        { name: "coverImage", type: "text" },
        { name: "completed", type: "bool" },
        { name: "completedAt", type: "text" },
        { name: "created", type: "autodate", onCreate: true, onUpdate: false },
        { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
      ],
      indexes: [
        "CREATE UNIQUE INDEX idx_readingHistory_user_manga_chapter ON readingHistory (userId, mangaId, chapterNum)",
        "CREATE INDEX idx_readingHistory_userId ON readingHistory (userId)",
      ],
    },
    {
      name: "chapterCache",
      fields: [
        { name: "sourceId", type: "text", required: true },
        { name: "seriesId", type: "text", required: true },
        { name: "chapters", type: "json", required: true },
        { name: "cachedAt", type: "number", required: true },
      ],
      indexes: [
        "CREATE UNIQUE INDEX idx_chapterCache_source ON chapterCache (sourceId, seriesId)",
      ],
    },
  ]

  const existing = app.findAllCollections().map((c) => c.name.toLowerCase())

  for (const collection of collections) {
    if (existing.includes(collection.name.toLowerCase())) continue

    app.save(new Collection({
      type: "base",
      listRule: verifiedUser,
      viewRule: verifiedUser,
      createRule: verifiedUser,
      updateRule: verifiedUser,
      deleteRule: verifiedUser,
      ...collection,
    }))
  }
}, () => {
  // Deliberately empty: reverting must not delete collections that may hold data.
})
