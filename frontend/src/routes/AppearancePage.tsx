import { Link } from 'react-router-dom';
import {
  ACCENT_PRESETS,
  DEFAULT_APPEARANCE,
  type ColorMode,
  type CornerStyle,
  type TextSize,
  useAppearance,
} from '../state/appearance.js';
import { IconPlus } from '../components/layout/icons.js';
import {
  saveLanguageSetting,
  systemLanguage,
  useLanguageSetting,
  useT,
  type LanguageSetting,
  type MessageKey,
} from '../i18n/index.js';

const MODES: Array<{ value: ColorMode; label: MessageKey }> = [
  { value: 'system', label: 'appearance.system' },
  { value: 'light', label: 'appearance.light' },
  { value: 'dark', label: 'appearance.dark' },
];

const CORNERS: Array<{ value: CornerStyle; label: MessageKey }> = [
  { value: 'round', label: 'appearance.corners.round' },
  { value: 'soft', label: 'appearance.corners.soft' },
  { value: 'square', label: 'appearance.corners.square' },
];

const TEXT_SIZES: Array<{ value: TextSize; label: MessageKey }> = [
  { value: 'compact', label: 'appearance.textSize.compact' },
  { value: 'normal', label: 'appearance.textSize.normal' },
  { value: 'large', label: 'appearance.textSize.large' },
];

// Language names are shown in their own language, so they stay findable
// whichever language the UI is currently in.
const LANGUAGES: Array<{ value: LanguageSetting; label?: string }> = [
  { value: 'system' },
  { value: 'de', label: 'Deutsch' },
  { value: 'en', label: 'English' },
];

const LIGHT = { bg: '#eef2f4', bar: '#ffffff', block: '#ffffff', line: '#d0d9de' };
const DARK = { bg: '#12181b', bar: '#1a2226', block: '#222b30', line: '#364247' };

function ModePreview({ mode, accent }: { mode: ColorMode; accent: string }) {
  const half = (c: typeof LIGHT, side: 'left' | 'right' | 'full') => {
    const clip = side === 'left' ? 'inset(0 50% 0 0)' : side === 'right' ? 'inset(0 0 0 50%)' : undefined;
    return (
      <div className="mode-preview" style={{ background: c.bg, gridArea: '1 / 1', clipPath: clip }}>
        <div className="mp-bar" style={{ background: c.bar, borderBottom: `1px solid ${c.line}` }}>
          <i style={{ background: accent }} />
          <i style={{ background: c.line }} />
          <i style={{ background: c.line }} />
        </div>
        <div className="mp-body">
          <i style={{ background: c.block, border: `1px solid ${c.line}` }} />
          <i style={{ background: c.block, border: `1px solid ${c.line}` }} />
        </div>
      </div>
    );
  };
  if (mode === 'system') {
    return (
      <div style={{ display: 'grid' }}>
        {half(LIGHT, 'left')}
        {half(DARK, 'right')}
      </div>
    );
  }
  return half(mode === 'dark' ? DARK : LIGHT, 'full');
}

/** "Appearance": how the app itself looks and which language its UI uses
 * (not the CV -- that's "CV designs", and a CV's content language is
 * chosen per application). Changes apply immediately and are kept on this
 * device. */
