#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/01899616c140c3f1e12f604306278d58caaf8dc698d6b3a00f33cc7c7d537e99/contract';
import endContract from '../../snapshots/01899616c140c3f1e12f604306278d58caaf8dc698d6b3a00f33cc7c7d537e99/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/d38ec56fcd04ea04c5372219fab5ce2c5360b764ebb6ddf9b47bae15c5044c68/contract';
import startContract from '../../snapshots/d38ec56fcd04ea04c5372219fab5ce2c5360b764ebb6ddf9b47bae15c5044c68/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'BrandKit',
        columns: [
          col('accentColor', 'text', {
            notNull: true,
            default: lit('#FACC15'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('brandName', 'text', {
            notNull: true,
            default: lit(''),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('logoAssetId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('logoFormat', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('logoPublicId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('usageScope', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addColumn({
        schema: 'public',
        table: 'Asset',
        column: col('ctaText', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Asset',
        column: col('showBrandLogo', 'bool', {
          notNull: true,
          default: lit(false),
          codecRef: { codecId: 'pg/bool@1' },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Asset',
        column: col('subheadlineText', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addUnique({
        schema: 'public',
        table: 'BrandKit',
        constraint: 'BrandKit_usageScope_key',
        columns: ['usageScope'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'BrandKit',
        index: 'BrandKit_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'BrandKit',
        foreignKey: {
          name: 'BrandKit_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'setNull',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
