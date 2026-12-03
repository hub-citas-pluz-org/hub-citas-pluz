import { Icon, type IconName } from './Icon';

export function Empty({ title, text, icon = 'calendar' }: { title: string; text: string; icon?: IconName }) {
  return (
    <div className="empty">
      <Icon name={icon} />
      <p className="empty-title">{title}</p>
      <p>{text}</p>
    </div>
  );
}
