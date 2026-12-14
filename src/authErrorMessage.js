const authErrorKeys = {
  "auth/invalid-email": "auth.invalidEmail",
  "auth/wrong-password": "auth.wrongPassword",
  "auth/invalid-credential": "auth.wrongPassword",
  "auth/user-not-found": "auth.wrongPassword",
  "auth/email-already-in-use": "auth.emailAlreadyInUse",
  "auth/weak-password": "auth.weakPassword",
  "auth/too-many-requests": "auth.tooManyRequests",
};

export function authErrorMessage(error, translate) {
  const key = authErrorKeys[error?.code];
  if (key) return translate(key);
  return error?.code
    ? `${translate("auth.error")} (${error.code})`
    : error?.message || translate("auth.error");
}
