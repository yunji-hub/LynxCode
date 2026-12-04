import { memo } from 'react';
import { Markdown } from './Markdown';

interface AssistantMessageProps {
  content: string;
  isStreaming: boolean;
}

export const AssistantMessage = memo(({ content, isStreaming }: AssistantMessageProps) => {
  return (
    <div className="overflow-hidden w-full">
      <Markdown html isStreaming={isStreaming}>
        {content}
      </Markdown>
    </div>
  );
});
