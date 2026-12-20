import { createContext, useContext, type PointerEvent } from 'react';

export interface DragProps {
  onPointerDown: (event: PointerEvent<HTMLElement>) => void;
  onPointerMove: (event: PointerEvent<HTMLElement>) => void;
  onPointerUp: (event: PointerEvent<HTMLElement>) => void;
  onPointerCancel: (event: PointerEvent<HTMLElement>) => void;
  onLostPointerCapture: (event: PointerEvent<HTMLElement>) => void;
}

export interface BottomSheetContextValue {
  titleId: string;
  descriptionId: string;
  registerTitle: (mounted: boolean) => void;
  registerDescription: (mounted: boolean) => void;
  requestClose: () => void;
  dragProps: DragProps;
}

export const BottomSheetContext = createContext<BottomSheetContextValue | null>(null);

export const useBottomSheet = (): BottomSheetContextValue => {
  const context = useContext(BottomSheetContext);
  if (!context) {
    throw new Error('Компоненты BottomSheet.* должны использоваться внутри <BottomSheet>.');
  }
  return context;
};

