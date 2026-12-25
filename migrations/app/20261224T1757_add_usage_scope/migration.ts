#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/1afe60ec1ec66fea9320534c771b721dab17c67d37e030308ef6de999138ae3e/contract';
import startContract from '../../snapshots/1afe60ec1ec66fea9320534c771b721dab17c67d37e030308ef6de999138ae3e/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/d3c692d3383bfbdfc3b98061af3dd690e37b3f5441781e63c7f1cb3637c29bfb/contract';
import endContract from '../../snapshots/d3c692d3383bfbdfc3b98061af3dd690e37b3f5441781e63c7f1cb3637c29bfb/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';

const { sql: db } = postgres({ contract: contractFromJson<End>(endContract) });

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropConstraint({
        schema: 'public',
        table: 'Usage',
        constraint: 'Usage_userId_month_key',
      }),
      this.addColumn({
        schema: 'public',
        table: 'Generation',
        column: col('usageScope', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.dataTransform(this.endContract, 'backfill-Generation-usageScope', {
        backfillsColumn: { schema: 'public', table: 'Generation', column: 'usageScope' },
        check: () =>
          db.public.Generation.select('id')
            .where((f, fns) => fns.eq(f.usageScope, null))
            .limit(1),
        run: () =>
          db.public.Generation.update({
            usageScope: 'user:legacy',
          }).where((f, fns) => fns.eq(f.usageScope, null)),
      }),
      this.setNotNull({ schema: 'public', table: 'Generation', column: 'usageScope' }),
      this.addColumn({
        schema: 'public',
        table: 'Usage',
        column: col('usageScope', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.dataTransform(this.endContract, 'backfill-Usage-usageScope', {
        backfillsColumn: { schema: 'public', table: 'Usage', column: 'usageScope' },
        check: () =>
          db.public.Usage.select('id')
            .where((f, fns) => fns.eq(f.usageScope, null))
            .limit(1),
        run: () =>
          db.public.Usage.update({
            usageScope: 'user:legacy',
          }).where((f, fns) => fns.eq(f.usageScope, null)),
      }),
      this.setNotNull({ schema: 'public', table: 'Usage', column: 'usageScope' }),
      this.addUnique({
        schema: 'public',
        table: 'Usage',
        constraint: 'Usage_usageScope_month_key',
        columns: ['usageScope', 'month'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
