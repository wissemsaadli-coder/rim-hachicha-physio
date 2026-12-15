import { Fragment, type ReactNode } from 'react';

/** **bold** inside a line. Everything else is plain text: no HTML is ever interpreted. */
function inline(line: string): ReactNode[] {
  return line.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') && part.length > 4 ? (
      <strong key={i} className="font-semibold text-slate-900">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}

/**
 * Renders the light markup used in content pages:
 * "## " and "### " headings, "- " bullet lists, blank lines between paragraphs.
 */
export function RichText({ text, className }: { text: string; className?: string }) {
  const blocks = text.replace(/\r\n/g, '\n').split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  return (
    <div className={className} dir="auto">
      {blocks.map((block, i) => {
        const lines = block.split('\n');
        if (block.startsWith('### ')) return <h3 key={i} className="mt-6 mb-2 text-lg font-semibold text-slate-900">{inline(block.slice(4))}</h3>;
        if (block.startsWith('## ')) return <h2 key={i} className="mt-8 mb-3 text-xl font-bold text-slate-900">{inline(block.slice(3))}</h2>;
        if (lines.every((l) => /^[-•*] /.test(l))) {
          return (
            <ul key={i} className="my-4 space-y-2">
              {lines.map((l, j) => (
                <li key={j} className="flex gap-3">
                  <span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-brand-600" aria-hidden />
                  <span>{inline(l.slice(2))}</span>
                </li>
              ))}
            </ul>
          );
        }
        return (
          <p key={i} className="my-4 leading-relaxed">
            {lines.map((l, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                {inline(l)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
