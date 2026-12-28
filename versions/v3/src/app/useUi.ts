import { useSyncExternalStore } from 'react';
import { ui, type Ui } from '@/game/store';

export const useUi = (): Ui => useSyncExternalStore(ui.watch, ui.get, ui.get);
