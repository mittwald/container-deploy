// Main orchestration function
export { deployProject } from "./orchestration/deploy_project.js";

// Registry orchestration
export { setupProjectRegistry } from "./orchestration/registry_setup.js";

// Docker operations
export {
  buildDockerImage,
  localDockerPush,
  checkDocker,
  checkRailpack,
  checkRequiredTools,
  DEFAULT_IMAGE_NAME,
  DEFAULT_IMAGE_TAG
} from "./entities/docker.js";
export type {
  ImageOptions,
  CommandOutputOptions,
  OutputCallback
} from "./entities/docker.js";

// Entity operations
export {
  getProjectRegistry,
  getProjectRegistryUri,
  getRegistryService,
  createRegistry,
  updateRegistryCredentials,
  checkProjectRegistry,
  MW_REGISTRY_SERVICE_NAME
} from "./entities/registry.js";
export { checkRepository } from "./entities/repository.js";
export { deployService, deployServiceAs } from "./entities/service.js";
export { getProjectShortIdFromUuid } from "./entities/project.js";
export { 
  createDomain,
  waitForDomainReachable,
  waitForIngressReady,
  createAndWaitForDomain,
  findDefaultDomain
} from "./entities/domain.js";

// Type exports
export type { DeployOptions, DeployResult } from "./types/index.js";
export type {
  RepositoryData,
  RegistryData,
  DeployRes,
  NamedVolumeMount
} from "./types/index.js";
export { Duration } from "./utils/helpers.js";
