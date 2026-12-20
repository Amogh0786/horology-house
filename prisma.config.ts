import "dotenv/config";
import { defineConfig } from "prisma/config";

// Offline CLI commands (e.g. `prisma generate` during postinstall) do not connect to PostgreSQL.
// Runtime code (`src/lib/env.ts`) and `prisma/seed.ts` still strictly require a real DATABASE_URL.
const databaseUrl =
  process.env.DATABASE_URL?.trim() ||
  "postgresql://placeholder:placeholder@localhost:5432/horology?schema=public";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: databaseUrl,
  },
});
