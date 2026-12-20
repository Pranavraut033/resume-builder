"use client";

import ReactMarkdown from "react-markdown";

// Kept as a tiny client wrapper so a parent page/component can stay a
// server component.
export function MarkdownBlock({ content }: { content: string }) {
  return (
    <div className="rte-content text-sm">
      <ReactMarkdown>{content}</ReactMarkdown>
    </div>
  );
}
