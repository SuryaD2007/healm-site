// Supply-chain rules for package-lock.json and package.json (tests/lockfile.test.ts). Pure: takes the parsed files
// and returns one line per problem, starting with the package path or dependency it is about.
export const LOCKFILE_VERSION = 3;
export const REGISTRY = 'https://registry.npmjs.org/';

export interface LockEntry {
  version?: string;
  resolved?: string;
  integrity?: string;
  link?: boolean;
  inBundle?: boolean;
}
export interface Lockfile {
  lockfileVersion?: number;
  packages?: Record<string, LockEntry>;
}
export interface Overrides {
  [name: string]: string | Overrides;
}
export interface Manifest {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  overrides?: Overrides;
}

export function checkLockfile(lock: Lockfile): string[] {
  const out: string[] = [];
  if (lock.lockfileVersion !== LOCKFILE_VERSION) {
    out.push(`package-lock.json: lockfileVersion is ${lock.lockfileVersion}, not ${LOCKFILE_VERSION}`);
  }
  const entries = Object.entries(lock.packages ?? {}).filter(([path]) => path !== '');
  if (entries.length === 0) out.push('package-lock.json: no packages to check');
  for (const [path, e] of entries) {
    // A link points at a local folder. A bundled package ships inside its parent's tarball, which the parent's
    // integrity covers, so npm writes neither field for it. Nothing else is exempt.
    if (e.link === true || e.inBundle === true) continue;
    if (!e.resolved) out.push(`${path}: no resolved`);
    else if (!e.resolved.startsWith(REGISTRY)) out.push(`${path}: resolved is ${e.resolved}, not from ${REGISTRY}`);
    if (!e.integrity) out.push(`${path}: no integrity`);
    else if (!e.integrity.startsWith('sha512-')) out.push(`${path}: integrity is ${e.integrity}, not sha512`);
  }
  return out;
}

/** A version, range, tag or npm: alias. The first three never hold a "/" or ":", while every URL, git, file: and
 *  user/repo spec does; a bare tarball name is a local file to npm. */
function isRegistrySpec(spec: string): boolean {
  if (spec.startsWith('npm:')) return true;
  return !/[/:$]/.test(spec) && !/\.(tgz|tar|tar\.gz)$/i.test(spec);
}

export function checkSpecs(pkg: Manifest): string[] {
  const out: string[] = [];
  const check = (where: string, spec: string) => {
    if (!isRegistrySpec(spec)) out.push(`${where}: "${spec}" is not a registry version`);
  };
  for (const field of ['dependencies', 'devDependencies'] as const) {
    for (const [name, spec] of Object.entries(pkg[field] ?? {})) check(`${field} > ${name}`, spec);
  }
  const topLevel = new Set([...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.devDependencies ?? {})]);
  const walk = (overrides: Overrides, parent: string) => {
    for (const [name, value] of Object.entries(overrides)) {
      const where = `${parent} > ${name}`;
      if (typeof value !== 'string') walk(value, where);
      else if (value.startsWith('$')) {
        // "$name" means "the version the top-level dependency asks for", which is checked above.
        if (!topLevel.has(value.slice(1))) out.push(`${where}: "${value}" names no top-level dependency`);
      } else check(where, value);
    }
  };
  walk(pkg.overrides ?? {}, 'overrides');
  return out;
}
