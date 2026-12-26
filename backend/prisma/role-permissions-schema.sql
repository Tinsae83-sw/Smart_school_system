CREATE TABLE IF NOT EXISTS "role_permissions" (
  "role" "UserRole" NOT NULL,
  "permission" VARCHAR(100) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("role", "permission")
);

CREATE INDEX IF NOT EXISTS "role_permissions_permission_role_idx"
  ON "role_permissions" ("permission", "role");
