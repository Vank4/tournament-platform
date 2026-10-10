# Cross-Application Tests

- `e2e/`: end-to-end golden and failure paths across deployables.
- `integration/`: database/infrastructure/module integration.
- `contract/`: OpenAPI, Event Registry and generated-client compatibility.
- `failure/`: race, retry, idempotency and dependency-outage scenarios.

Unit/component tests remain near their owning app/package when appropriate.

