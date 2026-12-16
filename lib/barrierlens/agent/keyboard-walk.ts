/**
 * The step policy for the observation walk that follows the keyboard sweep.
 *
 * It is deterministic on purpose: the same page always gets the same key presses, so a finding
 * can be reproduced and two runs can be compared. The walk exists to trigger state changes
 * (submitting forms, opening dialogs) that the silent-change and dialog checks then observe.
 */
export interface WalkDecision {
  action: 'press_key';
  key: 'Tab' | 'Enter' | 'Escape';
  reason: string;
}

const ACTIVATABLE = /button|submit|confirm/i;

/**
 * Activate each button once (pressing Enter again on the same control only repeats the change), test
 * Escape after three Tabs in a row, and otherwise move forward. Activation comes first so a short walk
 * still reaches the dialogs and forms that buttons open.
 */
export function nextWalkAction(history: string[], currentFocusSelector?: string, activated: ReadonlySet<string> = new Set()): WalkDecision {
  if (currentFocusSelector && ACTIVATABLE.test(currentFocusSelector) && !activated.has(currentFocusSelector)) {
    return { action: 'press_key', key: 'Enter', reason: 'A button has focus: activate it with Enter to observe what changes.' };
  }
  const recentTabs = history.slice(-3).filter(key => key === 'Tab').length;
  if (recentTabs >= 3) {
    return { action: 'press_key', key: 'Escape', reason: 'Three Tabs in a row: press Escape to test that an open panel or dialog can be closed.' };
  }
  return { action: 'press_key', key: 'Tab', reason: 'Move focus forward with Tab.' };
}
