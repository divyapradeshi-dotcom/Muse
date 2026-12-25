#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/2250110c2f6d21d1db05cc09cd7cd29d9573c192f72acc0e4b96f39e9d35979a/contract';
import startContract from '../../snapshots/2250110c2f6d21d1db05cc09cd7cd29d9573c192f72acc0e4b96f39e9d35979a/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/f56e49f2f18ef079ad28217bf748a86237399bfc65da48b8d8a804c573b57cb9/contract';
import endContract from '../../snapshots/f56e49f2f18ef079ad28217bf748a86237399bfc65da48b8d8a804c573b57cb9/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropIndex({
        schema: 'public',
        table: 'Generation',
        index: 'generation_one_live_job_per_asset_action_57bd3a17',
      }),
      this.addColumn({
        schema: 'public',
        table: 'Generation',
        column: col('providerTaskId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Generation',
        column: col('variationIndex', 'int4', {
          notNull: true,
          default: lit(0),
          codecRef: { codecId: 'pg/int4@1' },
        }),
      }),
      this.createIndex({
        schema: 'public',
        table: 'Generation',
        index: 'generation_one_live_job_per_asset_action_slot_9f77d63b',
        columns: ['sourceAssetId', 'action', 'variationIndex'],
        extras: { where: sql`status IN ('queued', 'running')`, unique: true },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
