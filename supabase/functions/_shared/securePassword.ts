// Rejection sampling avoids biased characters and uses the server's secure random source.
export const generatePassword = (): string => {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  const ceiling = 256 - (256 % chars.length);
  let password = "";
  while (password.length < 16) {
    for (const byte of crypto.getRandomValues(new Uint8Array(32))) {
      if (byte < ceiling) password += chars[byte % chars.length];
      if (password.length === 16) return password;
    }
  }
  return password;
};