import { globSync } from 'fast-glob';
import fs from 'node:fs/promises';
import { basename } from 'node:path';
import { text } from 'node:stream/consumers';
import { defineConfig, presetIcons, presetUno, transformerDirectives } from 'unocss';

const iconPaths = globSync('./icons/*.svg');

const collectionName = 'kiwi';

const customIconCollection = iconPaths.reduce(
  (acc, iconPath) => {
    const [iconName] = basename(iconPath).split('.');

    acc[collectionName] ??= {};
    acc[collectionName][iconName] = async () => fs.readFile(iconPath, 'utf8');

    return acc;
  },
  {} as Record<string, Record<string, () => Promise<string>>>,
);

const BASE_COLORS = {
  white: '#FFFFFF',
  subBlack: '#333333',
  gray: {
    50: '#FAFAFA',
    100: '#F5F5F5',
    200: '#E5E5E5',
    300: '#D4D4D4',
    400: '#A3A3A3',
    500: '#737373',
    600: '#525252',
    700: '#404040',
    800: '#262626',
    900: '#171717',
    950: '#0A0A0A',
  },
  // blue: {
  //   50: '#1488fc',
  //   100: '#127DEA',
  //   200: '#106CD6',
  //   300: '#0E5BC2',
  //   400: '#0C4AAF',
  //   500: '#0A3F9B',
  //   600: '#083487',
  //   700: '#062973',
  //   800: '#041E5F',
  //   900: '#02134B',
  //   950: '#010A33',
  // },
  accent: {
    50: '#F8F5FF',
    100: '#F0EBFF',
    200: '#E1D6FF',
    300: '#CEBEFF',
    400: '#B69EFF',
    500: '#9C7DFF',
    600: '#8A5FFF',
    700: '#7645E8',
    800: '#6234BB',
    900: '#502D93',
    950: '#2D1959',
  },
  green: {
    50: '#F0FDF4',
    100: '#DCFCE7',
    200: '#BBF7D0',
    300: '#86EFAC',
    400: '#4ADE80',
    500: '#22C55E',
    600: '#16A34A',
    700: '#15803D',
    800: '#166534',
    900: '#14532D',
    950: '#052E16',
  },
  orange: {
    50: '#FFFAEB',
    100: '#FEEFC7',
    200: '#FEDF89',
    300: '#FEC84B',
    400: '#FDB022',
    500: '#F79009',
    600: '#DC6803',
    700: '#B54708',
    800: '#93370D',
    900: '#792E0D',
  },
  red: {
    50: '#FEF2F2',
    100: '#FEE2E2',
    200: '#FECACA',
    300: '#FCA5A5',
    400: '#F87171',
    500: '#EF4444',
    600: '#DC2626',
    700: '#B91C1C',
    800: '#991B1B',
    900: '#7F1D1D',
    950: '#450A0A',
  },
  website: {
    50: '#1751d4',
    100: '#1758e6',
    200: '#2563eb',
    300: '#346fee',
    400: '#447BF1',
    500: '#447BF1',
    600: '#346fee',
    700: '#2563eb',
    800: '#1758e6',
    900: '#1751d4',
    950: '#174ecb',
  },
  blue: {
    50: '#eff6ff',
    100: '#dbeafe',
    200: '#bfdbfe',
    300: '#93c5fd',
    400: '#60a5fa',
    500: '#3b82f6',
    600: '#2563eb',
    700: '#1d4ed8',
    800: '#1e40af',
    900: '#1e3a8a',
    950: '#172554',
  },
};

const COLOR_PRIMITIVES = {
  ...BASE_COLORS,
  alpha: {
    white: generateAlphaPalette(BASE_COLORS.white),
    gray: generateAlphaPalette(BASE_COLORS.gray[900]),
    red: generateAlphaPalette(BASE_COLORS.red[500]),
    accent: generateAlphaPalette(BASE_COLORS.accent[500]),
    blue: generateAlphaPalette(BASE_COLORS.blue[600]),
    website: generateAlphaPalette(BASE_COLORS.website[700]),
  },
};

