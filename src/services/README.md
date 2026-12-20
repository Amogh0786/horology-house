# Services Layer

Business logic lives here: pricing, tax, shipping, inventory locking, payment state transitions, and health orchestration.

- May import from `src/repositories/`, `src/validators/`, and `src/lib/`.
- Must not import from `src/app/`.
