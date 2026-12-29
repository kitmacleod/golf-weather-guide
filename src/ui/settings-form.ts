// The tee time, round length, wind limit and unit.
import { saveSettings } from '../state.ts';
import { clock } from '../time.ts';
import { $ } from './html.ts';
import type { State } from '../types.ts';

const FIRST_TEE = 6;
const LAST_TEE = 20;
const SELECTS = ['tee', 'len', 'max', 'unit'] as const;
/** The wind limit starts on the middle choice; the others start on the one index.html selects. */
const DEFAULT_MAX = '20';

export function setUpSettingsForm(state: State, redraw: () => void): void {
  const teeTimes = Array.from({ length: LAST_TEE - FIRST_TEE + 1 }, (_, i) => FIRST_TEE + i);
  $('tee').innerHTML =
    '<option value="any">Best time in daylight</option>' +
    teeTimes.map((hour) => `<option value="${hour}">${clock(hour)}</option>`).join('');

  for (const id of SELECTS) {
    const select = $<HTMLSelectElement>(id);
    const saved = state.settings[id];
    const isOption = [...select.options].some((option) => option.value === saved);
    if (isOption) select.value = saved;
    else if (id === 'max') select.value = DEFAULT_MAX;
    state.settings[id] = select.value;

    select.addEventListener('change', () => {
      state.settings[id] = select.value;
      saveSettings(state);
      redraw();
    });
  }
}
