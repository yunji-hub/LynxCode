/*
 * @ts-nocheck
 * Preventing TS checks with files presented in the video for a better presentation.
 */
import { MODEL_REGEX, PROVIDER_REGEX } from '~/utils/constants';
import { Markdown } from './Markdown';

interface UserMessageProps {
  content: string | Array<{ type: string; text?: string; image?: string; source?: any }>;
}

export function UserMessage({ content }: UserMessageProps) {
  if (Array.isArray(content)) {
    const textItem = content.find((item) => item.type === 'text');
    const textContent = sanitizeUserMessage(textItem?.text || '');
    const images = content.filter((item) => item.type === 'image' && (item.source || item.image));

    return (
      <div className="overflow-hidden inline">
        <div className="flex flex-col gap-4">
          {images.length > 0 && (
            <div className="flex items-center gap-4">
              <div className="flex-shrink-0 w-[100px]">
                {images.map((item, index) => {
                  let imgURL = '';
                  if (item.image) {
                    imgURL = item.image;
                  } else if (item.source) {
                    imgURL = `data:${item.source.media_type};${item.source.type},${item.source.data}`;
                  }
                  return (
                    <div key={index} className="relative">
                      <img
                        src={imgURL}
                        alt={`Uploaded image ${index + 1}`}
                        className="w-auto h-[100px] rounded-lg object-fit border border-kiwi-elements-borderColor"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          <div className="flex-1">
            <Markdown limitedMarkdown>{textContent}</Markdown>
          </div>
        </div>
      </div>
    );
  }

  const textContent = sanitizeUserMessage(content);

  return (
    <div className="overflow-hidden inline">
      <Markdown limitedMarkdown>{textContent}</Markdown>
    </div>
  );
}

function sanitizeUserMessage(content: string) {
  return content.replace(MODEL_REGEX, '').replace(PROVIDER_REGEX, '');
}
