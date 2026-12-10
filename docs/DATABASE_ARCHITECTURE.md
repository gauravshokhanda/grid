# Database architecture

`backend/prisma/schema.prisma` is a MySQL 8 compatible foundation with Office, User, Permission, Lead and AuditEvent models. It is not the complete Phase 1 schema. Database creation, introspection and migrations await verification of local server, credentials and target. Use InnoDB and utf8mb4; never reset or apply data-loss operations.
