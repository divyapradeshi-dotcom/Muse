#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/e441e0202d4d8c32003099feb9b176ed1cb42681eb16e63cda59ff17511ecec5/contract';
import endContract from '../../snapshots/e441e0202d4d8c32003099feb9b176ed1cb42681eb16e63cda59ff17511ecec5/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/f56e49f2f18ef079ad28217bf748a86237399bfc65da48b8d8a804c573b57cb9/contract';
import startContract from '../../snapshots/f56e49f2f18ef079ad28217bf748a86237399bfc65da48b8d8a804c573b57cb9/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'Chat',
        column: col('organizationId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.createIndex({
        schema: 'public',
        table: 'Chat',
        index: 'Chat_organizationId_updatedAt_idx_483b8cea',
        columns: ['organizationId', 'updatedAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Chat',
        index: 'Chat_userId_organizationId_updatedAt_idx_83606f13',
        columns: ['userId', 'organizationId', 'updatedAt'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
