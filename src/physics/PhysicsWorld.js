import * as CANNON from "cannon-es";
import * as THREE from "three";
import { PHYSICS_CONFIG } from "./physicsConfig.js";
import { PALETTE, color } from "../scene/palette.js";

// Collision groups (bit flags). The character never touches the ground plane:
// her height is locked, so ground contacts would only add friction and jitter.
// WALL is anything fixed that should also stop the camera seeing through it.
const GROUP = { GROUND: 1, CHARACTER: 2, OBJECT: 4, WALL: 8 };

export class PhysicsWorld {
  constructor(config = PHYSICS_CONFIG) {
    this.config = config;

    this.world = new CANNON.World({
      gravity: new CANNON.Vec3(0, config.gravity, 0),
    });
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.allowSleep = true;
    this.world.solver.iterations = config.solverIterations;

    this._setupMaterials();

    // Each entry: { body, mesh }. Meshes are synced from bodies every frame.
    this.objects = [];

    this._createGround();
  }

  // ---------- materials ----------

  _setupMaterials() {
    this.materials = {};
    const d = this.config.defaultContact;
    this.world.defaultContactMaterial.friction = d.friction;
    this.world.defaultContactMaterial.restitution = d.restitution;

    for (const c of this.config.contacts) {
      const [a, b] = c.between.map((name) => this.material(name));
      this.world.addContactMaterial(
        new CANNON.ContactMaterial(a, b, { friction: c.friction, restitution: c.restitution })
      );
    }
  }

  // Returns the shared material with this name, creating it on first use.
  material(name) {
    if (!this.materials[name]) this.materials[name] = new CANNON.Material(name);
    return this.materials[name];
  }

