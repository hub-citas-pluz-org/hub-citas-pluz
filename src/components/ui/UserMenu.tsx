/* Menú de usuario: muestra la cuenta y la acción "Cerrar sesión". */
import * as DM from '@radix-ui/react-dropdown-menu';
import { initials } from '../../lib/utils/format';
import { Icon } from './Icon';

export function UserMenu({ name, detail, onLogout }: { name: string; detail: string; onLogout: () => void }) {
  return (
    <DM.Root>
      <DM.Trigger className="user-btn" aria-label={'Menú de usuario: ' + name}>
        <span className="avatar" aria-hidden="true">{initials(name)}</span>
        <span className="who-text">{name}</span>
      </DM.Trigger>
      <DM.Portal>
        <DM.Content className="menu" align="end" sideOffset={8}>
          <DM.Label className="menu-label"><strong>{name}</strong>{detail}</DM.Label>
          <DM.Separator className="menu-sep" />
          <DM.Item className="menu-item" onSelect={onLogout}><Icon name="logout" />Cerrar sesión</DM.Item>
        </DM.Content>
      </DM.Portal>
    </DM.Root>
  );
}
