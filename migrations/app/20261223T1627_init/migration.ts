#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/2250110c2f6d21d1db05cc09cd7cd29d9573c192f72acc0e4b96f39e9d35979a/contract';
import endContract from '../../snapshots/2250110c2f6d21d1db05cc09cd7cd29d9573c192f72acc0e4b96f39e9d35979a/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: 'public' }),
      this.createTable({
        schema: 'public',
        table: 'Asset',
        columns: [
          col('bytes', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('chatId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('cloudinaryAssetId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('cloudinaryPublicId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('format', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('headlineText', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('height', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('kind', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('parentId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('width', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'Asset_kind_check_c1970747',
            sql`"kind" IN ('upload', 'variation', 'edit', 'fill_16_9')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'Chat',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('selectedAssetId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('title', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'Generation',
        columns: [
          col('action', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('cost', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('errorMessage', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('finishedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('idempotencyKey', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('messageId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('outputAssetId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('sourceAssetId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('startedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('status', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('usageMonth', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'Generation_action_check_e6ffcca6',
            sql`"action" IN ('generate', 'edit', 'background', 'remove', 'fill_16_9')`,
          ),
          checkExpression(
            'Generation_status_check_d0e38641',
            sql`"status" IN ('queued', 'running', 'succeeded', 'failed')`,
          ),
          checkExpression('generation_cost_non_negative_f036e88d', sql`cost >= 0`),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'Message',
        columns: [
          col('action', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('chatId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('inputAssetId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('prompt', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('role', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'Message_action_check_3a22125d',
            sql`"action" IN ('generate', 'edit', 'background', 'remove', 'fill_16_9', 'headline')`,
          ),
          checkExpression('Message_role_check_207dfd80', sql`"role" IN ('user', 'assistant')`),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'Usage',
        columns: [
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('month', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('used', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression('usage_used_non_negative_d36d1cc4', sql`used >= 0`),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'User',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Asset',
        constraint: 'Asset_cloudinaryPublicId_key',
        columns: ['cloudinaryPublicId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Generation',
        constraint: 'Generation_idempotencyKey_key',
        columns: ['idempotencyKey'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Usage',
        constraint: 'Usage_userId_month_key',
        columns: ['userId', 'month'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Asset',
        index: 'Asset_chatId_idx_53965835',
        columns: ['chatId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Asset',
        index: 'Asset_parentId_idx_6a68f597',
        columns: ['parentId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Asset',
        index: 'Asset_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Chat',
        index: 'Chat_selectedAssetId_idx_a1724b25',
        columns: ['selectedAssetId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Chat',
        index: 'Chat_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Generation',
        index: 'Generation_messageId_idx_3cdded8d',
        columns: ['messageId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Generation',
        index: 'Generation_outputAssetId_idx_fde7e972',
        columns: ['outputAssetId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Generation',
        index: 'Generation_sourceAssetId_idx_f510d878',
        columns: ['sourceAssetId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Generation',
        index: 'Generation_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Generation',
        index: 'generation_one_live_job_per_asset_action_57bd3a17',
        columns: ['sourceAssetId', 'action'],
        extras: { where: sql`status IN ('queued', 'running')`, unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'Message',
        index: 'Message_chatId_idx_53965835',
        columns: ['chatId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Message',
        index: 'Message_inputAssetId_idx_b7d2b590',
        columns: ['inputAssetId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Message',
        index: 'Message_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Usage',
        index: 'Usage_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Asset',
        foreignKey: {
          name: 'Asset_chatId_fkey',
          columns: ['chatId'],
          references: { schema: 'public', table: 'Chat', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Asset',
        foreignKey: {
          name: 'Asset_parentId_fkey',
          columns: ['parentId'],
          references: { schema: 'public', table: 'Asset', columns: ['id'] },
          onDelete: 'setNull',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Asset',
        foreignKey: {
          name: 'Asset_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Chat',
        foreignKey: {
          name: 'Chat_selectedAssetId_fkey',
          columns: ['selectedAssetId'],
          references: { schema: 'public', table: 'Asset', columns: ['id'] },
          onDelete: 'setNull',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Chat',
        foreignKey: {
          name: 'Chat_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Generation',
        foreignKey: {
          name: 'Generation_messageId_fkey',
          columns: ['messageId'],
          references: { schema: 'public', table: 'Message', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Generation',
        foreignKey: {
          name: 'Generation_outputAssetId_fkey',
          columns: ['outputAssetId'],
          references: { schema: 'public', table: 'Asset', columns: ['id'] },
          onDelete: 'setNull',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Generation',
        foreignKey: {
          name: 'Generation_sourceAssetId_fkey',
          columns: ['sourceAssetId'],
          references: { schema: 'public', table: 'Asset', columns: ['id'] },
          onDelete: 'setNull',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Generation',
        foreignKey: {
          name: 'Generation_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Message',
        foreignKey: {
          name: 'Message_chatId_fkey',
          columns: ['chatId'],
          references: { schema: 'public', table: 'Chat', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Message',
        foreignKey: {
          name: 'Message_inputAssetId_fkey',
          columns: ['inputAssetId'],
          references: { schema: 'public', table: 'Asset', columns: ['id'] },
          onDelete: 'setNull',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Message',
        foreignKey: {
          name: 'Message_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Usage',
        foreignKey: {
          name: 'Usage_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
