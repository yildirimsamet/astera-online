import { REFERRAL } from '@astera/rules';
import './invites.css';

/** The gems a friend gets, to be seen: the words beside them already say how many. */
export function InviteGift() {
  return <span className="gk-invite__gift" aria-hidden="true">
    <img src="/assets/v2base/invites/gems-100.webp" alt="" draggable={false} />
    <b className="gk-display gk-num gk-outlined">+{REFERRAL.friendGems}</b>
  </span>;
}
