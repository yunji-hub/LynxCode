import { memo, useMemo } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
// import type { BundledLanguage } from 'shiki/bundle/web';
// import type { BundledLanguage } from 'https://esm.sh/shiki@1.24.0';
import type { BundledLanguage } from '~/utils/shiki/index.mjs';
import { createScopedLogger } from '~/utils/logger';
import { rehypePlugins, remarkPlugins, allowedHTMLElements } from '~/utils/markdown';
import { workbenchStore } from '~/lib/stores/workbench';
import { Artifact } from './Artifact';
import { CodeBlock } from './CodeBlock';

import styles from './Markdown.module.scss';

const logger = createScopedLogger('MarkdownComponent');

interface MarkdownProps {
  children: string;
  html?: boolean;
  isStreaming?: boolean;
  limitedMarkdown?: boolean;
}

export const Markdown = memo(({ children, html = false, isStreaming = false, limitedMarkdown = false }: MarkdownProps) => {
  logger.trace('Render');

  const components = useMemo(() => {
    return {
      div: ({ className, children, node, ...props }) => {
        if (className?.includes('__kiwiArtifact__')) {
          const messageId = node?.properties.dataMessageId as string;
          const artifactId = node?.properties.dataArtifactId as string;

          if (!messageId) {
            logger.error(`Invalid message id ${messageId}`);
          }

          /*
           * artifact 状态以 messageId 为 key，一条消息里模型输出多个 <kiwiArtifact>
           * （files-1 / shell-1 / shell-2）时只会保留第一个 artifact 的 runner。
           * 这里按 artifactId 去重，只渲染第一张卡片，避免出现多张相同的「项目文件」卡片。
           */
          const registeredArtifact = workbenchStore.artifacts.get()[messageId];

          if (registeredArtifact && artifactId && registeredArtifact.id !== artifactId) {
            return null;
          }

          return <Artifact messageId={messageId} isStreaming={isStreaming} />;
        }

        return (
          <div className={className} {...props}>
            {children}
          </div>
        );
      },
      pre: (props) => {
        const { children, node, ...rest } = props;

        const [firstChild] = node?.children ?? [];

        if (
          firstChild &&
          firstChild.type === 'element' &&
          firstChild.tagName === 'code' &&
          firstChild.children[0]?.type === 'text'
        ) {
          const { className, ...rest } = firstChild.properties;
          const [, language = 'plaintext'] = /language-(\w+)/.exec(String(className) || '') ?? [];

          return <CodeBlock code={firstChild.children[0].value} language={language as BundledLanguage} {...rest} />;
        }

        return <pre {...rest}>{children}</pre>;
      },
    } satisfies Components;
  }, []);

  return (
    <ReactMarkdown
      allowedElements={allowedHTMLElements}
      className={styles.MarkdownContent}
      components={components}
      remarkPlugins={remarkPlugins(limitedMarkdown)}
      rehypePlugins={rehypePlugins(html)}
    >
      {stripCodeFenceFromArtifact(keepFirstArtifactPlaceholder(children))}
    </ReactMarkdown>
  );
});

/**
 * 一条消息只保留第一个 artifact 占位符。
 * 模型一条回复里会输出多个 <kiwiArtifact>（files-1 / shell-1 / shell-2），
 * 而 artifact 状态按 messageId 只存一份，多出来的占位符会渲染成重复的「项目文件」卡片。
 * 这里直接在 HTML 层去重，不依赖 data 属性，保证任何情况下每条消息最多一张卡片。
 */
export const keepFirstArtifactPlaceholder = (content: string) => {
  if (!content || !content.includes('__kiwiArtifact__')) {
    return content;
  }

  let seen = false;

  return content.replace(/<div[^>]*__kiwiArtifact__[^>]*>\s*<\/div>/g, (match) => {
    if (seen) return '';

    seen = true;

    return match;
  });
};


/**
 * Removes code fence markers (```) surrounding an artifact element while preserving the artifact content.
 * This is necessary because artifacts should not be wrapped in code blocks when rendered for rendering action list.
 *
 * @param content - The markdown content to process
 * @returns The processed content with code fence markers removed around artifacts
 *
 * @example
 * // Removes code fences around artifact
 * const input = "```xml\n<div class='__kiwiArtifact__'></div>\n```";
 * stripCodeFenceFromArtifact(input);
 * // Returns: "\n<div class='__kiwiArtifact__'></div>\n"
 *
 * @remarks
 * - Only removes code fences that directly wrap an artifact (marked with __kiwiArtifact__ class)
 * - Handles code fences with optional language specifications (e.g. ```xml, ```typescript)
 * - Preserves original content if no artifact is found
 * - Safely handles edge cases like empty input or artifacts at start/end of content
 */
export const stripCodeFenceFromArtifact = (content: string) => {
  if (!content || !content.includes('__kiwiArtifact__')) {
    return content;
  }

  const lines = content.split('\n');
  const artifactLineIndex = lines.findIndex((line) => line.includes('__kiwiArtifact__'));

  // Return original content if artifact line not found
  if (artifactLineIndex === -1) {
    return content;
  }

  // Check previous line for code fence
  if (artifactLineIndex > 0 && lines[artifactLineIndex - 1]?.trim().match(/^```\w*$/)) {
    lines[artifactLineIndex - 1] = '';
  }

  if (artifactLineIndex < lines.length - 1 && lines[artifactLineIndex + 1]?.trim().match(/^```$/)) {
    lines[artifactLineIndex + 1] = '';
  }

  return lines.join('\n');
};
