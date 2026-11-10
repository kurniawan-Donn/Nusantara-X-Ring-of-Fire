import { hash, verify, type Options } from '@node-rs/argon2';

/** Cost parameters of argon2id. Production never passes these: the library defaults apply. */
export type PasswordHashOptions = Pick<Options, 'memoryCost' | 'timeCost' | 'parallelism'>;

/**
 * Cheap parameters for tests only (argon2id still; the hash records its own parameters, so
 * verification is unaffected). Never use outside tests.
 */
export const TEST_PASSWORD_HASH_OPTIONS: PasswordHashOptions = { memoryCost: 1024, timeCost: 1, parallelism: 1 };

export interface PasswordHasher {
  hash: (password: string) => Promise<string>;
  verify: (passwordHash: string, password: string) => Promise<boolean>;
  /**
   * Burns roughly the same time as a real verification. Used when the username does not exist,
   * so response timing does not reveal which usernames are registered.
   */
  verifyAgainstDummy: (password: string) => Promise<false>;
}

/**
 * Password hashing with argon2id. Without `options`, @node-rs/argon2's defaults apply
 * (OWASP-recommended parameters); tests may pass cheaper ones through `buildApp`.
 */
export function createPasswordHasher(options?: PasswordHashOptions): PasswordHasher {
  const doHash = (password: string) => (options ? hash(password, options) : hash(password));
  const doVerify = async (passwordHash: string, password: string) => {
    try {
      return await verify(passwordHash, password);
    } catch {
      return false;
    }
  };
  let dummyHash: Promise<string> | undefined;
  return {
    hash: doHash,
    verify: doVerify,
    async verifyAgainstDummy(password) {
      dummyHash ??= doHash('dummy-password-for-timing');
      await doVerify(await dummyHash, password);
      return false;
    },
  };
}
