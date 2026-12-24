import { useEffect, useState, type ReactNode } from 'react';
import { parseBlocks, parseInline, type Block, type Inline } from '../../../shared/markdown.ts';
import { emojiImageUrl } from '../editor/emoji.ts';
import { readableLabel, useDirectory } from '../server/directory.ts';

const TAGS = { bold: 'strong', italic: 'em', underline: 'u', strike: 's' } as const;

export function Spoiler({
  children,
  className = 'dc-spoiler',
}: {
  children: ReactNode;
  className?: string;
}) {
  const [shown, setShown] = useState(false);
  if (shown) return <span className={`${className} dc-shown`}>{children}</span>;
  return (
    <button
      type="button"
      className={className}
      aria-label="Mostrar spoiler"
      onClick={() => {
        setShown(true);
      }}
    >
      <span aria-hidden="true">{children}</span>
    </button>
  );
}

function InlineNode({ node }: { node: Inline }) {
  const directory = useDirectory();
  const { requestMember } = directory;
  const userId = node.type === 'mention' && node.kind === 'user' ? node.id : undefined;
  useEffect(() => {
    if (userId) requestMember(userId);
  }, [userId, requestMember]);

  switch (node.type) {
    case 'text':
      return node.text;
    case 'code':
      return <code className="dc-code">{node.text}</code>;
    case 'spoiler':
      return (
        <Spoiler>
          <InlineNodes nodes={node.children} />
        </Spoiler>
      );
    case 'link':
      return (
        <a href={node.url} target="_blank" rel="noreferrer" title={node.url}>
          <InlineNodes nodes={node.children} />
        </a>
      );
    case 'emoji':
      return (
        <img
          className="dc-emoji"
          src={emojiImageUrl(node.id, node.animated)}
          alt={`:${node.name}:`}
        />
      );
    case 'mention':
    case 'broadcast':
      return <span className="dc-mention">{readableLabel(node, directory)}</span>;
    case 'timestamp':
      return <span className="dc-time">{readableLabel(node, directory)}</span>;
    default: {
      const Tag = TAGS[node.type];
      return (
        <Tag>
          <InlineNodes nodes={node.children} />
        </Tag>
      );
    }
  }
}

function InlineNodes({ nodes }: { nodes: Inline[] }) {
  return nodes.map((node) => <InlineNode key={node.from} node={node} />);
}

function BlockNode({ block }: { block: Block }) {
  switch (block.type) {
    case 'code':
      return <pre className="dc-pre">{block.text}</pre>;
    case 'quote':
      return (
        <blockquote>
          {block.blocks.map((inner) => (
            <BlockNode key={inner.from} block={inner} />
          ))}
        </blockquote>
      );
    case 'item':
      return (
        <div className="dc-item" style={{ marginLeft: `${String(block.depth * 1.25)}em` }}>
          <span>{block.marker}</span>
          <div>
            <InlineNodes nodes={block.children} />
          </div>
        </div>
      );
    case 'heading':
      return (
        <div className={`dc-h${String(block.level)}`}>
          <InlineNodes nodes={block.children} />
        </div>
      );
    default:
      return (
        <div className={block.type === 'subtext' ? 'dc-subtext' : undefined}>
          <InlineNodes nodes={block.children} />
        </div>
      );
  }
}

export function Markdown({ source }: { source: string }) {
  return (
    <div className="dc-markdown">
      {parseBlocks(source).map((block) => (
        <BlockNode key={block.from} block={block} />
      ))}
    </div>
  );
}

/** For places where Discord does not allow headings, lists or quotes. */
export function InlineText({ source }: { source: string }) {
  return <InlineNodes nodes={parseInline(source)} />;
}
