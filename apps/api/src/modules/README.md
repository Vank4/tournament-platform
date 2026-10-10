# Business Modules

Mỗi module được mở rộng theo template khi vertical slice cần:

```text
<module>/
├── domain/{entities,value-objects,events,repositories}/
├── application/{commands,queries,handlers,ports}/
├── infrastructure/{persistence,adapters}/
└── presentation/{controllers,dto}/
```

Không import table/repository nội bộ của module khác.

