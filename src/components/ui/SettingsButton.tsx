import { memo } from 'react';
import { IconButton } from '~/components/ui/IconButton';
import { useTranslation } from 'react-i18next';

interface SettingsButtonProps {
  onClick: () => void;
}

export const SettingsButton = memo(({ onClick }: SettingsButtonProps) => {
  const { t } = useTranslation();
  return (
    <IconButton
      onClick={onClick}
      icon="i-ph:user-circle"
      size="xl"
      title={t('help.usercenter')}
      className="text-[#666] hover:text-kiwi-elements-textPrimary hover:bg-kiwi-elements-item-backgroundActive/10 transition-colors"
      id="product_setup"
    />
  );
});
