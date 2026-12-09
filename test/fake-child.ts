import { EventEmitter } from "events";
import { PassThrough } from "stream";

// Creates a fake child process (as returned by `spawn`) that writes the given
// output and then exits with the given code.
export function fakeChild(exitCode: number, stdout = "", stderr = "") {
  const child = new EventEmitter() as any;
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();

  setImmediate(() => {
    child.stdout.end(stdout);
    child.stderr.end(stderr);
    setImmediate(() => child.emit("close", exitCode));
  });

  return child;
}

// Creates a fake child process that cannot be started, e.g. because the
// command is not installed.
export function fakeUnstartableChild(command: string) {
  const child = new EventEmitter() as any;
  setImmediate(() => child.emit("error", new Error(`spawn ${command} ENOENT`)));
  return child;
}
