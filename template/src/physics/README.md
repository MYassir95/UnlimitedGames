# Physics

Dependency-free collision and movement helpers for 2D and 3D games. Physics owns simulation queries and constraints; it does not emit gameplay outcomes or render effects.

## Existing 2D and AABB helpers

- `intersectsAABB(a, b)` tests `{ x, y, width, height }` rectangles. Edge contact alone is not overlap.
- `clampAABB(box, bounds)` returns a clamped copy and `hitX`/`hitY` flags.
- `intersectsCircle(a, b)` tests `{ x, y, radius }` circles; tangent contact is not overlap.
- `intersectsAABB3D(a, b)` tests `{ x, y, z, width, height, depth }` boxes. Edge contact alone is not overlap.
- `clampAABB3D(box, bounds)` returns a clamped copy and `hitX`/`hitY`/`hitZ` flags.

## 3D collision queries and resolution

- `intersectsSphere3D(a, b)` tests `{ x, y, z, radius }` spheres; tangent contact is not overlap.
- `intersectsSphereAABB3D(sphere, box)` tests a sphere against a 3D AABB.
- `raycastAABB3D(ray, box, { maxDistance })` and `raycastSphere3D(ray, sphere, { maxDistance })` accept `{ origin, direction }`. Direction is normalized internally, so returned distance is in world units. They return `{ distance, point, normal }`, or `null` for a miss. A ray starting inside a shape reports its first forward exit.
- `resolveAABB3D(a, b, { velocity, restitution })` returns `{ box, velocity, normal, depth, collided }`; `a` is moved out of `b`, and inward normal velocity is removed or bounced according to restitution (0 through 1). Non-overlap returns an unchanged copy.

New query helpers validate finite coordinates and non-negative dimensions/radii, and throw on invalid inputs.

## Movement and fixed-step simulation

- `applyGravity(velocity, gravity, deltaSeconds)` returns velocity after constant 3D gravity.
- `applyFriction(velocity, friction, deltaSeconds)` returns velocity scaled by `max(0, 1 - friction * deltaSeconds)`; friction is a non-negative rate.
- `integrateVelocity(velocity, acceleration, deltaSeconds)` and `integratePosition(position, velocity, deltaSeconds)` return updated copies.
- `stepPhysics(bodies, deltaSeconds, { fixedStep, gravity, friction })` integrates AABB bodies with optional `{ velocity, acceleration, friction }`. The default fixed step is `1 / 60` seconds and default gravity is `{ x: 0, y: -9.81, z: 0 }`. It requires the supplied delta to match `fixedStep` and returns new body objects; it does not mutate inputs.

Call `stepPhysics` from the core game loop's fixed-update callback. Physics does not maintain a second accumulator, so frame-rate catch-up and interpolation remain the core loop's responsibility. Bodies with identical initial state and options produce identical outputs for each fixed-step sequence.

## Broadphase and triggers

- `createSpatialGrid({ cellSize })` indexes 3D AABBs by string or numeric ID. Use `insert(id, bounds)`, `remove(id)`, `rebuild([{ id, bounds }])`, `query(bounds)`, or `pairs()`. Results preserve insertion order. Queries/pairs are broadphase candidates and can include false positives; run narrowphase collision tests before resolving them. Reinsert an object after changing its bounds.
- `createTriggerTracker()` exposes `update(entities, triggers)` and `reset()`. Each entity and trigger has `{ id, bounds }`, where `bounds` is a 3D AABB. Updates return `{ entered, exited, overlaps }` pair records with `entityId` and `triggerId`. This stateful helper detects transitions but emits no events.

## Requests to other roles

None. Existing composition can consume query and trigger results without new core events or changes to another role.
