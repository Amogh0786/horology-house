# Repositories Layer

Database access (Prisma queries and transactions) lives exclusively here.

- Uses `prisma` from `@/lib/db`.
- Never use raw SQL string interpolation — use Prisma query builders or parameterized tagged templates (``prisma.$queryRaw`...` ``).
- Must not contain HTTP or UI concerns.
