import PocketBase, { BaseAuthStore, ClientResponseError, type SendOptions } from "pocketbase";

const PB_URL =
  process.env.NEXT_PUBLIC_POCKETBASE_URL ?? "http://127.0.0.1:8090";

let cachedPB: PocketBase | null = null;

export async function getServerPB(): Promise<PocketBase> {
  if (cachedPB?.authStore.isValid) {
    return cachedPB;
  }

  const pb = new PocketBase(PB_URL);
  pb.autoCancellation(false);

  const email = process.env.PB_ADMIN_EMAIL;
  const password = process.env.PB_ADMIN_PASSWORD;

  if (email && password) {
    // Signs in on a separate client: PocketBase answers 401 to any request that
    // carries a revoked token, including the sign-in itself.
    const authenticate = async () => {
      const { token, record } = await new PocketBase(PB_URL, new BaseAuthStore())
        .collection("_superusers")
        .authWithPassword(email, password);
      pb.authStore.save(token, record);
    };
    await authenticate();

    // The superuser is upserted every time the PocketBase container starts, which
    // revokes this token even though it still looks valid here. Sign in again and
    // retry once instead of failing until the token expires.
    const send = pb.send.bind(pb);
    pb.send = async <T>(path: string, options: SendOptions): Promise<T> => {
      try {
        return await send<T>(path, options);
      } catch (err) {
        if (!(err instanceof ClientResponseError) || err.status !== 401) throw err;
        await authenticate();
        return send<T>(path, options);
      }
    };
  }

  cachedPB = pb;
  return pb;
}

/**
 * Asks PocketBase to check a user's auth token (signature, expiry, account still
 * exists) and returns the user's ID, or null if it is not a valid token of a
 * verified user. Uses a throwaway client so the cached superuser client's auth
 * state is never replaced by a user's.
 */
export async function verifyUserToken(token: string): Promise<string | null> {
  const pb = new PocketBase(PB_URL, new BaseAuthStore());
  pb.authStore.save(token, null);

  try {
    const { record } = await pb.collection("users").authRefresh();
    return record.verified ? record.id : null;
  } catch (err) {
    // 401/403/404 just mean "not a valid user token"; anything else is a real fault
    if (!(err instanceof ClientResponseError) || ![401, 403, 404].includes(err.status)) {
      console.error("Failed to verify auth token:", err);
    }
    return null;
  }
}
