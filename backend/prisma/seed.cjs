require("dotenv").config({
  path: require("node:path").resolve(__dirname, "../.env"),
});
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const bcrypt = require("bcryptjs");
const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();
const dataDir = path.join(__dirname, "seed-data");
const read = (name) =>
  JSON.parse(fs.readFileSync(path.join(dataDir, name), "utf8"));
const stableId = (scope, key) =>
  createHash("sha256")
    .update(`${scope}:${String(key).toLowerCase()}`)
    .digest("hex")
    .slice(0, 24);
const numeric = (value) => {
  if (value == null || value === "") return null;
  const parsed = Number(String(value).replace(/[₹,%\s,]/g, ""));
  return Number.isFinite(parsed) ? parsed : null;
};
const enumKey = (value) =>
  String(value || "OTHER")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_|_$/g, "");

async function seed() {
  const plantTypes = read("plant-types.json");
  const equipment = read("equipment.json");
  const fuels = read("fuels.json");
  const scoring = read("scoring-parameters.json");
  const cadence = read("follow-up-cadence.json");
  const seedAdminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const seedAdminPassword = process.env.SEED_ADMIN_PASSWORD;
  const resetExistingAdminPassword = process.env.SEED_ADMIN_RESET_PASSWORD === 'true';
  if (Boolean(seedAdminEmail) !== Boolean(seedAdminPassword)) {
    throw new Error(
      "Set both SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD, or leave both unset.",
    );
  }

  const seedStats = await prisma.$transaction(
    async (tx) => {
      for (const [key, name] of [
        ["ADMIN", "Admin"],
        ["MANAGER", "Manager"],
        ["MEMBER", "Member"],
      ]) {
        await tx.role.upsert({
          where: { key },
          create: { id: stableId("role", key), key, name, isSystem: true },
          update: {},
        });
      }

      // Dashboard is in the signed Phase 1 scope for every standard role.
      // Members and Managers receive view access; data scope is enforced by DashboardService.
      const dashboardPermission = await tx.permission.upsert({
        where: { pageKey: 'DASHBOARD' },
        create: {
          id: stableId('permission', 'DASHBOARD'),
          pageKey: 'DASHBOARD',
          name: 'Dashboard',
          description: 'View role-scoped Dashboard summaries.',
        },
        update: {},
        select: { id: true },
      });
      for (const roleKey of ['MANAGER', 'MEMBER']) {
        const role = await tx.role.findUniqueOrThrow({ where: { key: roleKey }, select: { id: true } });
        await tx.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: role.id, permissionId: dashboardPermission.id } },
          create: {
            id: stableId('role-permission', `${roleKey}:DASHBOARD`),
            roleId: role.id,
            permissionId: dashboardPermission.id,
            accessLevel: 1,
          },
          update: {},
        });
      }

      // Trash access is needed for standard roles to restore records they
      // removed. Record ownership is checked by TrashService; this grants no
      // organization-wide visibility or permanent-delete capability.
      const trashPermission = await tx.permission.upsert({
        where: { pageKey: 'TRASH' },
        create: {
          id: stableId('permission', 'TRASH'),
          pageKey: 'TRASH',
          name: 'Trash',
          description: 'Restore records within the caller’s permitted Trash scope.',
        },
        update: {},
        select: { id: true },
      });
      for (const roleKey of ['MANAGER', 'MEMBER']) {
        const role = await tx.role.findUniqueOrThrow({ where: { key: roleKey }, select: { id: true } });
        await tx.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: role.id, permissionId: trashPermission.id } },
          create: {
            id: stableId('role-permission', `${roleKey}:TRASH`),
            roleId: role.id,
            permissionId: trashPermission.id,
            accessLevel: 1,
          },
          update: {},
        });
      }

      const equipmentIds = new Map();
      for (const item of equipment) {
        const id = stableId("equipment", item.name);
        equipmentIds.set(item.name, id);
        await tx.equipment.upsert({
          where: { name: item.name },
          create: {
            id,
            name: item.name,
            category: item.category || null,
            typicalCurrentFuel: item.typicalCurrentFuel || null,
            gasSideChange: item.gasSideChange || null,
            active: !item.isOther,
          },
          update: {},
        });
      }

      const plantIds = new Map();
      for (const item of plantTypes) {
        const id = stableId("plant", item.name);
        plantIds.set(item.name, id);
        await tx.plantType.upsert({
          where: { name: item.name },
          create: {
            id,
            name: item.name,
            extended: item.kind === "extended",
            enabled: item.enabledByDefault,
          },
          update: {},
        });
      }
      for (const plant of plantTypes) {
        const plantTypeId = plantIds.get(plant.name);
        for (
          let sortOrder = 0;
          sortOrder < plant.equipment.length;
          sortOrder += 1
        ) {
          const name = plant.equipment[sortOrder];
          let equipmentId = equipmentIds.get(name);
          if (!equipmentId) {
            equipmentId = stableId("equipment", name);
            equipmentIds.set(name, equipmentId);
            await tx.equipment.upsert({
              where: { name },
              create: { id: equipmentId, name },
              update: {},
            });
          }
          await tx.plantEquipmentMapping.upsert({
            where: { plantTypeId_equipmentId: { plantTypeId, equipmentId } },
            create: {
              id: stableId("plant-equipment", `${plant.name}:${name}`),
              plantTypeId,
              equipmentId,
              sortOrder,
            },
            update: {},
          });
        }
      }

      for (const item of fuels) {
        const groupName = enumKey(item.group);
        const group =
          groupName === "ELECTRIC"
            ? "ELECTRICITY"
            : ["LIQUID", "SOLID", "GASEOUS"].includes(groupName)
              ? groupName
              : "OTHER";
        const name = item.name;
        const kgLpgPerUnit = numeric(item.kgLpgPerUnit);
        await tx.fuel.upsert({
          where: { name },
          create: {
            id: stableId("fuel", name),
            name,
            group,
            unit: item.unit,
            description: item.description || null,
            estimated: kgLpgPerUnit !== null,
            ncvKcalPerUnit: numeric(item.ncvKcalPerKg),
            density: numeric(item.density),
            combustionEfficiency:
              numeric(item.combustionEfficiency) == null
                ? null
                : numeric(item.combustionEfficiency) / 100,
            kgLpgPerUnit,
            co2KgPerUnit: numeric(item.co2KgPerUnit),
            active: true,
          },
          update: {},
        });
      }

      for (let index = 0; index < scoring.length; index += 1) {
        const item = scoring[index];
        const factorKey = enumKey(item.factor);
        await tx.scoringParameter.upsert({
          where: { leadType_factorKey: { leadType: "INDUSTRIAL", factorKey } },
          create: {
            id: stableId("score", factorKey),
            leadType: "INDUSTRIAL",
            factorKey,
            name: item.factor,
            maxPoints: Number(item.maximumPoints),
            rulesText: item.rule,
            sortOrder: index,
          },
          update: {},
        });
      }
      for (const item of cadence) {
        await tx.followUpParameter.upsert({
          where: {
            leadType_stage: { leadType: "INDUSTRIAL", stage: item.stage },
          },
          create: {
            id: stableId("followup", item.stage),
            leadType: "INDUSTRIAL",
            stage: item.stage,
            offsetDays: item.offsetDays,
          },
          update: {},
        });
        await tx.followUpParameter.upsert({
          where: {
            leadType_stage: { leadType: "RETAIL", stage: item.stage },
          },
          create: {
            id: stableId("followup-retail", item.stage),
            leadType: "RETAIL",
            stage: item.stage,
            offsetDays: item.offsetDays,
          },
          update: {},
        });
      }

      // ─── TEaaS industry types ──────────────────────────────────────────────
      const teaasIndustries = [
        'Pharma', 'Chemicals', 'Agrochemicals', 'Resins & adhesives', 'Soap & detergents',
        'Lubricants', 'Rubber', 'Plastics', 'Paper & board', 'Plywood & laminates',
        'Textiles', 'Spinning mills', 'Garment laundry', 'Leather', 'Printing & packaging',
        'Edible oil', 'Bitumen', 'Foam', 'Snacks / namkeen / noodles',
        'Food processing', 'Dairy', 'Beverages', 'Distillery', 'Sugar',
        'Seafood processing', 'Hotels & hospitals', 'Feed mills', 'Cold storage',
        'Laboratories', 'Captive steam supply', 'Cooling & HVAC',
        'Bakery & biscuits', 'Agro processing', 'Cashew processing', 'Tobacco',
        'Ceramics & tiles', 'Ready-mix concrete', 'Precast concrete',
        'Match / agarbatti / candles',
        'Powder coating', 'FRP & composites',
        'Hot-dip galvanizing', 'Electroplating', 'Auto components',
        'Asphalt / hot mix plant', 'Forging', 'Foundry', 'Steel re-rolling',
        'Aluminium processing', 'Glass', 'Cement', 'Wire drawing',
        'Steel pipes & tubes', 'Lead / zinc / battery', 'Refractory',
        'Enamel coating', 'Crematoria', 'Solvent recovery', 'DG-set exhaust heat',
        'Other',
      ];
      for (const name of teaasIndustries) {
        await tx.industryType.upsert({
          where: { name },
          create: { id: stableId('industry', name), name, active: true },
          update: {},
        });
      }

      // ─── TEAAS follow-up parameters ────────────────────────────────────────
      for (const item of cadence) {
        await tx.followUpParameter.upsert({
          where: {
            leadType_stage: { leadType: 'TEAAS', stage: item.stage },
          },
          create: {
            id: stableId('followup-teaas', item.stage),
            leadType: 'TEAAS',
            stage: item.stage,
            offsetDays: item.offsetDays,
          },
          update: {},
        });
      }

      if (seedAdminEmail && seedAdminPassword) {
        const existingAdmin = await tx.user.findUnique({
          where: { email: seedAdminEmail },
          select: { id: true },
        });
        if (seedAdminPassword.length < 8)
          throw new Error("SEED_ADMIN_PASSWORD must be at least 8 characters.");
        if (!existingAdmin) {
          const adminRole = await tx.role.findUniqueOrThrow({
            where: { key: "ADMIN" },
            select: { id: true },
          });
          await tx.user.create({
            data: {
              id: stableId("admin-user", seedAdminEmail),
              email: seedAdminEmail,
              phone: process.env.SEED_ADMIN_PHONE || null,
              displayName: "Grid V2 Admin",
              passwordHash: await bcrypt.hash(seedAdminPassword, 12),
              status: "ACTIVE",
              roleId: adminRole.id,
            },
          });
        } else if (resetExistingAdminPassword) {
          await tx.user.update({
            where: { id: existingAdmin.id },
            data: { passwordHash: await bcrypt.hash(seedAdminPassword, 12) },
          });
        }
      }
      return { equipmentNames: equipmentIds.size };
    },
    { timeout: 120000 },
  );
  console.log(
    `Processed roles (3), plant types (${plantTypes.length}), equipment names (${seedStats.equipmentNames}), fuels (${fuels.length}), scoring rules (${scoring.length}), and follow-up rules (${cadence.length}) using insert-only upserts.`,
  );
  if (seedAdminEmail && seedAdminPassword)
    console.log(resetExistingAdminPassword
      ? "Admin account was created or its password was reset from private seed settings."
      : "Admin seed configuration was supplied; an existing account was preserved if its email already exists.");
  else
    console.log(
      "Admin user creation skipped: set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in backend/.env.",
    );
  console.log(
    "Price basis values and Phase 2 catalog were intentionally not seeded.",
  );
}

seed()
  .catch((error) => {
    console.error(
      "Grid V2 seed failed. Check local DB configuration and target without sharing credentials.",
    );
    console.error(
      error instanceof Error ? error.message : "Unknown seed error",
    );
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