  _createGround() {
    const ground = new CANNON.Body({
      type: CANNON.Body.STATIC,
      shape: new CANNON.Plane(),
      material: this.material("ground"),
      collisionFilterGroup: GROUP.GROUND,
      collisionFilterMask: GROUP.OBJECT,
    });
    ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0); // match Three.js ground
    this.world.addBody(ground);
  }

  // ---------- objects ----------

  // Creates one object from a sceneObjects.js entry. Returns { body, mesh }.
  // Pass a material to use it instead of the default coloured one.
  addObject(def, scene, material = null) {
    const factory = SHAPES[def.type];
    if (!factory) throw new Error(`Unknown physics object type: ${def.type}`);

    const { shape, geometry } = factory(def);
    const mesh = new THREE.Mesh(
      geometry,
      material ?? new THREE.MeshStandardMaterial({ color: color(def.color ?? PALETTE.object), roughness: 0.7, metalness: 0.1 })
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.position.fromArray(def.position);
    scene.add(mesh);

    if (def.label && def.type === "box") this._addTextToBox(mesh, def.label, def.color);

    const body = new CANNON.Body({
      mass: def.mass,
      shape,
      position: new CANNON.Vec3(...def.position),
      material: this.material(def.material ?? "object"),
      collisionFilterGroup: GROUP.OBJECT,
      collisionFilterMask: GROUP.GROUND | GROUP.CHARACTER | GROUP.OBJECT | GROUP.WALL,
      // Light damping stops objects sliding or spinning forever after a push.
      linearDamping: 0.1,
      angularDamping: 0.1,
    });
    this.world.addBody(body);

    const entry = { body, mesh };
    this.objects.push(entry);
    return entry;
  }

  // An invisible fixed box, for scenery that draws itself (see House.js).
  // blocksView: false for thin things the camera may look past, like pillars.
  addFixedBox({ size, position, quaternion, blocksView = true }) {
    const [w, h, d] = size;
    const body = new CANNON.Body({
      type: CANNON.Body.STATIC,
      shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)),
      // Must be set here: moving a fixed body later leaves its bounds behind,
      // and things pass through it
      position: new CANNON.Vec3(position.x, position.y, position.z),
      quaternion: new CANNON.Quaternion(quaternion.x, quaternion.y, quaternion.z, quaternion.w),
      material: this.material("object"),
      collisionFilterGroup: blocksView ? GROUP.WALL : GROUP.OBJECT,
      collisionFilterMask: GROUP.CHARACTER | GROUP.OBJECT,
    });
    this.world.addBody(body);
    return body;
  }

  // Distance from one point toward another until a wall, or null if it's clear
  distanceToWall(from, to) {
    const result = new CANNON.RaycastResult();
    const hit = this.world.raycastClosest(
      new CANNON.Vec3(from.x, from.y, from.z),
      new CANNON.Vec3(to.x, to.y, to.z),
      { collisionFilterMask: GROUP.WALL, skipBackfaces: true },
      result
    );
    return hit ? result.distance : null;
  }

  _addTextToBox(box, text, hex) {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#" + new THREE.Color(hex ?? PALETTE.object).getHexString();
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 40px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const lines = text.split("\n");
    const lineHeight = 50;
    const startY = 256 - ((lines.length - 1) * lineHeight) / 2;
    lines.forEach((line, i) => ctx.fillText(line, 256, startY + i * lineHeight));

    const labelTexture = new THREE.CanvasTexture(canvas);
    labelTexture.encoding = THREE.sRGBEncoding; // canvas pixels are sRGB
    const textMaterial = new THREE.MeshBasicMaterial({
      map: labelTexture,
      transparent: true,
    });

    const { width, height, depth } = box.geometry.parameters;
    const plane = new THREE.PlaneGeometry(width * 0.98, height * 0.98);
    const faces = [
      { pos: [0, 0, depth / 2 + 0.01], rotY: 0 },
      { pos: [0, 0, -depth / 2 - 0.01], rotY: Math.PI },
      { pos: [width / 2 + 0.01, 0, 0], rotY: Math.PI / 2 },
      { pos: [-width / 2 - 0.01, 0, 0], rotY: -Math.PI / 2 },
    ];
    for (const f of faces) {
      const m = new THREE.Mesh(plane, textMaterial);
      m.position.set(...f.pos);
      m.rotation.y = f.rotY;
      box.add(m);
    }
  }

  // ---------- character ----------

  // A dynamic body made of stacked spheres. It can't tip over or move vertically;
  // its horizontal velocity is set every frame from the character controller.
  // Because it is a real body (not kinematic), it pushes light objects and is
  // stopped by heavy or blocked ones.
  addCharacterCollider(controller) {
    const c = this.config.character;
    const body = new CANNON.Body({
      mass: c.mass,
      position: new CANNON.Vec3(controller._position.x, 0, controller._position.z),
      material: this.material("character"),
      fixedRotation: true,
      linearFactor: new CANNON.Vec3(1, 0, 1),
      collisionFilterGroup: GROUP.CHARACTER,
      collisionFilterMask: GROUP.OBJECT | GROUP.WALL,
      allowSleep: false,
    });
    for (const s of c.spheres) {
      body.addShape(new CANNON.Sphere(s.radius), new CANNON.Vec3(0, s.y, 0));
    }
    this.world.addBody(body);
    return body;
  }

  isCharacter(body) {
    return body.collisionFilterGroup === GROUP.CHARACTER;
  }

  // Before stepping: accelerate the body toward the controller's desired velocity.
  // The change per frame is capped by maxAcceleration, so her pushing force is
  // limited (mass × maxAcceleration). Light objects get shoved; heavy ones,
  // whose friction is stronger than that force, stop her instead.
  driveCharacter(body, desired, dt) {
    const maxChange = this.config.character.maxAcceleration * dt;
    let dx = desired.x - body.velocity.x;
    let dz = desired.z - body.velocity.z;
    const len = Math.hypot(dx, dz);
    if (len > maxChange) {
      dx *= maxChange / len;
      dz *= maxChange / len;
    }
    body.velocity.x += dx;
    body.velocity.z += dz;
    body.velocity.y = 0;
  }

  // After stepping: put the visible character where physics allowed it to go.
  syncCharacterFromBody(body, controller) {
    const target = controller._target;
    if (!target) return;
    target.position.x = body.interpolatedPosition.x;
    target.position.z = body.interpolatedPosition.z;
    controller._position.copy(target.position);
  }

  // ---------- stepping ----------

  update(deltaTime) {
    this.world.step(this.config.fixedTimeStep, deltaTime, this.config.maxSubSteps);

    // Interpolated values keep motion smooth when the screen refresh rate
    // doesn't match the fixed physics rate (e.g. 120 Hz displays).
    for (const { body, mesh } of this.objects) {
      mesh.position.copy(body.interpolatedPosition);
      mesh.quaternion.copy(body.interpolatedQuaternion);
    }
  }

  // ---------- mouse interaction ----------

  getInteractableObjects() {
    return this.objects.map((o) => o.mesh);
  }

  getBodyFromMesh(mesh) {
    return this.objects.find((o) => o.mesh === mesh)?.body ?? null;
  }

  // Called every frame while an object is held: steer it horizontally toward
  // the point under the pointer. Velocity-based, so it works the same for any
  // mass and frame rate. Gravity still acts, so it slides along the ground.
  dragToward(body, target) {
    if (body.mass === 0) return; // fixed objects can't be dragged
    const { followSpeed, maxSpeed } = this.config.drag;
    let vx = (target.x - body.position.x) * followSpeed;
    let vz = (target.z - body.position.z) * followSpeed;
    const len = Math.hypot(vx, vz);
    if (len > maxSpeed) {
      vx *= maxSpeed / len;
      vz *= maxSpeed / len;
    }
    body.wakeUp();
    body.velocity.x = vx;
    body.velocity.z = vz;
  }
}

// ---------- shape factories ----------
// Each returns a matching cannon-es shape and Three.js geometry.
// To support a new type (e.g. "cylinder"), add a function here.
const SHAPES = {
  box(def) {
    const [w, h, d] = def.size;
    return {
      shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)),
      geometry: new THREE.BoxGeometry(w, h, d),
    };
  },
  sphere(def) {
    const r = def.size;
    return {
      shape: new CANNON.Sphere(r),
      geometry: new THREE.SphereGeometry(r, 32, 16),
    };
  },
  // A ready-made letter geometry with a box around it
  letter(def) {
    return { shape: SHAPES.box(def).shape, geometry: def.geometry };
  },
};
