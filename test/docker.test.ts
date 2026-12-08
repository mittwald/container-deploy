import { EventEmitter } from "events";
import { PassThrough } from "stream";
import { spawn, spawnSync } from "child_process";

import {
  buildDockerImage,
  localDockerPush,
  DEFAULT_IMAGE_NAME,
  DEFAULT_IMAGE_TAG,
} from "../src/entities/docker";
import type { RegistryData, RepositoryData } from "../src/types/index";

jest.mock("child_process", () => ({
  spawn: jest.fn(),
  spawnSync: jest.fn(),
  execSync: jest.fn(),
}));

const spawnMock = spawn as jest.MockedFunction<typeof spawn>;
const spawnSyncMock = spawnSync as jest.MockedFunction<typeof spawnSync>;

// Creates a fake child process that writes the given output to stdout and
// then exits with the given code.
function fakeChild(exitCode: number, output = "") {
  const child = new EventEmitter() as any;
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();

  setImmediate(() => {
    child.stdout.end(output);
    child.stderr.end();
    setImmediate(() => child.emit("close", exitCode));
  });

  return child;
}

// Simulate successful long-running commands (build, login, push) and a
// successful `docker inspect` returning a fake image ID.
function mockSuccessfulCommands(output = "") {
  spawnMock.mockImplementation(() => fakeChild(0, output));
  spawnSyncMock.mockImplementation((_cmd, args) => {
    const argv = (args as string[]) ?? [];
    if (argv.includes("inspect")) {
      return { status: 0, stdout: "sha256:test-id\n", stderr: "" } as any;
    }
    return { status: 0, stdout: "", stderr: "" } as any;
  });
}

// Extracts the `-t <imageName>` argument from the build invocation.
function getBuiltImageName(): string | undefined {
  for (const call of spawnMock.mock.calls) {
    const argv = (call[1] as string[]) ?? [];
    const tagIndex = argv.indexOf("-t");
    if (tagIndex !== -1) {
      return argv[tagIndex + 1];
    }
  }
  return undefined;
}

const registryData: RegistryData = {
  username: "user",
  password: "pass",
  uri: "registry.test.project.space",
  registryServiceId: "registry-123",
  registry: {},
};

function makeRepositoryData(): RepositoryData {
  return {
    buildContext: "/tmp/test-repo",
    ports: ["80:80/tcp"],
    dockerfilePath: "/tmp/test-repo/Dockerfile",
    railpackPlanPath: null,
  };
}

describe("buildDockerImage image reference", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSuccessfulCommands();
  });

  it("defaults to app-image:latest when no image options are given", async () => {
    const result = await buildDockerImage(registryData, makeRepositoryData());

    const expected = `registry.test.project.space/${DEFAULT_IMAGE_NAME}:${DEFAULT_IMAGE_TAG}`;
    expect(result.imageName).toBe(expected);
    expect(getBuiltImageName()).toBe(expected);
  });

  it("uses a custom image name and tag when provided", async () => {
    const result = await buildDockerImage(registryData, makeRepositoryData(), {
      name: "my-app",
      tag: "v1.2.3",
    });

    const expected = "registry.test.project.space/my-app:v1.2.3";
    expect(result.imageName).toBe(expected);
    expect(getBuiltImageName()).toBe(expected);
  });

  it("falls back to defaults for individually omitted options", async () => {
    const result = await buildDockerImage(registryData, makeRepositoryData(), {
      tag: "release",
    });

    expect(result.imageName).toBe(
      `registry.test.project.space/${DEFAULT_IMAGE_NAME}:release`
    );
  });

  it("only needs the registry URI", async () => {
    const result = await buildDockerImage(
      { uri: "registry.test.project.space" },
      makeRepositoryData(),
    );

    expect(result.imageName).toBe(
      `registry.test.project.space/${DEFAULT_IMAGE_NAME}:${DEFAULT_IMAGE_TAG}`
    );
  });
});

describe("buildDockerImage command execution", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("does not block the event loop while the build runs", async () => {
    mockSuccessfulCommands();

    let tickedDuringBuild = false;
    setImmediate(() => {
      tickedDuringBuild = true;
    });

    const build = buildDockerImage(registryData, makeRepositoryData());
    expect(tickedDuringBuild).toBe(false);
    await build;

    expect(tickedDuringBuild).toBe(true);
  });

  it("inherits stdio when no output callback is given", async () => {
    mockSuccessfulCommands();

    await buildDockerImage(registryData, makeRepositoryData());

    expect(spawnMock.mock.calls[0][2]).toMatchObject({ stdio: "inherit" });
  });

  it("passes the build output to the output callback", async () => {
    mockSuccessfulCommands("#1 building\n#1 DONE\n");
    const onOutput = jest.fn();

    await buildDockerImage(registryData, makeRepositoryData(), undefined, {
      onOutput,
    });

    expect(spawnMock.mock.calls[0][2]).toMatchObject({
      stdio: ["ignore", "pipe", "pipe"],
    });
    expect(onOutput.mock.calls.map((c) => c[0]).join("")).toBe(
      "#1 building\n#1 DONE\n"
    );
  });

  it("throws if the build fails", async () => {
    mockSuccessfulCommands();
    spawnMock.mockImplementation(() => fakeChild(1));

    await expect(
      buildDockerImage(registryData, makeRepositoryData())
    ).rejects.toThrow("Docker build failed with status 1");
  });

  it("throws if docker cannot be started", async () => {
    mockSuccessfulCommands();
    spawnMock.mockImplementation(() => {
      const child = new EventEmitter() as any;
      setImmediate(() => child.emit("error", new Error("spawn docker ENOENT")));
      return child;
    });

    await expect(
      buildDockerImage(registryData, makeRepositoryData())
    ).rejects.toThrow("spawn docker ENOENT");
  });
});

describe("localDockerPush", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  function makeBuiltRepositoryData(): RepositoryData {
    return {
      ...makeRepositoryData(),
      imageName: "registry.test.project.space/my-app:latest",
    };
  }

  it("logs in and pushes the image", async () => {
    mockSuccessfulCommands();

    await localDockerPush(makeBuiltRepositoryData(), registryData);

    const argvs = spawnMock.mock.calls.map((c) => c[1]);
    expect(argvs[0]).toEqual([
      "login",
      "registry.test.project.space",
      "-u",
      "user",
      "-p",
      "pass",
    ]);
    expect(argvs[1]).toEqual([
      "push",
      "registry.test.project.space/my-app:latest",
    ]);
  });

  it("passes the output to the output callback", async () => {
    mockSuccessfulCommands("pushed\n");
    const onOutput = jest.fn();

    await localDockerPush(makeBuiltRepositoryData(), registryData, {
      onOutput,
    });

    expect(onOutput.mock.calls.map((c) => c[0]).join("")).toBe(
      "pushed\npushed\n"
    );
  });

  it("does not push if the login fails", async () => {
    spawnMock.mockImplementation(() => fakeChild(1));

    await expect(
      localDockerPush(makeBuiltRepositoryData(), registryData)
    ).rejects.toThrow("Docker login failed with status 1");
    expect(spawnMock).toHaveBeenCalledTimes(1);
  });
});
