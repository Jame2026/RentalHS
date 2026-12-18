import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

function derive(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(
      password,
      salt,
      64,
      { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (error, key) => (error ? reject(error) : resolve(key)),
    );
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return ["scrypt-v1", salt.toString("hex"), key.toString("hex")].join("$");
}

export async function matchesPassword(password: string, stored: string | null) {
  const match = stored?.match(/^scrypt-v1\$([a-f0-9]{32})\$([a-f0-9]{128})$/);
  // Do the same expensive work for unknown users and accounts without passwords.
  const candidate = await derive(
    password,
    match ? Buffer.from(match[1], "hex") : Buffer.alloc(16),
  );
  return !!match && timingSafeEqual(candidate, Buffer.from(match[2], "hex"));
}
