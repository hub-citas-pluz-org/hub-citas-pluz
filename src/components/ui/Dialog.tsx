/* Ventana modal y panel lateral accesibles (Radix Dialog: foco atrapado, Escape para cerrar). */
import * as RD from '@radix-ui/react-dialog';
import type { ReactNode } from 'react';
import { Icon } from './Icon';

export function Modal({ open, onClose, title, subtitle, children, footer }: { open: boolean; onClose: () => void; title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <RD.Root open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <RD.Portal>
        <RD.Overlay className="modal-back" />
        <RD.Content className="modal" aria-describedby={undefined}>
          <div className="modal-head">
            <div>
              <RD.Title asChild><h2>{title}</h2></RD.Title>
              {subtitle ? <p className="muted">{subtitle}</p> : null}
            </div>
            <RD.Close className="btn btn-icon" aria-label="Cerrar"><Icon name="x" /></RD.Close>
          </div>
          <div className="modal-body">{children}</div>
          {footer ? <div className="modal-foot">{footer}</div> : null}
        </RD.Content>
      </RD.Portal>
    </RD.Root>
  );
}

export function Drawer({ open, onClose, header, children, footer }: { open: boolean; onClose: () => void; header: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <RD.Root open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <RD.Portal>
        <RD.Overlay className="drawer-back" />
        <RD.Content className="drawer" aria-describedby={undefined}>
          <div className="drawer-head">
            <div>{header}</div>
            <RD.Close className="btn btn-icon" aria-label="Cerrar detalle"><Icon name="x" /></RD.Close>
          </div>
          <div className="drawer-body">{children}</div>
          {footer ? <div className="drawer-foot">{footer}</div> : null}
        </RD.Content>
      </RD.Portal>
    </RD.Root>
  );
}

export const DialogTitle = RD.Title;
