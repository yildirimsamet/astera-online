import { useTranslation } from 'react-i18next';
import { Fold } from '../game-ui/index.js';
import { RULE_TOPICS, rulesFacts } from './rulesFacts.js';
import './v2base.css';

/** "NASIL ÇALIŞIR?" (owner 2026-12-22, D12-1): the rules the player decides by, six headings, the first one open. */
export function RulesPage() {
  const { t } = useTranslation();
  const facts = rulesFacts();
  return (
    <section data-menu-group className="grid gap-2">
      {RULE_TOPICS.map(({ id, glyph, lines }, i) => (
        <Fold key={id} glyph={glyph} title={t(`base2.rules.${id}.title`)} open={i === 0}>
          <ul className="v2-rules">
            {lines.map((line) => <li key={line}>{t(`base2.rules.${id}.${line}` as 'base2.rules.shield.small', facts)}</li>)}
          </ul>
        </Fold>
      ))}
    </section>
  );
}
