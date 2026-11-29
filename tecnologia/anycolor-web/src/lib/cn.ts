/** Une clases CSS ignorando valores vacíos. */
export const cn = (...clases: Array<string | false | null | undefined>) => clases.filter(Boolean).join(' ');
