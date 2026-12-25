import test from 'node:test';
import assert from 'node:assert/strict';
import { parseInlineMarkdown, parseMarkdown } from './markdown.mjs';

test('parses common changelog Markdown blocks and inline formatting', () => {
    const blocks = parseMarkdown('# Rilis\n\nFitur **baru** dengan `kode`.\n\n- Satu\n- [Dua](/practice)');

    assert.equal(blocks[0].type, 'heading');
    assert.equal(blocks[0].level, 1);
    assert.deepEqual(blocks[1].children.map((node) => node.type), ['text', 'strong', 'text', 'code', 'text']);
    assert.equal(blocks[2].type, 'ul');
    assert.deepEqual(blocks[2].items[1], [{ type: 'link', value: 'Dua', href: '/practice' }]);
});

test('renders raw HTML as text and refuses executable link protocols', () => {
    const blocks = parseMarkdown('<script>alert(1)</script>\n\n[x](javascript:alert(1))');
    const html = parseInlineMarkdown('[x](data:text/html,hello)')[0];

    assert.deepEqual(blocks[0].children, [{ type: 'text', value: '<script>alert(1)</script>' }]);
    assert.equal(html.type, 'text');
    assert.equal(html.value, 'x');
});

test('supports quotes, ordered lists, and fenced code blocks', () => {
    const blocks = parseMarkdown('> Catatan\n\n1. Pertama\n2. Kedua\n\n```js\nconst x = 1;\n```');

    assert.deepEqual(blocks.map((block) => block.type), ['blockquote', 'ol', 'codeBlock']);
    assert.equal(blocks[2].language, 'js');
    assert.equal(blocks[2].value, 'const x = 1;');
});
