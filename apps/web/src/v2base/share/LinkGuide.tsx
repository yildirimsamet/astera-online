import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { SHARE_ART } from '../../ui/assets.js';
import { LinkIcon, line, ShareDots } from './LinkIcons.js';
import { ShareDrone } from './ShareTrack.js';

const ROW = [
  <path key="reply" d="M20 11.5a7.5 7.5 0 0 1-11 6.6L4.5 19.5 6 15.6a7.5 7.5 0 1 1 14-4.1Z" />,
  <path key="repost" d="m4 9 3-3 3 3M7 6v9a2 2 0 0 0 2 2h4M20 15l-3 3-3-3M17 18V9a2 2 0 0 0-2-2h-4" />,
  <path key="like" d="M12 20S4 15.2 4 9.6A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 8 2.2C20 15.2 12 20 12 20Z" />,
  <path key="keep" d="M7 4h10v16l-5-4-5 4Z" />,
];

/**
 * WHERE X KEEPS A POST'S LINK (owner 2026-12-25), shown rather than told: the commander's own post, its share icon tapped,
 * then "Copy link" in the menu that opens. The words beside it say the same.
 */
export function LinkGuide({ film, commander }: { film: ReactNode; commander: string }) {
  const { t } = useTranslation();
  return (
    <div className="link-guide" aria-hidden="true">
      <div className="link-guide__who"><span>{commander.slice(0, 1).toLocaleUpperCase()}</span><b>{commander}</b></div>
      <div className="link-guide__film">{film ?? <ShareDrone src={SHARE_ART.drone} />}</div>
      <div className="link-guide__row">{ROW.map((icon) => <span key={icon.key}>{line(icon)}</span>)}<span data-share><ShareDots /><i className="link-guide__finger" /></span></div>
      <div className="link-guide__menu">
        <span><i><ShareDots /></i></span>
        <span data-copy><i><LinkIcon /><i className="link-guide__finger" /></i>{t('share.copyLink')}</span>
      </div>
    </div>
  );
}
