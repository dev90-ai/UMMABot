/** Deep clone for plain JSON data (Hermes may not provide structuredClone). */
export const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
