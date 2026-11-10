import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { HudSlot } from './HudLayout';

interface Props {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Accessible name (defaults to the title when it is a string). */
  label?: string;
  onClose: () => void;
  className?: string;
  children: ReactNode;
}

/**
 * A panel in the right column under the HUD (building, tile info, send march, dev tools).
 * Every drawer has the same header: title, fold/unfold, and close. Open drawers share the
 * column height and each scrolls on its own, so they never cover each other.
 */
export function Drawer({ title, subtitle, label, onClose, className = '', children }: Props) {
  const { t } = useTranslation();
  const [collapsed, setCollapsed] = useState(false);
  return (
    <HudSlot name="drawers">
      <aside
        className={`panel drawer ${className}`}
        data-collapsed={collapsed ? 'true' : 'false'}
        aria-label={label ?? (typeof title === 'string' ? title : undefined)}
      >
        <header className="panel-header drawer-header">
          <div className="drawer-title">
            <h2>{title}</h2>
            {subtitle && <p className="hud-muted">{subtitle}</p>}
          </div>
          <div className="drawer-actions">
            <button
              type="button"
              className="icon-button"
              onClick={() => setCollapsed(!collapsed)}
              aria-expanded={!collapsed}
              aria-label={t(collapsed ? 'common.expand' : 'common.collapse')}
              title={t(collapsed ? 'common.expand' : 'common.collapse')}
            >
              {collapsed ? '▸' : '▾'}
            </button>
            <button type="button" className="icon-button" onClick={onClose} aria-label={t('common.close')} title={t('common.close')}>
              ×
            </button>
          </div>
        </header>
        {!collapsed && <div className="drawer-body">{children}</div>}
      </aside>
    </HudSlot>
  );
}
