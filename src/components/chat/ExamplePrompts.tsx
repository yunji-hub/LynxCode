import React from 'react';
import il8n from '~/locales/il8n';

export function ExamplePrompts(sendMessage?: { (event: React.UIEvent, messageInput?: string): void | undefined }) {

  const EXAMPLE_PROMPTS = [
    { text: il8n.t('example.ex1') },
    { text: il8n.t('example.ex2') },
    { text: il8n.t('example.ex3') },
    { text: il8n.t('example.ex4') },
    { text: il8n.t('example.ex5')},
  ];

  return (
    <div id="examples" className="relative flex flex-col gap-9 w-full max-w-3xl mx-auto flex justify-center mt-6">
      <div
        className="flex flex-wrap justify-center gap-2"
        style={{
          animation: '.25s ease-out 0s 1 _fade-and-move-in_g2ptj_1 forwards',
        }}
      >
        {EXAMPLE_PROMPTS.map((examplePrompt, index: number) => {
          return (
            <button
              key={index}
              onClick={(event) => {
                sendMessage?.(event, examplePrompt.text);
              }}
              className="border border-kiwi-elements-borderColor rounded-full bg-gray-50 hover:bg-gray-100 dark:bg-gray-950 dark:hover:bg-gray-900 text-kiwi-elements-textSecondary hover:text-kiwi-elements-textPrimary px-3 py-2 text-xs transition-theme"
            >
              {examplePrompt.text}
            </button>
          );
        })}
      </div>
    </div>
  );
}
