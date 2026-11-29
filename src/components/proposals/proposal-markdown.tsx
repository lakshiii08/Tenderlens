import type { ReactNode } from "react";

function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|_[^_]+_)/g).filter(Boolean).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={index} className="font-semibold text-neutral-200">{part.slice(2, -2)}</strong>;
    if ((part.startsWith("*") && part.endsWith("*")) || (part.startsWith("_") && part.endsWith("_"))) return <em key={index}>{part.slice(1, -1)}</em>;
    return <span key={index}>{part}</span>;
  });
}

export function ProposalMarkdown({ content }: { content: string }) {
  const blocks = content.split(/\n{2,}/).map(block => block.trim()).filter(Boolean);
  return <div className="space-y-3 text-[11px] leading-6 text-neutral-300">{blocks.map((block, index) => {
    const lines = block.split("\n");
    const listLines = lines.filter(line => /^\s*[-*]\s+/.test(line));
    if (listLines.length === lines.length) return <ul key={index} className="list-disc space-y-1 pl-5">{listLines.map((line, row) => <li key={row}>{inline(line.replace(/^\s*[-*]\s+/, ""))}</li>)}</ul>;
    const heading = lines[0].match(/^(#{1,3})\s+(.+)$/);
    if (heading) return <div key={index}><h4 className="mb-1 font-semibold text-neutral-100">{inline(heading[2])}</h4>{lines.slice(1).length > 0 && <p className="whitespace-pre-wrap">{lines.slice(1).map(inline)}</p>}</div>;
    return <p key={index} className="whitespace-pre-wrap">{lines.map((line, row) => <span key={row}>{row > 0 && <br/>}{inline(line)}</span>)}</p>;
  })}</div>;
}
