export function unreachable(message: string): never;
export function unreachable(message: string, bool: true): void;
export function unreachable(message: string, bool?: true): void | never {
  if (bool) {
    console.error(new Error(`Unreachable: ${message}`));
  } else {
    throw new Error(`Unreachable: ${message}`);
  }
}
