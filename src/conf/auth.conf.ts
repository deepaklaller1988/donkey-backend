function requireSecret(name: string): string {
  const value = process.env[name];

  if (!value || value.trim().length < 16) {
    throw new Error(
      `${name} must be set to a strong secret (min 16 chars). See .env.example.`
    );
  }

  return value;
}

const CONF = {
  get secret() {
    return requireSecret("JWT_SECRET");
  },
  expiresIn: process.env.JWT_EXPIRES_IN || "360 days",
};

export default CONF;