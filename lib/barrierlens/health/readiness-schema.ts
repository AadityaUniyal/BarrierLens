export function containsRequiredNames(rows: Array<Record<string, string>>, key: string, required: string[]): boolean {
  const found = new Set(rows.map(row => row[key]));
  return required.every(name => found.has(name));
}
