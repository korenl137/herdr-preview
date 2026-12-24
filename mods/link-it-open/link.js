import { exec, notify, settings, window } from "herdr";
import { openWrapped } from "./unwrap.js";

// Opens the zotero, obsidian or vscode address that the Claude mod link-it wrapped as an https link.
export const handleLink = ({ link }) => openWrapped(link.raw, { platform: window()?.platform, wsl: settings().wsl, exec, notify });
