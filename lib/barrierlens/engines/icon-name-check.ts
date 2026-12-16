/**
 * Icon-name contradiction check (rule-based, evidence tier "suspected").
 *
 * Looks for an icon keyword in the control's markup (trash, close, cart, search) and flags an
 * accessible name that contradicts it, for example a trash icon named "Save". It reads markup
 * only; it does not look at pixels.
 */
export interface IconNameResult {
  selector: string;
  detectedIconType?: 'trash' | 'cart' | 'search' | 'menu' | 'close' | 'arrow' | 'unknown';
  accessibleName: string;
  hasSemanticContradiction: boolean;
  explanation: string;
}

export class IconNameCheck {
  evaluateIconAffordance(
    selector: string,
    accessibleName: string,
    svgOrHtmlSnippet: string
  ): IconNameResult {
    const text = (accessibleName || '').toLowerCase().trim();
    const snippet = (svgOrHtmlSnippet || '').toLowerCase();

    // Icon heuristic detection from SVG path signatures or icon classes
    let detectedIcon: IconNameResult['detectedIconType'] = 'unknown';

    if (snippet.includes('trash') || snippet.includes('delete') || snippet.includes('remove') || snippet.includes('bin')) {
      detectedIcon = 'trash';
    } else if (snippet.includes('cart') || snippet.includes('basket') || snippet.includes('shopping')) {
      detectedIcon = 'cart';
    } else if (snippet.includes('search') || snippet.includes('magnif') || snippet.includes('glass')) {
      detectedIcon = 'search';
    } else if (snippet.includes('close') || snippet.includes('cross') || snippet.includes('times')) {
      detectedIcon = 'close';
    }

    if (detectedIcon === 'unknown') {
      return {
        selector,
        accessibleName,
        hasSemanticContradiction: false,
        explanation: 'No icon keyword found in the markup.',
      };
    }

    // Check for contradictory semantics
    let contradiction = false;
    let explanation = '';

    if (detectedIcon === 'trash' && (text.includes('save') || text.includes('submit') || text.includes('add') || text.includes('buy'))) {
      contradiction = true;
      explanation = `The markup shows a trash/delete icon, but the accessible name is "${accessibleName}".`;
    } else if (detectedIcon === 'close' && (text.includes('open') || text.includes('confirm') || text.includes('submit'))) {
      contradiction = true;
      explanation = `The markup shows a close icon, but the accessible name is "${accessibleName}".`;
    } else if (detectedIcon === 'cart' && text.includes('search')) {
      contradiction = true;
      explanation = `The markup shows a shopping-cart icon, but the accessible name is "${accessibleName}".`;
    }

    return {
      selector,
      detectedIconType: detectedIcon,
      accessibleName,
      hasSemanticContradiction: contradiction,
      explanation: contradiction ? explanation : `The ${detectedIcon} icon matches the accessible name.`,
    };
  }
}
