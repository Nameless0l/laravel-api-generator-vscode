import test from 'node:test';
import assert from 'node:assert/strict';
import { importedField, importedFields } from '../services/tableImport';

test('a column brings its unique index and its enum values to the form', () => {
    assert.deepEqual(importedField({ name: 'code', type: 'string', nullable: false, unique: true, enum: [] }), { name: 'code', type: 'string', nullable: false, unique: true, enumValues: [], primary: false });
    assert.deepEqual(importedField({ name: 'status', type: 'string', nullable: true, unique: false, enum: ['draft', 'done'] }), { name: 'status', type: 'enum', nullable: true, unique: false, enumValues: ['draft', 'done'], primary: false });
});

test('a package that does not describe them, or a value with a comma, gives a plain field', () => {
    assert.deepEqual(importedField({ name: 'status', type: 'string', nullable: false }), { name: 'status', type: 'string', nullable: false, unique: false, enumValues: [], primary: false });
    assert.equal(importedField({ name: 'status', type: 'string', nullable: false, enum: ['a,b', 'c'] }).type, 'string');
});

test('a default comes along, and an empty one is left out', () => {
    assert.equal(importedField({ name: 'points', type: 'integer', nullable: false, default: '0' }).default, '0');
    assert.equal('default' in importedField({ name: 'note', type: 'string', nullable: false, default: '' }), false);
    assert.equal('default' in importedField({ name: 'note', type: 'string', nullable: false, default: null }), false);
});

test('a key the database does not number is the first field, and an auto-increment one stays out', () => {
    const name = { name: 'name', type: 'string', nullable: false };
    const code = { name: 'code', type: 'string', nullable: false, auto_increment: false };
    const names = (fields: { name: string; primary: boolean }[]) => fields.map((field) => `${field.name}${field.primary ? '*' : ''}`);

    assert.deepEqual(names(importedFields({ table: 'country', soft_deletes: false, primary_key: code, columns: [name, code] })), ['code*', 'name']);
    assert.deepEqual(names(importedFields({ table: 'documents', soft_deletes: false, primary_key: { ...code, name: 'id' }, columns: [name] })), ['id*', 'name']);
    assert.deepEqual(names(importedFields({ table: 'customer', soft_deletes: false, primary_key: { ...code, name: 'customer_id', auto_increment: true }, columns: [name] })), ['name']);
    assert.deepEqual(names(importedFields({ table: 'tags', soft_deletes: false, columns: [name] })), ['name']);
});
