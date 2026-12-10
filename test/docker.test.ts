import { spawn } from "child_process";

import {
  buildDockerImage,
  checkDocker,
  checkRequiredTools,
  localDockerPush,
  DEFAULT_IMAGE_NAME,
  DEFAULT_IMAGE_TAG,
} from "../src/entities/docker";
import type { RegistryData, RepositoryData } from "../src/types/index";
import { fakeChild, fakeUnstartableChild } from "./fake-child";

jest.mock("child_process", () => ({
  spawn: jest.fn(),
}));

const spawnMock = spawn as jest.MockedFunction<typeof spawn>;

// Simulate successful commands: long-running ones (build, login, push) write
// the given output, `docker inspect` returns a fake image ID, and
// `docker buildx ls` returns the given builders.
function mockSuccessfulCommands(output = "", buildxBuilders: object[] = []) {
  spawnMock.mockImplementation((_cmd, args) => {
    const argv = (args as string[]) ?? [];
    if (argv[0] === "inspect") {
      return fakeChild(0, "sha256:test-id\n");
    }
    if (argv[0] === "buildx" && argv[1] === "ls") {
      return fakeChild(0, buildxBuilders.map((b) => JSON.stringify(b)).join("\n"));
    }
    return fakeChild(0, output);
  });
}

function getCallArgs(subcommand: string): string[] | undefined {
  return spawnMock.mock.calls
    .map((c) => c[1] as string[])
    .find((argv) => argv.join(" ").startsWith(subcommand));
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

  it("reads the image ID without passing the inspect output on", async () => {
    mockSuccessfulCommands();
    const onOutput = jest.fn();

    const result = await buildDockerImage(
      registryData,
      makeRepositoryData(),
      undefined,
      { onOutput },
    );

    expect(result.imageId).toBe("sha256:test-id");
    expect(onOutput).not.toHaveBeenCalled();
  });

  it("throws if the image cannot be inspected", async () => {
    spawnMock.mockImplementation((_cmd, args) =>
      (args as string[])[0] === "inspect"
        ? fakeChild(1, "", "No such image")
        : fakeChild(0)
    );

    await expect(
      buildDockerImage(registryData, makeRepositoryData())
    ).rejects.toThrow("Failed to inspect built image: No such image");
  });

  it("throws if the build fails", async () => {
    mockSuccessfulCommands();
    spawnMock.mockImplementation(() => fakeChild(1));

    await expect(
      buildDockerImage(registryData, makeRepositoryData())
    ).rejects.toThrow("Docker build failed with status 1");
  });

  it("throws if docker cannot be started", async () => {
    spawnMock.mockImplementation(() => fakeUnstartableChild("docker"));

    await expect(
      buildDockerImage(registryData, makeRepositoryData())
    ).rejects.toThrow("spawn docker ENOENT");
  });
});

describe("buildDockerImage with Railpack", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  function makeRailpackRepositoryData(): RepositoryData {
    return {
      buildContext: "/tmp/test-repo",
      ports: ["80:80/tcp"],
      railpackPlanPath: "/tmp/test-repo/railpack-plan.json",
    };
  }

  function getUsedBuilder(): string | undefined {
    const argv = getCallArgs("buildx build");
    return argv?.[argv.indexOf("--builder") + 1];
  }

  it("reuses a running BuildKit-backed builder", async () => {
    mockSuccessfulCommands("", [
      { Name: "default", Driver: "docker", Current: true, Nodes: [{ Status: "running" }] },
      { Name: "idle", Driver: "docker-container", Nodes: [{ Status: "inactive" }] },
      { Name: "mine", Driver: "docker-container", Nodes: [{ Status: "running" }] },
    ]);

    await buildDockerImage(registryData, makeRailpackRepositoryData());

    expect(getUsedBuilder()).toBe("mine");
    expect(getCallArgs("buildx create")).toBeUndefined();
  });

  it("creates a builder if there is no BuildKit-backed one", async () => {
    mockSuccessfulCommands("", [
      { Name: "default", Driver: "docker", Current: true, Nodes: [{ Status: "running" }] },
    ]);

    await buildDockerImage(registryData, makeRailpackRepositoryData());

    expect(getCallArgs("buildx create")).toEqual([
      "buildx",
      "create",
      "--name",
      "container-deploy-builder",
      "--driver",
      "docker-container",
    ]);
    expect(getUsedBuilder()).toBe("container-deploy-builder");
  });

  it("reuses the managed builder if it already exists", async () => {
    spawnMock.mockImplementation((_cmd, args) => {
      const argv = (args as string[]).join(" ");
      if (argv.startsWith("buildx create")) {
        return fakeChild(1, "", 'ERROR: existing instance for "container-deploy-builder"');
      }
      return fakeChild(0, argv.startsWith("inspect") ? "sha256:test-id\n" : "");
    });

    await buildDockerImage(registryData, makeRailpackRepositoryData());

    expect(getUsedBuilder()).toBe("container-deploy-builder");
  });

  it("throws if the builder cannot be created", async () => {
    spawnMock.mockImplementation((_cmd, args) =>
      (args as string[]).join(" ").startsWith("buildx create")
        ? fakeChild(1, "", "permission denied")
        : fakeChild(0)
    );

    await expect(
      buildDockerImage(registryData, makeRailpackRepositoryData())
    ).rejects.toThrow(
      "Failed to create a Buildx builder for the Railpack build: permission denied"
    );
  });
});

describe("tool checks", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // Simulates which of the given tools are installed.
  function mockInstalledTools(installed: string[]) {
    spawnMock.mockImplementation((cmd) =>
      installed.includes(cmd as string)
        ? fakeChild(0, `${cmd} version 1.0.0\n`)
        : fakeUnstartableChild(cmd as string)
    );
  }

  it("reports Docker as available if `docker --version` succeeds", async () => {
    mockInstalledTools(["docker"]);

    await expect(checkDocker()).resolves.toEqual({ available: true });
    expect(spawnMock).toHaveBeenCalledWith("docker", ["--version"], expect.anything());
  });

  it("reports Docker as unavailable if it is not installed", async () => {
    mockInstalledTools([]);

    const result = await checkDocker();

    expect(result.available).toBe(false);
    expect(result.error).toMatch(/Docker is not installed/);
  });

  it("reports Docker as unavailable if `docker --version` fails", async () => {
    spawnMock.mockImplementation(() => fakeChild(1));

    await expect(checkDocker()).resolves.toMatchObject({ available: false });
  });

  it("resolves if all required tools are installed", async () => {
    mockInstalledTools(["docker", "railpack"]);

    await expect(checkRequiredTools()).resolves.toBeUndefined();
  });

  it("names every missing tool in one error", async () => {
    mockInstalledTools([]);

    await expect(checkRequiredTools()).rejects.toThrow(
      /Docker is not installed[\s\S]*Railpack is not installed/
    );
  });

  it("names only the missing tool", async () => {
    mockInstalledTools(["docker"]);

    const error = await checkRequiredTools().catch((e) => e);

    expect(error.message).toMatch(/Railpack is not installed/);
    expect(error.message).not.toMatch(/Docker is not installed/);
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