export default defineConfig({
  shortcuts: {
    'kiwi-ease-cubic-bezier': 'ease-[cubic-bezier(0.4,0,0.2,1)]',
    'transition-theme': 'transition-[background-color,border-color,color] duration-150 kiwi-ease-cubic-bezier',
    kdb: 'bg-kiwi-elements-code-background text-kiwi-elements-code-text py-1 px-1.5 rounded-md',
    'max-w-chat': 'max-w-[var(--chat-max-width)]',
  },
  rules: [
    /**
     * This shorthand doesn't exist in Tailwind and we overwrite it to avoid
     * any conflicts with minified CSS classes.
     */
    ['b', {}],
  ],
  theme: {
    colors: {
      ...COLOR_PRIMITIVES,
      kiwi: {
        elements: {
          borderColor: 'var(--kiwi-elements-borderColor)',
          borderColorActive: 'var(--kiwi-elements-borderColorActive)',
          borderColorFocus: 'var(--kiwi-elements-borderColorFocus)',
          borderHeader: 'var(--kiwi-elements-borderHeader)',
          headerText: 'var(--kiwi-elements-headerText)',
          background: {
            depth: {
              1: 'var(--kiwi-elements-bg-depth-1)',
              2: 'var(--kiwi-elements-bg-depth-2)',
              3: 'var(--kiwi-elements-bg-depth-3)',
              4: 'var(--kiwi-elements-bg-depth-4)',
              5: 'var(--kiwi-elements-bg-depth-5)',
              6: 'var(--kiwi-elements-bg-depth-6)',
              7: 'var(--kiwi-elements-bg-depth-7)',
              8: 'var(--kiwi-elements-bg-depth-8)',
              9: 'var(--kiwi-elements-bg-depth-9)',
              10: 'var(--kiwi-elements-bg-depth-10)',
              11: 'var(--kiwi-elements-bg-depth-11)',
              12: 'var(--kiwi-elements-bg-depth-12)',
              13: 'var(--kiwi-elements-bg-depth-13)',
              14: 'var(--kiwi-elements-bg-depth-14)',
              15: 'var(--kiwi-elements-bg-depth-15)',
            },
            login: 'var(--kiwi-elements-login-not-bg)',
          },
          textInPrimary: 'var(--kiwi-text-primary)',
          textPrimary: 'var(--kiwi-elements-textPrimary)',
          textSecondary: 'var(--kiwi-elements-textSecondary)',
          textTertiary: 'var(--kiwi-elements-textTertiary)',
          textThird: 'var(--kiwi-elements-textThird)',
          code: {
            background: 'var(--kiwi-elements-code-background)',
            text: 'var(--kiwi-elements-code-text)',
          },
          button: {
            primary: {
              background: 'var(--kiwi-elements-button-primary-background)',
              backgroundHover: 'var(--kiwi-elements-button-primary-backgroundHover)',
              text: 'var(--kiwi-elements-button-primary-text)',
            },
            secondary: {
              background: 'var(--kiwi-elements-button-secondary-background)',
              backgroundHover: 'var(--kiwi-elements-button-secondary-backgroundHover)',
              text: 'var(--kiwi-elements-button-secondary-text)',
            },
            danger: {
              background: 'var(--kiwi-elements-button-danger-background)',
              backgroundHover: 'var(--kiwi-elements-button-danger-backgroundHover)',
              text: 'var(--kiwi-elements-button-danger-text)',
            },
            solid: {
              background: 'var(--kiwi-elements-button-solid-background)',
              backgroundHover: 'var(--kiwi-elements-button-solid-backgroundHover)',
              text: 'var(--kiwi-elements-button-solid-text)',
            },
            default: {
              background: 'var(--kiwi-elements-button-default-background)',
              backgroundHover: 'var(--kiwi-elements-button-default-backgroundHover)',
              text: 'var(--kiwi-elements-button-default-text)',
            },
          },
          item: {
            contentDefault: 'var(--kiwi-elements-item-contentDefault)',
            contentActive: 'var(--kiwi-elements-item-contentActive)',
            contentAccent: 'var(--kiwi-elements-item-contentAccent)',
            contentDanger: 'var(--kiwi-elements-item-contentDanger)',
            backgroundDefault: 'var(--kiwi-elements-item-backgroundDefault)',
            backgroundActive: 'var(--kiwi-elements-item-backgroundActive)',
            backgroundAccent: 'var(--kiwi-elements-item-backgroundAccent)',
            backgroundDanger: 'var(--kiwi-elements-item-backgroundDanger)',
            backgroundControllor: 'var(--kiwi-elements-controllor-bg)',
          },
          actions: {
            background: 'var(--kiwi-elements-actions-background)',
            code: {
              background: 'var(--kiwi-elements-actions-code-background)',
            },
          },
          artifacts: {
            background: 'var(--kiwi-elements-artifacts-background)',
            backgroundHover: 'var(--kiwi-elements-artifacts-backgroundHover)',
            borderColor: 'var(--kiwi-elements-artifacts-borderColor)',
            inlineCode: {
              background: 'var(--kiwi-elements-artifacts-inlineCode-background)',
              text: 'var(--kiwi-elements-artifacts-inlineCode-text)',
            },
          },
          messages: {
            background: 'var(--kiwi-elements-messages-background)',
            linkColor: 'var(--kiwi-elements-messages-linkColor)',
            code: {
              background: 'var(--kiwi-elements-messages-code-background)',
            },
            inlineCode: {
              background: 'var(--kiwi-elements-messages-inlineCode-background)',
              text: 'var(--kiwi-elements-messages-inlineCode-text)',
            },
            error: {
              borderColor: 'var(--kiwi-elements-messages-error-borderColor)',
            },
            counter: {
              background: 'var(--kiwi-elements-messages-counter-background)',
            },
          },
          icon: {
            success: 'var(--kiwi-elements-icon-success)',
            error: 'var(--kiwi-elements-icon-error)',
            primary: 'var(--kiwi-elements-icon-primary)',
            secondary: 'var(--kiwi-elements-icon-secondary)',
            tertiary: 'var(--kiwi-elements-icon-tertiary)',
          },
          preview: {
            addressBar: {
              background: 'var(--kiwi-elements-preview-addressBar-background)',
              backgroundHover: 'var(--kiwi-elements-preview-addressBar-backgroundHover)',
              backgroundActive: 'var(--kiwi-elements-preview-addressBar-backgroundActive)',
              text: 'var(--kiwi-elements-preview-addressBar-text)',
              textActive: 'var(--kiwi-elements-preview-addressBar-textActive)',
            },
          },
          terminals: {
            background: 'var(--kiwi-elements-terminals-background)',
            buttonBackground: 'var(--kiwi-elements-terminals-buttonBackground)',
          },
          dividerColor: 'var(--kiwi-elements-dividerColor)',
          loader: {
            background: 'var(--kiwi-elements-loader-background)',
            progress: 'var(--kiwi-elements-loader-progress)',
          },
          prompt: {
            background: 'var(--kiwi-elements-prompt-background)',
          },
          sidebar: {
            dropdownShadow: 'var(--kiwi-elements-sidebar-dropdownShadow)',
            buttonBackgroundDefault: 'var(--kiwi-elements-sidebar-buttonBackgroundDefault)',
            buttonBackgroundHover: 'var(--kiwi-elements-sidebar-buttonBackgroundHover)',
            buttonText: 'var(--kiwi-elements-sidebar-buttonText)',
          },
          cta: {
            background: 'var(--kiwi-elements-cta-background)',
            text: 'var(--kiwi-elements-cta-text)',
          },
          pay: {
            background: 'var(--kiwi-elements-pay-background)',
            backgroundActive: 'var(--kiwi-elements-pay-backgroundActive)',
            text: 'var(--kiwi-elements-pay-text)',
            textA: 'var(--kiwi-elements-pay-text-a)',
            textB: 'var(--kiwi-elements-pay-text-b)',
            textC: 'var(--kiwi-elements-pay-text-c)',
            price: 'var(--kiwi-elements-pay-text-c1)',
            priceActive: 'var(--kiwi-elements-pay-text-c2)',
            border: 'var(--kiwi-elements-pay-border)',
            priceBackground: 'var(--kiwi-elements-pay-price-background)',
            priceBackgroundActive: 'var(--kiwi-elements-pay-price-backgroundActive)',
            bordeActive: 'var(--kiwi-elements-pay-borderActive)',
            lineGradient: 'linear-gradient(270deg, #ff5900, #ff0601)',
            paymethodBorder: 'var(--kiwi-elements-pay-method-border)',
            paymethodBorderActive: 'var(--kiwi-elements-pay-method-borderActive)',
          },
          pricing: {
            transparent: 'var(--kiwi-pricing-transparent)',
            transparentHover: 'var(--kiwi-pricing-transparent-hover)',
            header: {
              text: 'var(--kiwi-pricing-header-text)',
              desc: 'var(--kiwi-pricing-header-subText)',
            },
            tab: {
              text: 'var(--kiwi-pricing-tab-normal)',
              textActive: 'var(--kiwi-pricing-tab-active)',
              textActiveTwo: 'var(--kiwi-pricing-tab-activeTwo)',
              bg: 'var(--kiwi-pricing-tab-bg)',
              bgActive: 'var(--kiwi-pricing-tab-bgActive)',
            },
            content: {
              bg: 'var(--kiwi-pricing-bg)',
              sideBg: 'var(--kiwi-pricing-side-bg)',
              sideTitle: 'var(--kiwi-pricing-side-text)',
              sideDesc: 'var(--kiwi-pricing-side-desc)',
              border: 'var(--kiwi-pricing-normal-border)',
              borderActive: 'var(--kiwi-pricing-normal-borderActive)',
              borderMenuActive: 'var(--kiwi-pricing-menu-border-active)',
              bgMenuActive: 'var(--kiwi-pricing-menu-bg-active)',
              textMenuActive: 'var(--kiwi-pricing-menu-text-active)',
              normal: 'var(--kiwi-pricing-normal-bg)',
              normalActive: 'var(--kiwi-pricing-normal-bg-active)',
              pricingBg: 'var(--kiwi-pricing-pricing-bg)',
              text: {
                1: 'var(--kiwi-pricing-content-1)',
                2: 'var(--kiwi-pricing-content-2)',
                3: 'var(--kiwi-pricing-content-3)',
              },
            },
            free: {
              title: 'var(--kiwi-pricing-free-title)',
              desc: 'var(--kiwi-pricing-free-desc)',
            },
            interests: {
              border: 'var(--kiwi-pricing-interests-border)',
              text: 'var(--kiwi-pricing-interests-text)',
              bg: 'var(--kiwi-pricing-interests-bg)',
            },
          },
          share: {
            header: {
              title: 'var(--kiwi-share-header-title)',
              subTitle: 'var(--kiwi-share-header-subTitle)',
            },
            content: {
              title: 'var(--kiwi-share-title)',
              subTitle: 'var(--kiwi-share-subTitle)',
              linkBorder: 'var(--kiwi-share-link-border)',
              linkBg: 'var(--kiwi-share-link-bg)',
              copyBg: 'var(--kiwi-share-copy-bg)',
              copyText: 'var(--kiwi-share-copy-text)',
            },
          },
          lynx: {
            // primary 按钮背景色
            backgroundCancel: 'var(--kiwi-elements-button-lynx-primary-cancel)',
            backgroundPrimary: 'var(--kiwi-elements-button-lynx-primary-background)',
            backgroundPrimaryActive: 'var(--kiwi-elements-button-lynx-primary-backgroundActive)',
            // default 按钮背景色
            backgroundDefault: 'var(--kiwi-elements-button-lynx-default-background)',
            backgroundDefaultActive: 'var(--kiwi-elements-button-lynx-default-backgroundActive)',
            backgroundPrimaryTrans: 'var(--kiwi-elements-button-lynx-primary-background-trans)',
            backgroundPrimaryTransActive: 'var(--kiwi-elements-button-lynx-primary-background-trans-2)',
            textDefault: 'var(--kiwi-elements-button-lynx-default-text)',
            // modal背景色
            modalPrentBackground: 'var(--kiwi-elements-button-lynx-modal-bg)',
            modalBorder: 'var(--kiwi-elements-modal-lynx-modal-border)',
          },
          generator: {
            bg: 'var(--kiwi-elements-generator-process-bg)',
            text: 'var(--kiwi-elements-generator-process-text)',
          },
          help: {
            bg: 'var(--kiwi-elements-helper-bg)',
            bgHover: 'var(--kiwi-elements-helper-bgHover)',
          },

          invite: {
            subTitle: 'var(--kiwi-invite-subtitle)',
            title: 'var(--kiwi-invite-title)',
            textSecond: 'var(--kiwi-invite-text-2)',
            border: 'var(--kiwi-invite-border-color)',
            bg: 'var(--kiwi-invite-bg)',
          },
          usercenter: {
            token: {
              th: 'var(--kiwi-usercenter-token-th)',
              border: 'var(--kiwi-usercenter-token-border)',
              borderActive: 'var(--kiwi-usercenter-token-border-active)',
            },
            redemption: {
              border: 'var(--kiwi-token-redemption-border)',
              btnBg: 'var(--kiwi-token-redemption-btn-bg)',
              btnBorder: 'var(--kiwi-token-redemption-btn-border)',
            },
            self: {
              border: 'var(--kiwi-usercenter-self-border)',
            },
          },
          application: {
            border: 'var(--kiwi-application-border)',
            tabActive: 'var(--kiwi-application-tab-active)',
            title: 'var(--kiwi-application-title)',
            titleActive: 'var(--kiwi-application-titleActive)',
            fieldBorder: 'var(--kiwi-application-field-border)',
            fieldBorderActive: 'var(--kiwi-application-field-borderActive)',
            cancel: 'var(--kiwi-application-cancel)',
            cancelBorder: 'var(--kiwi-application-cancel-border)',
            upload: 'var(--kiwi-application-upload-border)',
            extraText: 'var(--kiwi-application-upload-extraText)',
            selectText: 'var(--kiwi-application-upload-text)',
            selectBg: 'var(--kiwi-application-upload-select-bg)',
            selectBorder: 'var(--kiwi-application-upload-select-border)',
            fileBg: 'var(--kiwi-application-upload-file-bg)',
            fileBorder: 'var(--kiwi-application-upload-file-border)',
            listDownload: 'var(--kiwi-application-build-download)',
            listDownloadHover: 'var(--kiwi-application-build-downloadHover)',
          },
          case: {
            bg: 'var(--kiwi-case-item-bg)',
            border: 'var(--kiwi-case-item-border)',
        
          }
        },
      },
    },
  },
  transformers: [transformerDirectives()],
  presets: [
    presetUno({
      dark: {
        light: '[data-theme="light"]',
        dark: '[data-theme="dark"]',
      },
    }),
    presetIcons({
      warn: true,
      collections: {
        ...customIconCollection,
      },
    }),
  ],
});

/**
 * Generates an alpha palette for a given hex color.
 *
 * @param hex - The hex color code (without alpha) to generate the palette from.
 * @returns An object where keys are opacity percentages and values are hex colors with alpha.
 *
 * Example:
 *
 * ```
 * {
 *   '1': '#FFFFFF03',
 *   '2': '#FFFFFF05',
 *   '3': '#FFFFFF08',
 * }
 * ```
 */
function generateAlphaPalette(hex: string) {
  return [1, 2, 3, 4, 5, 10, 20, 30, 40, 50, 60, 70, 80, 85, 90, 95, 100].reduce(
    (acc, opacity) => {
      const alpha = Math.round((opacity / 100) * 255)
        .toString(16)
        .padStart(2, '0');

      acc[opacity] = `${hex}${alpha}`;

      return acc;
    },
    {} as Record<number, string>,
  );
}
