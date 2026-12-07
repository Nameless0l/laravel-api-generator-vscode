import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { adjustPrompt, describePrompt, extractSchema, namesCopilot, preferredModels, readableModelError } from '../services/describePrompt';

test('the prompt carries the description, the format and the entities to reuse', () => {
    const prompt = describePrompt('  a library that lends books to members  ', ['User', 'Book']);

    assert.match(prompt, /a library that lends books to members\n/);
    assert.match(prompt, /belongsToMany/);
    assert.match(prompt, /uuid/);
    assert.match(prompt, /enum\(a,b\)/);
    assert.match(prompt, /User, Book/);
});

test('the prompt leaves out the reuse line when the project has no entity yet', () => {
    assert.doesNotMatch(describePrompt('a blog', []), /already has/);
});

test('a follow-up sends the drafted schema back with what to change', () => {
    const schema = 'entities:\n  Book:\n    fields:\n      title: string\n';
    const prompt = adjustPrompt(schema, '  add a price to Book  ', ['User']);

    assert.ok(prompt.includes('```yaml\nentities:\n  Book:\n    fields:\n      title: string\n```'));
    assert.match(prompt, /Change it this way: add a price to Book\n/);
    assert.match(prompt, /whole updated YAML document/);
    assert.match(prompt, /enum\(a,b\)/);
    assert.match(prompt, /relate to them instead of redefining them: User\./);
    assert.doesNotMatch(adjustPrompt(schema, 'add a price', []), /already has/);
});

test('optional parents are explained only to a package that reads them', () => {
    assert.match(describePrompt('a shop', [], true), /except the foreign key of an optional parent: customer_id: bigint nullable/);
    assert.match(adjustPrompt('entities: {}', 'add orders', [], true), /except the foreign key of an optional parent/);
    assert.match(describePrompt('a shop', []), /foreign keys, which the generator adds\./);
    assert.doesNotMatch(describePrompt('a shop', []), /optional parent/);
});

test('the schema is taken from a yaml block, or from the whole answer', () => {
    const fenced = 'Here it is:\n\n```yaml\nentities:\n  Book:\n    fields:\n      title: string\n```\nEnjoy.';
    const bare = 'entities:\n  Book:\n    fields:\n      title: string';

    assert.equal(extractSchema(fenced), 'entities:\n  Book:\n    fields:\n      title: string\n');
    assert.equal(extractSchema(bare), 'entities:\n  Book:\n    fields:\n      title: string\n');
    assert.equal(extractSchema('```\nentities: {}\n```'), 'entities: {}\n');
});

test('copilot models come first, in the order VS Code lists them', () => {
    const models = [
        { id: 'deepseek-v4-flash', vendor: 'deepseek' },
        { id: 'auto', vendor: 'copilot' },
        { id: 'fake-yaml', vendor: 'fake-test' },
        { id: 'gpt-4.1', vendor: 'copilot' },
    ];

    assert.deepEqual(
        preferredModels(models).map((model) => model.id),
        ['auto', 'gpt-4.1', 'deepseek-v4-flash', 'fake-yaml']
    );
});

test('Copilot is named only when it answers, or in VS Code before any model is there', () => {
    const copilot = { id: 'gpt-4.1', vendor: 'copilot' };
    const other = { id: 'claude', vendor: 'cursor' };

    assert.equal(namesCopilot([other, copilot], 'cursor'), true);
    assert.equal(namesCopilot([other], 'vscode'), false);
    assert.equal(namesCopilot([], 'vscode'), true);
    assert.equal(namesCopilot([], 'vscode-insiders'), true);
    assert.equal(namesCopilot([], 'cursor'), false);
    assert.equal(namesCopilot([], 'vscodium'), false);
});

test('a provider error in Markdown becomes plain text and its links become actions', () => {
    const raw = '**DeepSeek API key is not configured. Set an API key and try again.**\\\n\\\n**[Set API Key](vscode://vizards.deepseek-v4-for-copilot/setApiKey?windowId%3D1)**';

    assert.deepEqual(readableModelError(raw), {
        text: 'DeepSeek API key is not configured. Set an API key and try again.',
        links: [{ label: 'Set API Key', url: 'vscode://vizards.deepseek-v4-for-copilot/setApiKey?windowId%3D1' }],
    });
    assert.deepEqual(readableModelError('Rate limited, see [docs](javascript:alert(1))'), {
        text: 'Rate limited, see [docs](javascript:alert(1))',
        links: [],
    });
});
