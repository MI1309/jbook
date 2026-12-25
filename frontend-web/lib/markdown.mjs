const allowedLink = (href) => {
    const value = String(href ?? '').trim();
    if (!value || /[\u0000-\u0020]/.test(value)) return false;

    if (/^(https?:|mailto:)/i.test(value)) return true;
    return /^(?!\/\/)(?:\/|#|\.\.?\/)/.test(value);
};

export function parseInlineMarkdown(source) {
    const text = String(source ?? '');
    const pattern = /\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|\*\*([\s\S]+?)\*\*|__([\s\S]+?)__|~~([\s\S]+?)~~|`([^`]+)`|\*([^*]+)\*|_([^_]+)_/g;
    const nodes = [];
    let cursor = 0;
    let match;

    while ((match = pattern.exec(text)) !== null) {
        if (match.index > cursor) nodes.push({ type: 'text', value: text.slice(cursor, match.index) });

        if (match[1] !== undefined) {
            nodes.push(allowedLink(match[2])
                ? { type: 'link', value: match[1], href: match[2] }
                : { type: 'text', value: match[1] });
        } else if (match[3] !== undefined || match[4] !== undefined) {
            nodes.push({ type: 'strong', value: match[3] ?? match[4] });
        } else if (match[5] !== undefined) {
            nodes.push({ type: 'del', value: match[5] });
        } else if (match[6] !== undefined) {
            nodes.push({ type: 'code', value: match[6] });
        } else {
            nodes.push({ type: 'em', value: match[7] ?? match[8] });
        }
        cursor = pattern.lastIndex;
    }

    if (cursor < text.length) nodes.push({ type: 'text', value: text.slice(cursor) });
    return nodes;
}

const isStructuralLine = (line) => (
    /^```/.test(line)
    || /^#{1,6}\s+/.test(line)
    || /^>\s?/.test(line)
    || /^\s*(?:[-+*]|\d+[.)])\s+/.test(line)
    || /^\s*(?:-{3,}|_{3,}|\*{3,})\s*$/.test(line)
);

export function parseMarkdown(source) {
    const lines = String(source ?? '').replace(/\r\n?/g, '\n').split('\n');
    const blocks = [];
    let index = 0;

    while (index < lines.length) {
        const line = lines[index];
        if (!line.trim()) {
            index += 1;
            continue;
        }

        if (/^```/.test(line)) {
            const language = line.slice(3).trim();
            const code = [];
            index += 1;
            while (index < lines.length && !/^```\s*$/.test(lines[index])) {
                code.push(lines[index]);
                index += 1;
            }
            if (index < lines.length) index += 1;
            blocks.push({ type: 'codeBlock', language, value: code.join('\n') });
            continue;
        }

        const heading = /^(#{1,6})\s+(.+)$/.exec(line);
        if (heading) {
            blocks.push({ type: 'heading', level: heading[1].length, children: parseInlineMarkdown(heading[2]) });
            index += 1;
            continue;
        }

        if (/^\s*(?:-{3,}|_{3,}|\*{3,})\s*$/.test(line)) {
            blocks.push({ type: 'hr' });
            index += 1;
            continue;
        }

        if (/^>\s?/.test(line)) {
            const quote = [];
            while (index < lines.length && /^>\s?/.test(lines[index])) {
                quote.push(lines[index].replace(/^>\s?/, ''));
                index += 1;
            }
            blocks.push({ type: 'blockquote', children: parseInlineMarkdown(quote.join(' ')) });
            continue;
        }

        const listItem = /^\s*(?:([-+*])|(\d+)[.)])\s+(.+)$/.exec(line);
        if (listItem) {
            const ordered = listItem[2] !== undefined;
            const items = [];
            while (index < lines.length) {
                const current = /^\s*(?:([-+*])|(\d+)[.)])\s+(.+)$/.exec(lines[index]);
                if (!current || (current[2] !== undefined) !== ordered) break;
                items.push(parseInlineMarkdown(current[3]));
                index += 1;
            }
            blocks.push({ type: ordered ? 'ol' : 'ul', items });
            continue;
        }

        const paragraph = [line.trim()];
        index += 1;
        while (index < lines.length && lines[index].trim() && !isStructuralLine(lines[index])) {
            paragraph.push(lines[index].trim());
            index += 1;
        }
        blocks.push({ type: 'paragraph', children: parseInlineMarkdown(paragraph.join(' ')) });
    }

    return blocks;
}
