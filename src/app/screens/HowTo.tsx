import { t, tlist } from '../../i18n';
import { Screen } from '../components/Screen';
import { back } from '../router';

export function HowTo() {
  return (
    <Screen title={t('howto.title')} large back={{ label: t('nav.back'), onClick: () => back() }}>
      <div class="content howto">
        {tlist('howto.body').map((p, i) => (
          <div class="howto-step" key={i}>
            <span class="howto-num">{i + 1}</span>
            <p>{p}</p>
          </div>
        ))}
      </div>
    </Screen>
  );
}
