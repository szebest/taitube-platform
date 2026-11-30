import type { Translator } from '@kit/i18n';
import { useIntlBindings } from './intl-context';

export function useT(): Translator {
  return useIntlBindings('useT').translator;
}
