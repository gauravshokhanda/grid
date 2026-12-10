# ER diagram

```mermaid
erDiagram
  OFFICE ||--o{ USER : assigns
  USER ||--o{ USER : manages
  USER ||--o{ LEAD : owns
  USER ||--o{ AUDIT_EVENT : performs
```

This covers only the current schema foundation.
