function requireEncryptSecret(): string {
  const value = process.env.ENCRYPT_SECRET;

  if (!value || value.trim().length < 16) {
    throw new Error(
      "ENCRYPT_SECRET must be set to a strong secret (min 16 chars). See .env.example."
    );
  }

  return value;
}

const CONF = {
  saltRounds: 10,
  get encryptSecret() {
    return requireEncryptSecret();
  },
};

export default CONF;