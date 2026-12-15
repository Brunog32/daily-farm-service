// Política por dispositivo (plan 5.1): las acciones administrativas son solo de escritorio (> 1366 px).
export const deviceClassForWidth = (width) => (width > 1366 ? 'desktop' : width > 1024 ? 'tablet' : 'mobile');
