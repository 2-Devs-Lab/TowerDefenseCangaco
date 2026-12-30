/**
 * Botão/modal de Configurações: música e som com volume separado,
 * acessibilidade e qualidade gráfica. Quem persiste/aplica é o main
 * via onChange(partial); aqui só a interface.
 */
export class SettingsModal {
  constructor({ onChange, getSettings }) {
    this.onChange = onChange;
    this.getSettings = getSettings;
    this.root = document.createElement('div');
    this.root.className = 'modal-backdrop hidden';
    this.root.id = 'settings-modal';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', 'Configurações');
    document.getElementById('game-root')?.appendChild(this.root);
    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) this.close();
    });
  }

  open() {
    this.render();
    this.root.classList.remove('hidden');
    this.root.querySelector('[data-settings-close]')?.focus();
  }

  close() {
    this.root.classList.add('hidden');
  }

  get isOpen() {
    return !this.root.classList.contains('hidden');
  }

  render() {
    const s = this.getSettings();
    const pct = (v) => Math.round((Number(v) || 0) * 100);
    const check = (key, label, hint) => `
      <label class="settings-row settings-check">
        <span><strong>${label}</strong><small>${hint}</small></span>
        <input type="checkbox" data-setting="${key}" ${s[key] ? 'checked' : ''} />
      </label>`;
    const select = (key, label, hint, options) => `
      <label class="settings-row">
        <span><strong>${label}</strong><small>${hint}</small></span>
        <select data-setting="${key}" aria-label="${label}">
          ${options
            .map(
              ([value, text]) =>
                `<option value="${value}" ${s[key] === value ? 'selected' : ''}>${text}</option>`
            )
            .join('')}
        </select>
      </label>`;

    this.root.innerHTML = `
      <div class="cordel-panel modal-box settings-box">
        <div class="modal-header">
          <div class="modal-title">⚙️ Configurações</div>
          <button type="button" class="cordel-btn" data-settings-close aria-label="Fechar configurações">✕ Fechar</button>
        </div>
        <div class="settings-body">
          <h3>🪗 Música e som</h3>
          <label class="settings-row settings-slider">
            <span><strong>Música</strong><small>Volume do baião do acampamento e da batalha</small></span>
            <span class="settings-slider-wrap">
              <input type="range" min="0" max="100" step="1" value="${pct(s.musicVolume)}" data-setting="musicVolume" aria-label="Volume da música" />
              <output data-volume-output="musicVolume">${pct(s.musicVolume)}%</output>
            </span>
          </label>
          <label class="settings-row settings-slider">
            <span><strong>Som</strong><small>Volume de tiros, moedas e efeitos</small></span>
            <span class="settings-slider-wrap">
              <input type="range" min="0" max="100" step="1" value="${pct(s.sfxVolume)}" data-setting="sfxVolume" aria-label="Volume do som" />
              <output data-volume-output="sfxVolume">${pct(s.sfxVolume)}%</output>
            </span>
          </label>
          ${check('music', 'Música ligada', 'Desliga só a trilha, sem mexer nos efeitos')}
          ${check('muted', 'Mudo geral', 'Silencia música e efeitos de uma vez')}
          ${check('vibration', 'Vibração', 'Vibra ao perder vida e na vitória (celular)')}

          <h3>♿ Acessibilidade</h3>
          ${select('textScale', 'Tamanho do texto', 'Botões, painéis e cartas maiores', [
            ['normal', 'Normal'],
            ['large', 'Grande'],
            ['xlarge', 'Extragrande'],
          ])}
          ${check('highContrast', 'Alto contraste', 'Texto e bordas mais fortes nos painéis')}
          ${check('colorblind', 'Cores para daltonismo', 'Prévia de posicionamento azul/laranja e interface ajustada')}
          ${check('reduceMotion', 'Menos movimento', 'Reduz animações da interface e do banner')}

          <h3>🎮 Jogo e gráficos</h3>
          ${select(
            'qualityMode',
            'Qualidade gráfica',
            'Automática ajusta pelo FPS; fixa trava no degrau',
            [
              ['auto', 'Automática'],
              ['high', 'Alta'],
              ['medium', 'Média'],
              ['low', 'Baixa (mais leve)'],
            ]
          )}
          ${select('defaultSpeed', 'Velocidade padrão', 'Velocidade ao entrar na batalha', [
            ['1', '1x'],
            ['2', '2x'],
            ['4', '4x'],
            ['6', '6x'],
          ])}
          ${check('autoCall', 'Chamar onda sozinho', 'Auto-call entre ondas (sem bônus de antecipação)')}

          <p class="settings-note">As configurações ficam salvas neste aparelho e na sua conta quando você está logado.</p>
        </div>
      </div>`;

    this.root.querySelector('[data-settings-close]')?.addEventListener('click', () => this.close());
    for (const input of this.root.querySelectorAll('[data-setting]')) {
      const key = input.dataset.setting;
      const apply = () => {
        let value;
        if (input.type === 'checkbox') value = input.checked;
        else if (input.type === 'range') {
          value = Number(input.value) / 100;
          const out = this.root.querySelector(`[data-volume-output="${key}"]`);
          if (out) out.textContent = `${input.value}%`;
        } else if (key === 'defaultSpeed') value = Number(input.value);
        else value = input.value;
        this.onChange({ [key]: value });
      };
      input.addEventListener(input.type === 'range' ? 'input' : 'change', apply);
    }
  }
}
