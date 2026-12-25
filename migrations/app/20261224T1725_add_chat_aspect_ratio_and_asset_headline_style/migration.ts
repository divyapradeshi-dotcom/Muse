#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/1afe60ec1ec66fea9320534c771b721dab17c67d37e030308ef6de999138ae3e/contract';
import endContract from '../../snapshots/1afe60ec1ec66fea9320534c771b721dab17c67d37e030308ef6de999138ae3e/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/e441e0202d4d8c32003099feb9b176ed1cb42681eb16e63cda59ff17511ecec5/contract';
import startContract from '../../snapshots/e441e0202d4d8c32003099feb9b176ed1cb42681eb16e63cda59ff17511ecec5/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'Asset',
        column: col('headlineStyle', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Chat',
        column: col('aspectRatio', 'text', {
          notNull: true,
          default: lit('1:1'),
          codecRef: { codecId: 'pg/text@1' },
        }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
