import { useTranslation } from 'react-i18next';
import WithTooltip from '../ui/Tooltip';
import { classNames } from '~/utils/classNames';

export interface ViewButtonProps {
  tooltip: string;
  active?: boolean;
  iconClassName: string;
  disabled: boolean;
  handlerClick: () => void;
  id?: string;
}

const ViewButton = ({ tooltip, iconClassName, active = false, disabled, handlerClick,  id }: ViewButtonProps) => {
  const { t } = useTranslation();

  return (
    <WithTooltip tooltip={tooltip}>
      <div
        className={classNames('viewEditorContainer p-1.5 rounded-md cursor-pointer', {
          'bg-[#e8e9eb] dark:bg-[#35383c]': disabled || active,
          'hover:bg-[#e8e9eb] hover:dark:hover:bg-[#35383c]': !disabled,
        })}
        onClick={handlerClick}
        id={id}
      >
        <div className={classNames(`${iconClassName} text-[16px]`)}></div>
      </div>
    </WithTooltip>
  );
};

export default ViewButton;
