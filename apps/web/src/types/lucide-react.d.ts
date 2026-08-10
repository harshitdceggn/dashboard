// The installed lucide-react release does not ship TypeScript declarations
// in this environment (dist/ contains no .d.ts files). The original
// prototype was plain JSX so this never surfaced. Ambient-declaring the
// module keeps icon imports usable without blocking the build; if a future
// lucide-react version restores bundled types, this file can be deleted.
declare module 'lucide-react';
