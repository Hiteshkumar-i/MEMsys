import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Load backend/.env if it exists. Values already set in the environment
// (for example passed on the command line, or injected by a hosting service)
// win over the file.
const envFile = join(__dirname, '.env');
if (existsSync(envFile) && typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile(envFile);
  } catch {
    // A malformed .env is reported later by the connection error instead.
  }
}

// Some hosts hand over a single connection string instead of separate values:
//   mysql://user:password@host:3306/dbname
// Accept DATABASE_URL or MYSQL_URL for that.
function fromConnectionString(value) {
  if (!value) return {};
  try {
    const url = new URL(value);
    return {
      host: url.hostname || undefined,
      port: url.port ? Number(url.port) : undefined,
      user: url.username ? decodeURIComponent(url.username) : undefined,
      password: url.password ? decodeURIComponent(url.password) : undefined,
      database: url.pathname ? url.pathname.replace(/^\//, '') || undefined : undefined,
    };
  } catch {
    return {};
  }
}

// First value that is actually set (empty string counts as set for passwords).
const pick = (...values) => values.find((v) => v !== undefined && v !== null && v !== '');

const parsed = fromConnectionString(process.env.DATABASE_URL || process.env.MYSQL_URL);

export const dbConfig = {
  host: pick(process.env.DB_HOST, process.env.MYSQLHOST, parsed.host, 'localhost'),
  port: Number(pick(process.env.DB_PORT, process.env.MYSQLPORT, parsed.port, 3306)),
  user: pick(process.env.DB_USER, process.env.MYSQLUSER, parsed.user, 'root'),
  password: pick(process.env.DB_PASSWORD, process.env.MYSQLPASSWORD, parsed.password) ?? '',
  database: pick(process.env.DB_NAME, process.env.MYSQLDATABASE, parsed.database, 'memms'),
};

// Only switched on when asked for, because most local servers do not use TLS.
export const useSSL = ['true', '1', 'required'].includes(
  String(process.env.DB_SSL || '').toLowerCase()
);

export const PORT = Number(process.env.PORT || 3000);