export default function AppearancePage() {
  const [appearance, update] = useAppearance();
  const { t } = useT();
  const languageSetting = useLanguageSetting();
  const systemLanguageName = systemLanguage() === 'en' ? 'English' : 'Deutsch';
  const isPreset = ACCENT_PRESETS.some((p) => p.value.toLowerCase() === appearance.accent.toLowerCase());

  return (
    <section>
      <div className="page-header">
        <div>
          <h2>{t('nav.appearance')}</h2>
          <p>
            {t('appearance.intro')} <Link to="/themes">{t('nav.cvDesigns')}</Link>.
          </p>
        </div>
      </div>

      <div className="card settings">
        <div className="settings-row">
          <div>
            <h3>{t('appearance.language')}</h3>
            <p>{t('appearance.languageHint')}</p>
          </div>
          <div className="seg" role="group" aria-label={t('appearance.language')}>
            {LANGUAGES.map((l) => (
              <button
                key={l.value}
                type="button"
                aria-pressed={languageSetting === l.value}
                onClick={() => saveLanguageSetting(l.value)}
              >
                {l.label ?? t('appearance.languageSystem', { language: systemLanguageName })}
              </button>
            ))}
          </div>
        </div>

        <div className="settings-row">
          <div>
            <h3>{t('appearance.mode')}</h3>
            <p>{t('appearance.modeHint')}</p>
          </div>
          <div className="mode-cards" role="radiogroup" aria-label={t('appearance.mode')}>
            {MODES.map((m) => (
              <button
                key={m.value}
                type="button"
                role="radio"
                aria-checked={appearance.mode === m.value}
                className="mode-card"
                onClick={() => update({ mode: m.value })}
              >
                <ModePreview mode={m.value} accent={appearance.accent} />
                {t(m.label)}
              </button>
            ))}
          </div>
        </div>

        <div className="settings-row">
          <div>
            <h3>{t('appearance.accent')}</h3>
            <p>{t('appearance.accentHint')}</p>
          </div>
          <div className="swatches" role="radiogroup" aria-label={t('appearance.accent')}>
            {ACCENT_PRESETS.map((p) => (
              <button
                key={p.value}
                type="button"
                role="radio"
                className="swatch"
                aria-checked={appearance.accent.toLowerCase() === p.value.toLowerCase()}
                aria-label={t(p.name)}
                title={t(p.name)}
                style={{ background: p.value }}
                onClick={() => update({ accent: p.value })}
              />
            ))}
            <label className="custom-color" title={t('appearance.customColorTitle')}>
              <span className={isPreset ? 'color-ring' : 'color-ring active'}>
                <input
                  id="appearance-custom-accent"
                  type="color"
                  value={appearance.accent}
                  aria-label={t('appearance.customAccent')}
                  onChange={(e) => update({ accent: e.target.value })}
                />
              </span>
              {t('appearance.customColor')}
            </label>
          </div>
        </div>

        <div className="settings-row">
          <div>
            <h3>{t('appearance.corners')}</h3>
            <p>{t('appearance.cornersHint')}</p>
          </div>
          <div className="seg" role="group" aria-label={t('appearance.corners')}>
            {CORNERS.map((c) => (
              <button key={c.value} type="button" aria-pressed={appearance.corners === c.value} onClick={() => update({ corners: c.value })}>
                {t(c.label)}
              </button>
            ))}
          </div>
        </div>

        <div className="settings-row">
          <div>
            <h3>{t('appearance.textSize')}</h3>
            <p>{t('appearance.textSizeHint')}</p>
          </div>
          <div className="seg" role="group" aria-label={t('appearance.textSize')}>
            {TEXT_SIZES.map((size) => (
              <button key={size.value} type="button" aria-pressed={appearance.textSize === size.value} onClick={() => update({ textSize: size.value })}>
                {t(size.label)}
              </button>
            ))}
          </div>
        </div>

        <div className="settings-row">
          <div>
            <h3>{t('common.preview')}</h3>
            <p>{t('appearance.previewHint')}</p>
          </div>
          <div className="preview-box">
            <button type="button" className="btn-primary" tabIndex={-1}>
              {t('common.save')}
            </button>
            <button type="button" tabIndex={-1}>
              <IconPlus />
              {t('entries.add')}
            </button>
            <input type="text" readOnly value={t('appearance.sampleValue')} aria-label={t('appearance.sampleField')} tabIndex={-1} />
            <label className="switch">
              <input type="checkbox" checked readOnly tabIndex={-1} />
              {t('common.visible')}
            </label>
          </div>
        </div>

        <div className="settings-row">
          <div />
          <div>
            <button type="button" className="btn-ghost" onClick={() => update(DEFAULT_APPEARANCE)}>
              {t('appearance.reset')}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
