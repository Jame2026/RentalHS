-- One row per file in object storage. The database decides who may open a
-- file; the key only keeps the bucket tidy.

CREATE TYPE "FileCategory" AS ENUM ('photo', 'document', 'data', 'audio', 'video');
CREATE TYPE "FileStatus" AS ENUM ('pending', 'ready', 'deleted');

CREATE TABLE "files" (
  "id"              UUID           NOT NULL,
  "key"             TEXT           NOT NULL,
  "public_key"      TEXT,
  "original_name"   TEXT,
  "category"        "FileCategory" NOT NULL,
  "mime_type"       TEXT           NOT NULL,
  "size_bytes"      INTEGER        NOT NULL,
  "status"          "FileStatus"   NOT NULL DEFAULT 'pending',
  "organization_id" TEXT,
  "uploaded_by"     TEXT,
  "created_at"      TIMESTAMP(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at"      TIMESTAMP(3),
  CONSTRAINT "files_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "files_size_positive" CHECK ("size_bytes" > 0),
  CONSTRAINT "files_key_private" CHECK ("key" LIKE 'private/%'),
  CONSTRAINT "files_public_key_public" CHECK ("public_key" LIKE 'public/%'),
  CONSTRAINT "files_deleted_at_matches" CHECK (("status" = 'deleted') = ("deleted_at" IS NOT NULL)),
  CONSTRAINT "files_organization_id_fkey" FOREIGN KEY ("organization_id")
    REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "files_uploaded_by_fkey" FOREIGN KEY ("uploaded_by")
    REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "files_key_key" ON "files"("key");
CREATE UNIQUE INDEX "files_public_key_key" ON "files"("public_key");
CREATE INDEX "files_organization_id_category_idx" ON "files"("organization_id", "category");
CREATE INDEX "files_uploaded_by_idx" ON "files"("uploaded_by");
CREATE INDEX "files_status_created_at_idx" ON "files"("status", "created_at");
