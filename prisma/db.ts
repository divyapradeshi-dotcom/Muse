import postgres from "@prisma/orm-postgres/runtime";
import { contractFromJson } from "@prisma/orm-postgres/static";
import type { Contract } from "./contract.d";
import contractJson from "./contract.json" with { type: "json" };

export const contract = contractFromJson<Contract>(contractJson);

function createDb() {
  return postgres({
    contract,
    url: process.env["DATABASE_URL"]!,
  });
}

const globalForPrisma = globalThis as unknown as {
  __admuseDb?: ReturnType<typeof createDb>;
  __admuseDbHash?: string;
};

const contractHash =
  (contractJson as { profileHash?: string }).profileHash ?? "";

export const db =
  globalForPrisma.__admuseDb && globalForPrisma.__admuseDbHash === contractHash
    ? globalForPrisma.__admuseDb
    : createDb();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.__admuseDb = db;
  globalForPrisma.__admuseDbHash = contractHash;
}
