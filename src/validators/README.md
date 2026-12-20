# Validators Layer

Zod validation schemas live here.

- Use `.strict()` (or `z.strictObject()`) on every request/action schema to reject unknown fields.
- Validate inputs at every API route, Server Action, and boundary before calling `src/services/`.
