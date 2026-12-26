// The tee time, round length, wind limit and unit.
import { saveSettings } from '../state.js';
import { clock } from '../time.js';
import { $ } from './html.js';

const FIRST_TEE = 6;
const LAST_TEE = 20;
const DEFAULTS = { max: '20' };

export function setUpSettingsForm(state, redraw) {
  const teeTimes = Array.from({ length: LAST_TEE - FIRST_TEE + 1 }, (_, i) => FIRST_TEE + i);
  $('tee').innerHTML =
    '<option value="any">Best time in daylight</option>' +
    teeTimes.map((hour) => `<option value="${hour}">${clock(hour)}</option>`).join('');

  for (const id of ['tee', 'len', 'max', 'unit']) {
    const select = $(id);
    const saved = state.settings[id];
    const isOption = [...select.options].some((option) => option.value === saved);
    if (isOption) select.value = saved;
    else if (DEFAULTS[id]) select.value = DEFAULTS[id];
    state.settings[id] = select.value;

    select.addEventListener('change', () => {
      state.settings[id] = select.value;
      saveSettings(state);
      redraw();
    });
  }
}
