import { readFileSync } from 'node:fs';

export const firebase = JSON.parse(
  readFileSync(new URL('../firebase-applet-config.json', import.meta.url), 'utf8'),
);

export async function request(url, options) {
  const response = await fetch(url, options);
  const data = await response.json();
  if (!response.ok) {
    const { message, status } = (Array.isArray(data) ? data[0] : data)?.error ?? {};
    throw Object.assign(
      new Error(`${new URL(url).hostname} said ${response.status} ${message ?? status ?? ''}`),
      { status: response.status },
    );
  }
  return data;
}

export const postJson = (url, body, headers = {}) =>
  request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });

/** Signs in with the key copied from Paisa's Settings (PAISA_KEY). */
export async function signInWithKey(refreshToken) {
  const { user_id: uid, id_token: idToken } = await postJson(
    `https://securetoken.googleapis.com/v1/token?key=${firebase.apiKey}`,
    { grant_type: 'refresh_token', refresh_token: refreshToken.trim() },
  );
  return { uid, idToken };
}

/** Whose login this is. Google checks the token, and null means it isn't valid. */
export async function readTokenOwner(idToken) {
  try {
    const { users } = await postJson(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${firebase.apiKey}`,
      { idToken },
    );
    return users[0].localId;
  } catch (error) {
    if (error.status === 400) return null;
    throw error;
  }
}
