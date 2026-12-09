import fs from "fs/promises";
import os from "os";
import path from "path";
import { spawn } from "child_process";

import { checkRepository } from "../src/entities/repository";
import { pathExists } from "../src/utils/helpers";
import { fakeChild, fakeUnstartableChild } from "./fake-child";

jest.mock("child_process", () => ({
  spawn: jest.fn(),
}));

const spawnMock = spawn as jest.MockedFunction<typeof spawn>;

describe("checkRepository", () => {
  const initialCwd = process.cwd();
  let testDir: string;

  beforeEach(async () => {
    testDir = await fs.mkdtemp(path.join(os.tmpdir(), "container-deploy-repo-test-"));
    process.chdir(testDir);
    jest.clearAllMocks();
  });

  afterEach(async () => {
    process.chdir(initialCwd);
    await fs.rm(testDir, { recursive: true, force: true });
  });

  it("should prioritize environment PORT as the primary mapping", async () => {
    await fs.writeFile(
      path.join(testDir, "Dockerfile"),
      "FROM node:20\nEXPOSE 3000 4000\n",
      "utf-8",
    );

    const repositoryData = await checkRepository({ PORT: "8787" });

    expect(repositoryData.ports[0]).toBe("8787:8787/tcp");
    expect(repositoryData.ports).toContain("3000:3000/tcp");
    expect(repositoryData.ports).toContain("4000:4000/tcp");
  });

  it("should not duplicate mapping when environment PORT already exists in Dockerfile ports", async () => {
    await fs.writeFile(
      path.join(testDir, "Dockerfile"),
      "FROM node:20\nEXPOSE 8787 3000\n",
      "utf-8",
    );

    const repositoryData = await checkRepository({ PORT: "8787" });

    expect(repositoryData.ports).toEqual(["8787:8787/tcp", "3000:3000/tcp"]);
  });

  it("should use the first exposed port as the primary mapping", async () => {
    await fs.writeFile(
      path.join(testDir, "Dockerfile"),
      "FROM node:20\nEXPOSE 3000\nEXPOSE 4000/udp\n",
      "utf-8",
    );

    const repositoryData = await checkRepository();

    expect(repositoryData.ports).toEqual(["3000:3000/tcp", "4000:4000/tcp"]);
  });

  it("should keep fallback primary port when environment PORT is invalid", async () => {
    await fs.writeFile(
      path.join(testDir, "Dockerfile"),
      "FROM nginx:alpine\n",
      "utf-8",
    );

    const repositoryData = await checkRepository({ PORT: "invalid" });

    expect(repositoryData.ports[0]).toBe("80:80/tcp");
  });

  it("should run railpack prepare in the project directory if there is no Dockerfile", async () => {
    // Stands in for the plan that railpack writes into the project directory
    await fs.writeFile(path.join(testDir, "railpack-plan.json"), "{}", "utf-8");
    spawnMock.mockImplementationOnce(() => fakeChild(0));

    const repositoryData = await checkRepository();

    expect(spawnMock).toHaveBeenCalledWith(
      "railpack",
      ["prepare", ".", "--plan-out", "railpack-plan.json", "--info-out", "railpack-info.json"],
      expect.objectContaining({ cwd: process.cwd() }),
    );
    expect(repositoryData.railpackPlanPath).toBe(path.join(process.cwd(), "railpack-plan.json"));
  });

  it("should throw railpack output when railpack plan generation fails", async () => {
    spawnMock.mockImplementationOnce(() =>
      fakeChild(1, "detected project files", "unsupported project layout"),
    );

    await expect(checkRepository()).rejects.toThrow(
      /Railpack failed to prepare a build plan[\s\S]*detected project files[\s\S]*unsupported project layout[\s\S]*railpack exited with status 1/,
    );
    await expect(pathExists(path.join(testDir, "Dockerfile"))).resolves.toBe(false);
  });

  it("should throw when railpack cannot be started", async () => {
    spawnMock.mockImplementationOnce(() => fakeUnstartableChild("railpack"));

    await expect(checkRepository()).rejects.toThrow(
      /Railpack failed to prepare a build plan[\s\S]*spawn railpack ENOENT/,
    );
  });

  it("should throw when railpack succeeds without writing a plan", async () => {
    spawnMock.mockImplementationOnce(() => fakeChild(0));

    await expect(checkRepository()).rejects.toThrow(
      "Railpack finished successfully but did not create railpack-plan.json",
    );
    await expect(pathExists(path.join(testDir, "Dockerfile"))).resolves.toBe(false);
  });
});
