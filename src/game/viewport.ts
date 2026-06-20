interface ViewportWindow {
  innerHeight: number;
}

interface ViewportDocument {
  documentElement: {
    style: {
      setProperty: (name: string, value: string) => void;
    };
  };
}

export function syncViewportHeightVariable(
  viewportWindow: ViewportWindow = window,
  viewportDocument: ViewportDocument = document,
): void {
  const height = Math.max(1, Math.round(viewportWindow.innerHeight));
  viewportDocument.documentElement.style.setProperty("--app-height", `${height}px`);
}
