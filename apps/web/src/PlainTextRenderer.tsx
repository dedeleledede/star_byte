interface PlainTextRendererProps {
  content: string;
  sender?: string;
  timestamp?: string;
}

export function PlainTextRenderer({ content, sender, timestamp }: PlainTextRendererProps) {
  return (
    <div className="plain-text-message">
      {timestamp && <span className="plain-text-timestamp">[{timestamp}]</span>}
      {sender && <span className="plain-text-sender">{"<"}{sender}{">"}</span>}
      <span>{content}</span>
    </div>
  );
}
