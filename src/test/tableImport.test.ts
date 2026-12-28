import test from 'node:test';
import assert from 'node:assert/strict';
import { importedField } from '../services/tableImport';

test('a column brings its unique index and its enum values to the form', () => {
    assert.deepEqual(importedField({ name: 'code', type: 'string', nullable: false, unique: true, enum: [] }), { name: 'code', type: 'string', nullable: false, unique: true, enumValues: [] });
    assert.deepEqual(importedField({ name: 'status', type: 'string', nullable: true, unique: false, enum: ['draft', 'done'] }), { name: 'status', type: 'enum', nullable: true, unique: false, enumValues: ['draft', 'done'] });
});

test('a package that does not describe them, or a value with a comma, gives a plain field', () => {
    assert.deepEqual(importedField({ name: 'status', type: 'string', nullable: false }), { name: 'status', type: 'string', nullable: false, unique: false, enumValues: [] });
    assert.equal(importedField({ name: 'status', type: 'string', nullable: false, enum: ['a,b', 'c'] }).type, 'string');
});
