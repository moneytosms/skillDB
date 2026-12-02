import ReactMarkdown, { type Components } from 'react-markdown';
import { Copy } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '../../lib/utils';

type HastNode = { type: string; value?: string; children?: HastNode[] };

const nodeText = (node: HastNode | undefined): string =>
  !node ? '' : node.type === 'text' || node.type === 'raw' ? (node.value ?? '') : (node.children ?? []).map(nodeText).join('');

/** Turns raw HTML in model output into plain text so it shows literally and never becomes elements. */
function rehypeRawAsText() {
  return (tree: HastNode) => {
    const walk = (node: HastNode) => {
      for (const child of node.children ?? []) {
        if (child.type === 'raw') child.type = 'text';
        else walk(child);
      }
    };
    walk(tree);
  };
}

function CodeBlock({ text, children }: { text: string; children: React.ReactNode }) {
  const copy = async () => {
    await navigator.clipboard.writeText(text.replace(/\n$/, ''));
    toast.success('Code copied');
  };
  return (
    <div className="relative group not-prose my-3">
      <pre className="bg-secondary rounded-lg p-3 overflow-x-auto text-xs">{children}</pre>
      <button
        type="button"
        onClick={copy}
        aria-label="Copy code"
        className="absolute top-2 right-2 p-1.5 rounded-md bg-card border border-border text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
      >
        <Copy size={14} />
      </button>
    </div>
  );
}

const components: Components = {
  a: ({ node: _node, ...props }) => <a {...props} target="_blank" rel="noreferrer noopener" />,
  pre: ({ node, children }) => <CodeBlock text={nodeText(node as HastNode)}>{children}</CodeBlock>,
};

/** Model output renderer: no raw HTML, safe links (react-markdown's default urlTransform drops javascript:). */
export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn('prose prose-sm dark:prose-invert max-w-none', className)}>
      <ReactMarkdown rehypePlugins={[rehypeRawAsText]} components={components}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
