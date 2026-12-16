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

export function nextWalkAction(history: string[], currentFocusSelector?: string): WalkDecision {
  const recentTabs = history.slice(-3).filter(key => key === 'Tab').length;
  if (recentTabs >= 3) {
    return { action: 'press_key', key: 'Escape', reason: 'Three Tabs in a row: press Escape to test that an open panel or dialog can be closed.' };
  }
  if (currentFocusSelector && ACTIVATABLE.test(currentFocusSelector)) {
    return { action: 'press_key', key: 'Enter', reason: 'A button has focus: activate it with Enter to observe what changes.' };
  }
  return { action: 'press_key', key: 'Tab', reason: 'Move focus forward with Tab.' };
}
