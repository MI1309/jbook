import { Fragment } from 'react';
import { parseMarkdown } from '@/lib/markdown.mjs';

function InlineContent({ nodes }) {
    return nodes.map((node, index) => {
        const key = `${node.type}-${index}`;
        if (node.type === 'strong') return <strong key={key}>{node.value}</strong>;
        if (node.type === 'em') return <em key={key}>{node.value}</em>;
        if (node.type === 'del') return <del key={key}>{node.value}</del>;
        if (node.type === 'code') return <code key={key} className="rounded bg-[var(--ui-surface-muted)] px-1.5 py-0.5 font-mono text-[0.9em]">{node.value}</code>;
        if (node.type === 'link') {
            const external = /^https?:/i.test(node.href);
            return (
                <a key={key} href={node.href} className="font-semibold text-[var(--ui-accent)] underline decoration-current/40 underline-offset-2 hover:decoration-current" {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
                    {node.value}
                </a>
            );
        }
        return <Fragment key={key}>{node.value}</Fragment>;
    });
}

export default function MarkdownContent({ source = '', className = '' }) {
    const blocks = parseMarkdown(source);

    return (
        <div className={`markdown-content space-y-4 text-sm leading-7 text-[var(--ui-text)] ${className}`}>
            {blocks.map((block, index) => {
                const key = `${block.type}-${index}`;
                if (block.type === 'heading') {
                    const Heading = `h${Math.min(block.level + 1, 6)}`;
                    return <Heading key={key} className="font-bold tracking-tight">{<InlineContent nodes={block.children} />}</Heading>;
                }
                if (block.type === 'paragraph') return <p key={key}><InlineContent nodes={block.children} /></p>;
                if (block.type === 'blockquote') return <blockquote key={key} className="border-l-4 border-[var(--ui-accent)]/40 pl-4 italic text-[var(--ui-muted)]"><InlineContent nodes={block.children} /></blockquote>;
                if (block.type === 'ul' || block.type === 'ol') {
                    const List = block.type;
                    return <List key={key} className={`${block.type === 'ul' ? 'list-disc' : 'list-decimal'} space-y-1 pl-6`}>
                        {block.items.map((item, itemIndex) => <li key={itemIndex}><InlineContent nodes={item} /></li>)}
                    </List>;
                }
                if (block.type === 'codeBlock') return <pre key={key} className="overflow-x-auto rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-muted)] p-4 text-xs leading-6"><code>{block.value}</code></pre>;
                return <hr key={key} className="border-[var(--ui-border)]" />;
            })}
        </div>
    );
}
