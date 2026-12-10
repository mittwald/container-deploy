# Container Deploy

Reusable orchestration and API adapters for building and deploying containerized projects.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9+-blue)](https://www.typescriptlang.org/)

## Overview

`@mittwald/container-deploy` is a TypeScript library that provides a unified interface for orchestrating Docker-based application deployments with the Mittwald API. It handles the complete deployment pipeline including Docker image building, registry management, and service deployment.

The library is organized around a **three-tier architecture** that cleanly separates concerns and enables flexible composition:

- **Entities** (Tier 1) – Single-responsibility API wrappers and operations
- **Orchestration** (Tier 2) – Multi-step workflows coordinating entities  
- **Consumers** (Tier 3) – Applications using either tier depending on needs

This architecture enables both high-level deployment (`deployProject()`) and fine-grained control over individual operations.

## Features

- **Modular Architecture** – Three-tier design with clear separation of concerns
- **Docker Integration** – Seamless Docker image building and pushing
- **Registry Management** – Automatic registry setup and configuration
- **Service Deployment** – Quick and reliable service deployment
- **Secure Registry Setup** – Generates registry credentials during orchestration
- **Duration Handling** – Flexible timeout and scheduling utilities
- **TypeScript First** – Fully typed API for excellent IDE support
- **Well Tested** – Comprehensive jest test suite included

## Installation

```bash
npm install @mittwald/container-deploy
```

### Prerequisites

- Node.js 18+
- TypeScript 5.9+
- Docker (for image building)
- Mittwald API Client credentials

## Architecture

### Three-Tier Design Pattern

```
┌─────────────────────────────────────────────────────┐
│ Tier 3: Consumers                                   │
│ (CLI, CI/CD, external tools use either tier below)  │
└──────────┬──────────────────────────────────────────┘
           │
      ┌────┴─────────────────────────────────┐
      │                                        │
┌─────▼──────────────────────┐  ┌────────────▼──────────────────┐
│ Tier 2: Orchestration      │  │ Tier 1: Entities (Direct)    │
│ Multi-step workflows       │  │ Single-responsibility ops    │
│ (deploy_project.ts,        │  │ (registry.ts, domain.ts,     │
│  registry_setup.ts)        │  │  service.ts, docker.ts)      │
└────────────┬───────────────┘  │                              │
             │                  │  Can be used independently   │
       ┌─────▼──────────────────┤  for fine-grained control    │
       │                        │                              │
       │  Compose & delegate    └──────────────────────────────┘
       │
┌──────▼─────────────────────────────────────────────────────┐
│ External Dependencies (@mittwald/api-client, Docker CLI)   │
└───────────────────────────────────────────────────────────┘
```

### Entity Modules (Tier 1)

Pure API wrappers with no orchestration logic. Each handles a single domain:

#### `entities/registry.ts` – Container Registry API
- **Responsibility**: Container registry operations via Mittwald API
- **Key Functions**:
  - `getProjectRegistry()` – Fetch the project registry (the `registry` subdomain of the project's default domain)
  - `getProjectRegistryUri(apiClient, projectId)` – Get the URI of the project registry
  - `createRegistry()` – Create new registry service  
  - `updateRegistryCredentials(apiClient, registryId, credentials)` – Set the credentials of an existing registry
  - `getRegistryService(apiClient, stackId)` – Find the registry service in a stack and read its credentials
  - `checkProjectRegistry(apiClient, projectId, stackId, registry)` – Read and verify registry credentials from the selected stack
  - `MW_REGISTRY_SERVICE_NAME` – Name of the registry service (`project-registry`), e.g. to locate the stack hosting it
- **Used By**: `registry_setup.ts`, direct consumers for registry-only operations

#### `entities/service.ts` – Service Deployment API
- **Responsibility**: Service creation and deployment via Mittwald API
- **Key Functions**:
  - `deployService(apiClient, projectId, stackId, repositoryData, timeout, environment?, serviceName?, volumes?)` – Deploy a standard service (returns full DeployRes)
  - `deployServiceAs(apiClient, projectId, stackId, serviceName, serviceConfig, timeout)` – Deploy any named service with custom config (returns service ID string)
- **Used By**: `registry_setup.ts` for registry service, `deploy_project.ts` for application service
- **Example**: Registry setup uses `deployServiceAs()` to create the container registry service

#### `entities/domain.ts` – Domain & Ingress API
- **Responsibility**: Domain creation and ingress readiness checking
- **Key Functions**:
  - `createDomain()` – Create ingress for a service
  - `waitForDomainReachable()` – Poll until domain IPs assigned and TLS certificate created
  - `waitForIngressReady()` – Semantic alias for clarity in orchestration contexts
  - `createAndWaitForDomain()` – Combine domain creation and waiting
  - `findDefaultDomain(apiClient, projectId)` – Find the project's default ingress (`isDefault`)
- **Used By**: `registry_setup.ts` to expose registry, direct consumers for domain operations

#### `entities/docker.ts` – Docker Operations
- **Responsibility**: Docker image building, checking, and pushing
- **Key Functions**:
  - `checkDocker()` – Verify Docker is installed and running (async)
  - `checkRailpack()` – Verify Railpack build tool is available (async)
  - `checkRequiredTools()` – Verify both, rejecting with one error that names every missing tool (async)
  - `localDockerBuild()` – Build Docker image locally
  - `localBuildWithRailpack()` – Build with Mittwald's Railpack tool
  - `buildDockerImage()` – Build with Railpack when a plan exists, otherwise use the repository Dockerfile
  - `localDockerPush()` – Push image to registry
- **Used By**: `deploy_project.ts` for image building/pushing

### Orchestration Modules (Tier 2)

Multi-step workflows that compose entities to achieve higher-level goals:

#### `orchestration/registry_setup.ts` – Complete Registry Orchestration
- **Responsibility**: Full registry setup pipeline (service → domain → registration)
- **Key Function**: `setupProjectRegistry()` brings the registry into the desired state from any partial state:
  1. Look up the registry record (by URI `registry.<default domain>`, e.g. `registry.p-abc123.project.space`) and the registry service in the stack
  2. Deploy the registry service via `service.ts` if it is missing or has no credentials (existing credentials are kept)
  3. Create or re-target the registry domain via `domain.ts` if it does not route to the service
  4. **Wait 2 minutes** for DNS/TLS propagation when a new domain was created (documented Mittwald platform behavior)
  5. Register in Mittwald API via `registry.ts`, or update the credentials of the existing record
  6. Return registry details
- Other registries configured in the project are left alone.
- **Uses**: All entity modules (registry, service, domain)
- **Pattern**: Step orchestration with error handling and timeouts

#### `orchestration/deploy_project.ts` – Complete Project Deployment
- **Responsibility**: Full end-to-end deployment (registry → build → push → deploy)
- **Key Function**: `deployProject()` executes sequence:
  1. Validate environment
  2. Set up project registry via `registry_setup.ts`
  3. Build Docker image via `docker.ts`
  4. Push image to registry via `docker.ts`
  5. Deploy service via `service.ts`
- **Uses**: All entity modules plus registry orchestration
- **Entry Point**: Primary API exported for consumer use

## Quick Start

### Stack Selection And Migration

A project no longer has an implicit default stack. Create or select existing
stacks belonging to the project and pass their IDs explicitly. The library does
not create stacks or infer their IDs from `projectId`.

This is a breaking API change:

- `deployProject()` accepts `stackId` to use one stack for both the registry
  and application, or `registryStackId` and `applicationStackId` to deploy them
  into separate stacks. When `stackId` is supplied with either specific ID, the
  specific ID overrides the shared stack for that part.
- `deployService(apiClient, projectId, stackId, repositoryData, timeout, environment?, serviceName?, volumes?)`
- `deployServiceAs(apiClient, projectId, stackId, serviceName, serviceConfig, timeout)`
- `setupProjectRegistry(apiClient, projectId, stackId, projectShortId, timeout)`
- `checkProjectRegistry(apiClient, projectId, stackId, registry)`

The registry service uses the registry stack, while the application service uses
the application stack. When reusing an existing project registry, pass the stack
that hosts its `project-registry` service (exported as `MW_REGISTRY_SERVICE_NAME`);
otherwise a new registry service is deployed into the selected stack and the
existing registry record and domain are pointed to it. Registry
records and domains remain project-scoped; their APIs still use `projectId`.
Service readiness is checked by service ID, so a same-named service in another
stack cannot satisfy the deployment's readiness check.

### High-Level: Complete Deployment

```typescript
import { deployProject, Duration } from '@mittwald/container-deploy';

// Deploy entire project (registry setup + build + push + service)
const result = await deployProject({
  apiClient: myApiClient,
  projectId: 'your-project-id',
  stackId: 'your-stack-id',
  waitTimeout: Duration.fromSeconds(600),
});

console.log(`✓ Deployed: ${result.serviceName} (${result.deployedServiceId})`);
```

### Mid-Level: Custom Registry Setup

```typescript
import {
  setupProjectRegistry,
  buildDockerImage,
  checkRepository,
  localDockerPush,
  Duration,
} from '@mittwald/container-deploy';

// Set up registry with custom timeout
const registry = await setupProjectRegistry(
  apiClient,
  projectId,
  stackId,
  undefined, // projectShortId (unused)
  Duration.fromSeconds(300)
);

// Then handle build/push with your own logic
const repositoryData = await checkRepository();
const builtRepositoryData = await buildDockerImage(registry, repositoryData);
await localDockerPush(builtRepositoryData, registry);
```

### Fine-Grained: Compose Entities Directly

```typescript
import {
  setupProjectRegistry,
  checkRepository,
  buildDockerImage,
  localDockerPush,
  deployService,
  Duration,
} from '@mittwald/container-deploy';

const registry = await setupProjectRegistry(apiClient, projectId, stackId, undefined, Duration.fromSeconds(300));
const repositoryData = await checkRepository();
const builtRepositoryData = await buildDockerImage(registry, repositoryData);
await localDockerPush(builtRepositoryData, registry);
await deployService(apiClient, projectId, stackId, builtRepositoryData, Duration.fromSeconds(600));
```

## Core API Reference

### Main Exports

#### `deployProject(options: DeployOptions): Promise<DeployResult>`

Complete deployment pipeline: registry setup → Docker build → push → service deployment.

**Parameters:**
- `apiClient` – Mittwald API v2 client instance
- `projectId` – UUID of target project
- `stackId` – ID of an existing stack belonging to the project; use this for
  both services, or as the default when only one service-specific ID is set
- `registryStackId` – ID of the existing stack hosting the registry service
- `applicationStackId` – ID of the existing stack hosting the application service
- `waitTimeout` – Maximum time to wait for operations
- `imageName` _(optional)_ – Name of the built image (default: `app-image`)
- `imageTag` _(optional)_ – Tag of the built image (default: `latest`)
- `serviceName` _(optional)_ – Name of the deployed service (default: `app-${projectId}`). Set this to run multiple parallel deployments in the same project.
- `volumes` _(optional)_ – Named volumes to mount into the deployed container, keyed by volume name with the container path as value, e.g. `{ "app-data": "/var/lib/app/data" }`

**Returns:**
```typescript
{
  deployedServiceId: string;  // ID of deployed service
  serviceName: string;         // Service name
}
```

#### `setupProjectRegistry(apiClient, projectId, stackId, projectShortId, timeout): Promise<RegistryData>`

Set up complete registry infrastructure (service + domain + registration).

**Parameters:**
- `apiClient` – Mittwald API v2 client instance
- `projectId` – UUID of target project  
- `stackId` – ID of the existing stack hosting the registry service (required)
- `projectShortId` – Unused; the registry hostname is the `registry` subdomain of the project's default domain. Kept for backwards compatibility, pass `undefined`
- `timeout` – Maximum time to wait for registry readiness

**Returns:**
```typescript
{
  username: string;        // Registry username
  password: string;        // Registry password
  uri: string;             // Registry URL/hostname
  host?: string;           // Registry hostname/domain, when available
  registryServiceId: string;
  registry: any;           // Registry API object
  created?: boolean;       // Whether newly created or already existed
}
```

### Docker Operations

```typescript
import { buildDockerImage, localDockerPush, checkDocker } from '@mittwald/container-deploy';
import type { RegistryData, RepositoryData } from '@mittwald/container-deploy';

// Check Docker availability
await checkDocker();

// Build image (auto-selects Railpack or Docker)
const builtRepositoryData = await buildDockerImage(registryData, repositoryData);

// Push to registry
await localDockerPush(builtRepositoryData, registryData);
```

### Entity APIs

```typescript
import {
  // Registry
  getProjectRegistry,
  createRegistry,
  checkProjectRegistry,
  
  // Service
  deployService,
  
  // Domain
  createDomain,
  waitForDomainReachable,
  createAndWaitForDomain,
  Duration,
} from '@mittwald/container-deploy';

// Example: Create registry domain
const domain = await createAndWaitForDomain(
  apiClient,
  projectId,
  'registry.example.com',
  serviceId,
  '80/tcp',
  Duration.fromSeconds(180),
);
```

### Utility Classes

#### `Duration`

Flexible duration handling for timeouts and scheduling:

```typescript
import { Duration } from '@mittwald/container-deploy';

// Creation methods
const dur1 = Duration.fromSeconds(30);
const dur2 = Duration.fromMilliseconds(5000);
const dur3 = Duration.fromZero();

// Calculations
const combined = dur1.add(dur2);
const futureDate = dur1.fromNow();
const comparison = dur1.compare(dur2);

// Conversion
console.log(dur1.seconds);      // 30
console.log(dur1.milliseconds); // 30000
```

## Design Patterns & Architecture Notes

### 1. **Single Responsibility Principle**

Each entity module handles exactly one domain:
- **registry.ts** = Mittwald Container Registry API only
- **service.ts** = Mittwald Service deployment API only
- **domain.ts** = Mittwald Domain/Ingress API only
- **docker.ts** = Local Docker operations only

This separation enables:
- Code reuse across different orchestration flows
- Independent testing of each domain
- Clear import dependencies (no circular imports)
- Easy extension with new orchestration workflows

### 2. **Composable Orchestration**

Entity operations are stateless and composable. Orchestration modules (`registry_setup.ts`, `deploy_project.ts`) coordinate them:

```
User Request
    ↓
Orchestration Module ← Decides flow & manages state
    ↓
    ├→ Entity 1 ← Pure operation (Get → Transform → Return)
    ├→ Entity 2 ← Pure operation (Post → Wait → Return)
    └→ Entity 3 ← Pure operation (Validate → Transform → Return)
    ↓
Result
```

This allows:
- New orchestration flows without modifying entities
- Testing orchestration logic independently of entities
- Different consumers composing entities differently (e.g., CLI might use registry setup orchestration, CI/CD might compose entities directly)

### 3. **Waiting Patterns**

Operations that require polling use the internal `waitUntil()` helper:

```typescript
// Internal pattern used by domain/service helpers
await waitUntil(
  async () => isIngressReady(ingress) ? true : null,
  Duration.fromSeconds(180),
);
```

Critical known issue: Registry setup includes **hardcoded 2-minute wait** before API registration (documented Mittwald behavior for DNS/TLS propagation). This prevents race conditions when domain is created but not yet globally available.

### 4. **Type Safety at Boundaries**

All public functions are fully typed. Internal helper types are in `src/types/index.ts`:

```typescript
export interface RegistryData {
  username: string;
  password: string;
  uri: string;
  host?: string;              // Optional because checkProjectRegistry doesn't populate
  registryServiceId: string;
  registry: any;
  created?: boolean;
}

export type DeployOptions = {
  apiClient: MittwaldAPIV2Client;
  projectId: string;
  waitTimeout: Duration;
  environment?: Record<string, string>;
  imageName?: string;  // Image name (default: "app-image")
  imageTag?: string;   // Image tag (default: "latest")
  serviceName?: string;
  volumes?: Record<string, string>;
} & (
  | { stackId: string; registryStackId?: string; applicationStackId?: string }
  | { stackId?: never; registryStackId: string; applicationStackId: string }
);
```

The optional `host` field in `RegistryData` is intentional – different code paths populate different fields.

## Development & Extension

### Adding a New Orchestration Flow

1. **Identify entities needed** – Which entity modules are involved?
2. **Create new orchestration file** – `src/orchestration/my_flow.ts`
3. **Compose entity imports** – Import needed entity functions
4. **Define flow function** – Export main function that coordinates steps
5. **Update exports** – Add to `src/index.ts`
6. **Add tests** – Mock entity modules in test suite

Example: If you need a custom orchestration around the standard app service:

```typescript
// src/orchestration/registry_and_service_setup.ts
import { setupProjectRegistry } from './registry_setup';
import { deployService } from '../entities/service';
import { buildDockerImage, localDockerPush } from '../entities/docker';
import { checkRepository } from '../entities/repository';

export async function setupRegistryAndService(
  apiClient: MittwaldAPIV2Client,
  projectId: string,
  stackId: string,
  timeout: Duration
): Promise<{ registry: RegistryData; serviceId: string }> {
  const registry = await setupProjectRegistry(apiClient, projectId, stackId, undefined, timeout);
  let repositoryData = await checkRepository();
  repositoryData = await buildDockerImage(registry, repositoryData);
  await localDockerPush(repositoryData, registry);
  const { deployedServiceId } = await deployService(apiClient, projectId, stackId, repositoryData, timeout);
  return { registry, serviceId: deployedServiceId };
}
```

### Adding New Entity Operations

1. **Identify domain** – Does it belong in existing module or new one?
2. **Add function** – Export from entity module, keep pure (no multi-step logic)
3. **Type all parameters** – Leverage MittwaldAPIV2Client types
4. **Document side effects** – Comment on API calls, state changes, waiting
5. **Test independently** – Mock API client in test suite

### Testing Strategy

- **Unit tests** – Entity functions with mocked API client
- **Integration tests** – Orchestration functions with mocked entity functions
- **End-to-end tests** – Full flows against real API (in CI with proper credentials)

Current test suite validates primary `deployProject()` flow with mocked dependencies. See `test/deploy.test.ts` for patterns.

## Known Limitations & Considerations

1. **Registry DNS Propagation** – 2-minute hardcoded wait in `registry_setup.ts` is necessary for Mittwald platform
2. **Docker Availability** – Operations in `docker.ts` require local Docker installation
3. **File:// Dependencies** – When using in another package, ensure proper dependency management (Yarn 3.x tracks via content hash)
4. **Timeout Heuristics** – Durations in orchestration are conservative estimates; adjust based on actual deployment patterns

## Contributing

This package follows TypeScript strict mode and Jest testing conventions. Before committing:

```bash
npm run build      # Compile TypeScript
npm run test       # Run test suite (jest)
```

All new features should include:
- Type definitions in `src/types/index.ts` if needed
- Implementation in appropriate entity or orchestration module
- Tests in `test/`
- Documentation in this README

External commands must not block the event loop, so that callers can do other work (like setting up the registry or rendering progress) while they run. Use `runCommand` / `captureCommand` from `src/utils/command.ts` instead of `execSync` / `spawnSync`, and `fs/promises` instead of synchronous file access. The OpenGrep workflow (`.github/workflows/opengrep.yml`) enforces this with the rule in `.opengrep/rules/no-sync-calls.yaml`, and also scans with the TypeScript and JavaScript rules from [semgrep/semgrep-rules](https://github.com/semgrep/semgrep-rules).

## Project Structure

```
src/
├── entities/          # Core domain entities
│   ├── docker.ts      # Docker build configuration
│   ├── domain.ts      # Domain and ingress handling
│   ├── project.ts     # Project metadata
│   ├── registry.ts    # Registry API operations
│   ├── repository.ts  # Repository validation
│   └── service.ts     # Service deployment logic
├── orchestration/     # High-level orchestration
│   ├── deploy_project.ts  # Main deployment orchestrator
│   └── registry_setup.ts  # Registry setup orchestrator
├── types/            # TypeScript type definitions
│   └── index.ts      # Core types (DeployOptions, DeployResult, etc.)
└── utils/            # Utility functions
    ├── command.ts    # Non-blocking execution of external commands
    └── helpers.ts    # Duration, password generation, etc.

test/
├── deploy.test.ts      # Integration tests for deployProject
├── docker.test.ts      # Docker build/push tests
├── repository.test.ts  # Repository checks
└── service.test.ts     # Service deployment tests
```

## Development

### Setup

```bash
npm install
npm run build
```

### Building

```bash
# One-time build
npm run build

# Watch mode for development
npm run build:watch
```

### Testing

```bash
# Run all tests
npm test

# Watch mode
npm test -- --watch
```

Tests are configured with Jest and ts-jest for TypeScript support. Current test coverage includes full integration tests for the `deployProject` function.

### Development Branches

This package can be tested directly from git branches before publishing to npm:

```json
"@mittwald/container-deploy": "github:mittwald/container-deploy#branch-name"
```

For this to work, the dist folder must be committed after building. When released to npm, users receive the published version and don't need to worry about this.

## Type Definitions

### `DeployOptions`
```typescript
{
  apiClient: any;           // Mittwald API client
  projectId: string;        // Project UUID
  stackId?: string;         // Shared/default stack ID
  registryStackId?: string; // Registry stack ID; defaults to stackId
  applicationStackId?: string; // Application stack ID; defaults to stackId
  waitTimeout: Duration;    // Deployment timeout
  environment?: Record<string, string>;  // Build/runtime environment
  imageName?: string;       // Image name (default: "app-image")
  imageTag?: string;        // Image tag (default: "latest")
  serviceName?: string;     // Service name (default: "app-${projectId}")
  volumes?: Record<string, string>;  // Named volume mounts: {"<volume-name>": "<mount-target>"}
}
```
Provide `stackId` alone for a shared stack, or provide both service-specific
stack IDs. `stackId` may also be combined with one service-specific ID to
override the stack for only that service.

### `DeployResult`
```typescript
{
  deployedServiceId: string; // ID of deployed service
  serviceName: string;       // Name of deployed service
}
```

### `RegistryData`
```typescript
{
  username: string;
  password: string;
  uri: string;
  host?: string;
  registryServiceId: string;
  registry: any;
  created?: boolean;
}
```

### `RepositoryData`
```typescript
{
  buildContext: string;
  ports: string[];
  dockerfilePath?: string;
  dockerfileContent?: string;
  imageId?: string;
  imageName?: string;
  railpackPlanPath?: string | null;
}
```

## Configuration

The library uses sensible defaults:

- **Default password length:** 32 characters
- **Special characters in passwords:** ~12.5% of password length
- **Allowed special characters:** `%`, `_`, `-`, `+`, `&`

## Architecture

The deployment pipeline follows these steps:

1. **Project Lookup** – Convert project UUID to short ID
2. **Environment Validation** – Check Docker and Railpack availability
3. **Registry Setup** – Create/configure container registry
4. **Repository Validation** – Check local repository state
5. **Image Building** – Build Docker image with buildkit
6. **Image Push** – Push to configured registry
7. **Service Deployment** – Deploy service to Mittwald infrastructure

## License

MIT License.

## Author

Lars Bergmann <l.bergmann@mittwald.de>

---

For more information or issues, please visit the [GitHub repository](https://github.com/mittwald/container-deploy).
