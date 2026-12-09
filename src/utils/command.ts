/*
    Helpers to run external commands (Docker, Railpack) without blocking the
    event loop, so that callers can do other work while they run.
*/

import { spawn } from "child_process";

export type OutputStream = "stdout" | "stderr";

export interface RunCommandOptions {
    /** Working directory of the command. */
    cwd?: string;
    /**
     * Receives the output of the command in chunks as they arrive, along with
     * the stream it was written to. If set, the output is not written to the
     * inherited stdio of the current process.
     */
    onOutput?: (chunk: string, stream: OutputStream) => void;
}

/**
 * Runs a command without blocking the event loop. The output is passed to
 * `onOutput` if given, and written to the inherited stdio otherwise.
 *
 * @returns The exit code of the command, or null if it was killed by a signal
 * @throws If the command cannot be started (e.g. it is not installed)
 */
export function runCommand(
    command: string,
    args: string[],
    options: RunCommandOptions = {},
): Promise<number | null> {
    const { cwd, onOutput } = options;

    return new Promise((resolve, reject) => {
        // No shell is involved, and callers pass fixed command names
        // (docker, railpack), so the arguments cannot inject commands.
        // nosemgrep: detect-child-process
        const child = spawn(command, args, {
            cwd,
            stdio: onOutput ? ["ignore", "pipe", "pipe"] : "inherit",
        });

        if (onOutput) {
            child.stdout?.setEncoding("utf-8").on("data", (chunk: string) => onOutput(chunk, "stdout"));
            child.stderr?.setEncoding("utf-8").on("data", (chunk: string) => onOutput(chunk, "stderr"));
        }

        child.on("error", reject);
        child.on("close", (code) => resolve(code));
    });
}

/**
 * Like `runCommand`, but collects the output instead of passing it on. Meant
 * for short commands whose output is parsed.
 *
 * @throws If the command cannot be started (e.g. it is not installed)
 */
export async function captureCommand(
    command: string,
    args: string[],
    options: Pick<RunCommandOptions, "cwd"> = {},
) {
    const output = { stdout: "", stderr: "" };
    const status = await runCommand(command, args, {
        ...options,
        onOutput: (chunk, stream) => {
            output[stream] += chunk;
        },
    });

    return { status, ...output };
}

/**
 * Checks whether a command can be started and exits successfully.
 */
export async function commandSucceeds(command: string, args: string[]): Promise<boolean> {
    try {
        return (await captureCommand(command, args)).status === 0;
    } catch {
        return false;
    }
}
