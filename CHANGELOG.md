## [3.0.0](https://github.com/mittwald/container-deploy/compare/v2.1.0...v3.0.0) (2026-12-10)

### ⚠ BREAKING CHANGES

* run tool checks and railpack prepare asynchronously (#33)

### Code Refactoring

* run tool checks and railpack prepare asynchronously ([#33](https://github.com/mittwald/container-deploy/issues/33)) ([a1aee20](https://github.com/mittwald/container-deploy/commit/a1aee20352d7a57df1b98ff31a0ea24be26a85df))

## [2.1.0](https://github.com/mittwald/container-deploy/compare/v2.0.2...v2.1.0) (2026-12-09)

### Features

* **docker:** run builds and pushes without blocking the event loop ([#32](https://github.com/mittwald/container-deploy/issues/32)) ([28448c7](https://github.com/mittwald/container-deploy/commit/28448c7824678a8614022c5faf9ec1f5e2db526e))

## [2.0.2](https://github.com/mittwald/container-deploy/compare/v2.0.1...v2.0.2) (2026-11-02)

### Bug Fixes

* **registry:** retry registry record updates until the API accepts the registry URI ([#30](https://github.com/mittwald/container-deploy/issues/30)) ([045c066](https://github.com/mittwald/container-deploy/commit/045c06655f94a2cd1cd6c2b13dcbe93f73763bcd)), closes [#27](https://github.com/mittwald/container-deploy/issues/27)
* **service:** derive default PORT from the primary container port ([#29](https://github.com/mittwald/container-deploy/issues/29)) ([69e45ae](https://github.com/mittwald/container-deploy/commit/69e45aece43cc925cbbbeb8c0bfad7d87c7dc9a5))

## [2.0.1](https://github.com/mittwald/container-deploy/compare/v2.0.0...v2.0.1) (2026-10-28)

### Bug Fixes

* **registry:** recover from partially set up project registries ([#26](https://github.com/mittwald/container-deploy/issues/26)) ([3eb87d2](https://github.com/mittwald/container-deploy/commit/3eb87d24ac246ff517dbd5b6d05249c66d67570c))

## [2.0.0](https://github.com/mittwald/container-deploy/compare/v1.7.1...v2.0.0) (2026-10-27)

### ⚠ BREAKING CHANGES

* make container-deploy stack-aware (#22)

### Bug Fixes

* make container-deploy stack-aware ([#22](https://github.com/mittwald/container-deploy/issues/22)) ([dfdc54d](https://github.com/mittwald/container-deploy/commit/dfdc54ddcf12251e8033a300a684a002829e34cd))

## [1.7.1](https://github.com/mittwald/container-deploy/compare/v1.7.0...v1.7.1) (2026-10-22)


### Bug Fixes

* remove static dockerfile fallback, expose railpack errors, cleanup ([#21](https://github.com/mittwald/container-deploy/issues/21)) ([204295b](https://github.com/mittwald/container-deploy/commit/204295bb70c5dfd27c6e242068623c1a53dfeeed))

# [1.7.0](https://github.com/mittwald/container-deploy/compare/v1.6.2...v1.7.0) (2026-10-09)


### Features

* **service:** support mounted volumes in deploy options ([#19](https://github.com/mittwald/container-deploy/issues/19)) ([9c4c0bf](https://github.com/mittwald/container-deploy/commit/9c4c0bf2afade9024c8ea02d040f8ce910b7a086))

## [1.6.2](https://github.com/mittwald/container-deploy/compare/v1.6.1...v1.6.2) (2026-09-04)


### Bug Fixes

* **registry:** provide volume name as part of volume definition ([#20](https://github.com/mittwald/container-deploy/issues/20)) ([1122165](https://github.com/mittwald/container-deploy/commit/1122165533d6a52d2a2a233328151cdd8f09e75c))

## [1.6.1](https://github.com/mittwald/container-deploy/compare/v1.6.0...v1.6.1) (2026-07-22)


### Bug Fixes

* **registry:** mount a persistent volume for the project registry ([#18](https://github.com/mittwald/container-deploy/issues/18)) ([9753242](https://github.com/mittwald/container-deploy/commit/9753242f6e62798da9aacda0f6d853a6c2fb7234))

# [1.6.0](https://github.com/mittwald/container-deploy/compare/v1.5.0...v1.6.0) (2026-07-01)


### Features

* **service:** make service name configurable ([#16](https://github.com/mittwald/container-deploy/issues/16)) ([b942226](https://github.com/mittwald/container-deploy/commit/b9422265f15cd59d5ef79625f00ce8d369ed7587))

# [1.5.0](https://github.com/mittwald/container-deploy/compare/v1.4.0...v1.5.0) (2026-06-19)


### Features

* **docker:** make image name and tag configurable ([#14](https://github.com/mittwald/container-deploy/issues/14)) ([8748b9d](https://github.com/mittwald/container-deploy/commit/8748b9dc86fa97afa6beaf48aaf699441773b316))

# [1.4.0](https://github.com/mittwald/container-deploy/compare/v1.3.0...v1.4.0) (2026-06-19)


### Bug Fixes

* **docker:** always build linux/amd64 images ([#9](https://github.com/mittwald/container-deploy/issues/9)) ([5c654f8](https://github.com/mittwald/container-deploy/commit/5c654f80271212e166677056ebcd344282d2d025))
* **release:** add missing release configuration ([54832ba](https://github.com/mittwald/container-deploy/commit/54832baed5c0d7fbc206545770968d3bb63d4dd1))


### Features

* **docker:** reuse a running BuildKit builder for Railpack builds ([1fc9c3f](https://github.com/mittwald/container-deploy/commit/1fc9c3f50d10fc5e6ec352c0af80756776511375))
