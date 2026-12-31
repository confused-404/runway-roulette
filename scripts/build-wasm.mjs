import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

const CARGO_TOML = path.join(ROOT_DIR, "wasm", "Cargo.toml");
const WASM_ARTIFACT = path.join(
  ROOT_DIR,
  "wasm",
  "target",
  "wasm32-unknown-unknown",
  "release",
  "runway_rush.wasm"
);
const WEB_DIR = path.join(ROOT_DIR, "web");
const DEST_WASM = path.join(WEB_DIR, "runway_rush.wasm");

if (!fs.existsSync(CARGO_TOML)) {
  console.error(`Error: Cargo manifest not found at ${CARGO_TOML}`);
  process.exit(1);
}

console.log("Building RUNWAY RUSH Rust WASM simulation (wasm32-unknown-unknown --release)...");

const result = spawnSync(
  "cargo",
  [
    "build",
    "--target",
    "wasm32-unknown-unknown",
    "--release",
    "--manifest-path",
    CARGO_TOML,
  ],
  {
    cwd: ROOT_DIR,
    stdio: "inherit",
  }
);

if (result.error) {
  console.error(`Failed to execute cargo: ${result.error.message}`);
  console.error("Ensure Rust is installed and wasm32-unknown-unknown target is added:");
  console.error("  rustup target add wasm32-unknown-unknown");
  process.exit(1);
}

if (result.status !== 0) {
  console.error(`cargo build failed with exit code ${result.status}`);
  console.error("If the target is missing, run: rustup target add wasm32-unknown-unknown");
  process.exit(result.status ?? 1);
}

if (!fs.existsSync(WASM_ARTIFACT)) {
  console.error(`Error: Expected WASM binary not found at ${WASM_ARTIFACT}`);
  process.exit(1);
}

fs.mkdirSync(WEB_DIR, { recursive: true });
fs.copyFileSync(WASM_ARTIFACT, DEST_WASM);

const { size } = fs.statSync(DEST_WASM);
const kb = (size / 1024).toFixed(1);
console.log(`Copied ${path.relative(ROOT_DIR, DEST_WASM)} (${kb} KB / ${size} bytes)`);
