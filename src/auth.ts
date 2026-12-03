import { readFileSync } from "node:fs";
import { App, type Octokit } from "octokit";

let app: App | undefined;

function loadPrivateKey(): string {
  const inline = process.env.PRIVATE_KEY;
  if (inline) return inline.replace(/\\n/g, "\n");
  const file = process.env.PRIVATE_KEY_PATH;
  return file ? readFileSync(file, "utf8") : "";
}

/** True when the GitHub App credentials are present in the environment. */
export function isAuthConfigured(): boolean {
  return Boolean(process.env.APP_ID && (process.env.PRIVATE_KEY || process.env.PRIVATE_KEY_PATH));
}

/** Octokit client authenticated as the GitHub App installation that sent the event. */
export async function getInstallationOctokit(installationId: number): Promise<Octokit> {
  app ??= new App({ appId: process.env.APP_ID ?? "", privateKey: loadPrivateKey() });
  return app.getInstallationOctokit(installationId);
}
