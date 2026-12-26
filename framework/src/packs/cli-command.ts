import path from "node:path";
import type { ResolvedBuzzwordsConfig } from "../schemas/config.js";
import {
  DEFAULT_PACKS_REPO,
  installPack,
  loadCatalog,
  readActivePacks,
  readPacksLock,
  removePack,
  rollbackPack,
  verifyInstalledPacks,
} from "./manager.js";

export async function runPackCliCommand(
  positionals: string[],
  flags: Record<string, string | boolean>,
  config: ResolvedBuzzwordsConfig,
): Promise<void> {
  const sub = positionals[0] ?? "list";
  const target = positionals[1];
  const useGlobal = Boolean(flags.global);
  const packsRootDir =
    !useGlobal && config.resolvedPaths.projectPacksRootDir
      ? config.resolvedPaths.projectPacksRootDir
      : config.resolvedPaths.packsRootDir ?? path.join(config.resolvedPaths.stateDir, "packs");
  const repo = typeof flags.repo === "string" ? flags.repo : config.packs?.registryRepo ?? DEFAULT_PACKS_REPO;
  const commitSha = typeof flags.sha === "string" ? flags.sha : undefined;
  const fromLocalDir = typeof flags.from === "string" ? path.resolve(flags.from) : undefined;
  const dryRun = Boolean(flags["dry-run"]);
  const offline = Boolean(flags.offline);
  const authToken = process.env.HF_TOKEN?.trim() || undefined;
  const extraAllowedHosts = config.packs?.extraAllowedHosts ?? [];

  switch (sub) {
    case "list": {
      if ((offline && !fromLocalDir) || (!fromLocalDir && !commitSha)) {
        const active = readActivePacks(packsRootDir);
        const lock = readPacksLock(packsRootDir);
        console.log(JSON.stringify({ scope: useGlobal ? "global" : config.projectScope?.mode ?? "global", packsRootDir, active, lock }, null, 2));
        return;
      }
      const catalog = await loadCatalog({ repo, commitSha, fromLocalDir, extraAllowedHosts, authToken });
      console.log(JSON.stringify(catalog, null, 2));
      return;
    }

    case "install": {
      if (!target) {
        console.error("Usage: buzzwords pack install <id[@version]> [--sha <40-hex> | --from <dir>] [--global] [--dry-run]");
        process.exitCode = 1;
        return;
      }
      if (!fromLocalDir && config.packs?.allowRemoteInstall === false) {
        throw new Error("Remote pack installs are disabled by config (packs.allowRemoteInstall: false)");
      }
      const parts = target.split("@");
      if (parts.length > 2 || !parts[0] || (parts.length === 2 && !parts[1])) {
        throw new Error(`Invalid pack specifier "${target}" (expected <id> or <id>@<version>)`);
      }
      const [packId, version] = parts;
      const res = await installPack({
        packsRootDir,
        packId: packId!,
        version,
        repo,
        commitSha,
        fromLocalDir,
        extraAllowedHosts,
        authToken,
        dryRun,
        offline,
      });
      console.log(JSON.stringify(res, null, 2));
      return;
    }

    case "verify": {
      const checks = verifyInstalledPacks(packsRootDir);
      console.log(JSON.stringify({ packsRootDir, checks }, null, 2));
      if (checks.some((c) => !c.ok)) process.exitCode = 1;
      return;
    }

    case "rollback": {
      if (!target) {
        console.error("Usage: buzzwords pack rollback <id> [--global]");
        process.exitCode = 1;
        return;
      }
      console.log(JSON.stringify(rollbackPack(packsRootDir, target), null, 2));
      return;
    }

    case "remove": {
      if (!target) {
        console.error("Usage: buzzwords pack remove <id> [--global]");
        process.exitCode = 1;
        return;
      }
      console.log(JSON.stringify(removePack(packsRootDir, target), null, 2));
      return;
    }

    default:
      console.error(`Unknown pack subcommand "${sub}". Available: list, install, verify, rollback, remove`);
      process.exitCode = 1;
  }
}
