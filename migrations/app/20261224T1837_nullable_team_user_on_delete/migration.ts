#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/d38ec56fcd04ea04c5372219fab5ce2c5360b764ebb6ddf9b47bae15c5044c68/contract';
import endContract from '../../snapshots/d38ec56fcd04ea04c5372219fab5ce2c5360b764ebb6ddf9b47bae15c5044c68/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/d3c692d3383bfbdfc3b98061af3dd690e37b3f5441781e63c7f1cb3637c29bfb/contract';
import startContract from '../../snapshots/d3c692d3383bfbdfc3b98061af3dd690e37b3f5441781e63c7f1cb3637c29bfb/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropConstraint({
        schema: 'public',
        table: 'Asset',
        constraint: 'Asset_userId_fkey',
        kind: 'foreignKey',
      }),
      this.dropConstraint({
        schema: 'public',
        table: 'Chat',
        constraint: 'Chat_userId_fkey',
        kind: 'foreignKey',
      }),
      this.dropConstraint({
        schema: 'public',
        table: 'Generation',
        constraint: 'Generation_userId_fkey',
        kind: 'foreignKey',
      }),
      this.dropConstraint({
        schema: 'public',
        table: 'Message',
        constraint: 'Message_userId_fkey',
        kind: 'foreignKey',
      }),
      this.dropConstraint({
        schema: 'public',
        table: 'Usage',
        constraint: 'Usage_userId_fkey',
        kind: 'foreignKey',
      }),
      this.dropNotNull({ schema: 'public', table: 'Asset', column: 'userId' }),
      this.dropNotNull({ schema: 'public', table: 'Chat', column: 'userId' }),
      this.dropNotNull({ schema: 'public', table: 'Generation', column: 'userId' }),
      this.dropNotNull({ schema: 'public', table: 'Message', column: 'userId' }),
      this.dropNotNull({ schema: 'public', table: 'Usage', column: 'userId' }),
      this.addForeignKey({
        schema: 'public',
        table: 'Asset',
        foreignKey: {
          name: 'Asset_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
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
          onDelete: 'setNull',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Usage',
        foreignKey: {
          name: 'Usage_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'setNull',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
