import { window, settings } from "herdr";

// Windows without WSL: no distro, so no sh on PATH and no /mnt/c; programs run as Windows ones.
export const native = () => window()?.platform === "windows" && !settings().wsl;
