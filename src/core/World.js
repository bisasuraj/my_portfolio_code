import * as THREE from "three";
import { CharacterController } from '../character/CharacterController.js';
import { ThirdPersonCamera } from '../camera/ThirdPersonCamera.js';
import { SceneSetup } from '../scene/SceneSetup.js';
import { TextElements } from '../scene/TextElements.js';
import { PhysicsWorld } from '../physics/PhysicsWorld.js';
import { WelcomeSign } from '../scene/WelcomeSign.js';
import { Park } from '../scene/Park.js';
import { Yard } from '../scene/Yard.js';
import { House } from '../scene/House.js';
import { NameLetters } from '../scene/NameLetters.js';
import { SCENE_OBJECTS } from '../scene/sceneObjects.js';

export class World {
  constructor() {
    this._Initialize();
  }

  _Initialize() {
    // Use SceneSetup for clean initialization
    this._threejs = SceneSetup.createRenderer();
    this._camera = SceneSetup.createCamera();
    this._scene = SceneSetup.createScene();

    // Initialize physics world
    this._physics = new PhysicsWorld();

    // Set up mouse interaction
    this._setupMouseInteraction();

    // Create ground
    SceneSetup.createGround(this._scene);

    // Initialize arrays for animations and timing
    this._mixers = [];
    this._previousRAF = null;

    // Load character and environment
    this._LoadAnimatedModel();
    this._house = new House(this._scene, this._physics);
    this._yard = new Yard(this._scene, this._physics);
    this._park = new Park(this._scene, this._physics, this._house.materials.tiles);
    new WelcomeSign(this._scene, this._physics);
    TextElements.loadAndCreateText(this._scene, (font) => {
      this._nameLetters = new NameLetters(this._scene, this._physics, font);
    });

    // Add physics objects listed in scene/sceneObjects.js
    this._addPhysicsObjects();

    // Handle window resizing
    window.addEventListener("resize", () => this._OnWindowResize(), false);

    // Handle mobile viewport changes (address bar show/hide)
    window.visualViewport?.addEventListener("resize", () => this._OnWindowResize(), false);

    // Start the animation loop
    this._RAF();
  }

  _setupMouseInteraction() {
    this._raycaster = new THREE.Raycaster();
    this._mouse = { x: undefined, y: undefined };
    this._hoveredObject = null;
    this._draggedBody = null;
    this._dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this._dragOffset = new THREE.Vector3(); // grab point -> object centre
    this._dragTarget = null;                // where the object should go

    addEventListener("mousemove", (event) => {
      this._mouse.x = (event.clientX / innerWidth) * 2 - 1;
      this._mouse.y = -(event.clientY / innerHeight) * 2 + 1;
      this._checkHover();
      this._handleDrag(event);
    });

    addEventListener("mousedown", (event) => {
      this._startDrag();
    });

    addEventListener("mouseup", (event) => {
      this._endDrag();
    });

    addEventListener("click", (event) => {
      this._handleClick();
    });

    this._setupTouch(this._threejs.domElement);
  }

  // Touch: drag a crate to move it, swipe anywhere else to orbit the camera,
  // pinch to zoom, tap the LinkedIn icon to open it. Listening on the canvas
  // keeps joystick and button touches out of here.
  _setupTouch(canvas) {
    const touches = new Map(); // pointerId -> last position
    let dragPointer = null; // finger holding a crate
    let tapStart = null;

    const aim = (event) => {
      this._mouse.x = (event.clientX / innerWidth) * 2 - 1;
      this._mouse.y = -(event.clientY / innerHeight) * 2 + 1;
    };
    const gap = () => {
      const [a, b] = [...touches.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };

    canvas.addEventListener("pointerdown", (event) => {
      if (event.pointerType !== "touch") return;
      aim(event);
      if (dragPointer === null && touches.size === 0) {
        this._startDrag();
        if (this._draggedBody) {
          dragPointer = event.pointerId;
          return;
        }
      }
      touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
      tapStart = touches.size === 1 ? { x: event.clientX, y: event.clientY } : null;
    });

    canvas.addEventListener("pointermove", (event) => {
      if (event.pointerId === dragPointer) {
        aim(event);
        this._handleDrag();
        return;
      }
      const last = touches.get(event.pointerId);
      if (!last) return;

      const before = touches.size === 2 ? gap() : 0;
      const dx = event.clientX - last.x;
      const dy = event.clientY - last.y;
      last.x = event.clientX;
      last.y = event.clientY;

      if (touches.size === 1) {
        this._thirdPersonCamera.swipe(dx, dy);
      } else if (before > 0) {
        this._thirdPersonCamera.pinch(gap() / before);
      }
    });

    const release = (event) => {
      if (event.pointerId === dragPointer) {
        dragPointer = null;
        this._endDrag();
      }
      touches.delete(event.pointerId);
    };
    canvas.addEventListener("pointerup", (event) => {
      const tapped =
        touches.has(event.pointerId) &&
        tapStart &&
        Math.hypot(event.clientX - tapStart.x, event.clientY - tapStart.y) < 10;
      release(event);
      if (tapped) {
        aim(event);
        this._openLinkUnderPointer();
      }
    });
    canvas.addEventListener("pointercancel", release);

    // Stop the browser replaying touches as mouse events (that would toggle pointer lock)
    canvas.addEventListener("touchend", (event) => {
      if (event.cancelable) event.preventDefault();
    }, { passive: false });
  }

  _checkHover() {
    if (!this._camera || this._mouse.x === undefined) return;

    this._raycaster.setFromCamera(this._mouse, this._camera);

    // Check for LinkedIn icon first
    const textInteractables = TextElements.getInteractableObjects();
    const textIntersects = this._raycaster.intersectObjects(textInteractables, true);

    if (textIntersects.length > 0) {
      let object = textIntersects[0].object;
      while (object.parent && !object.userData.isLinkedInIcon) {
        object = object.parent;
      }

      if (object.userData.isLinkedInIcon && this._hoveredObject !== object) {
        document.body.style.cursor = "pointer";
        if (object.userData.glowMaterial) {
          object.userData.glowMaterial.opacity = 0.7;
        }
        this._hoveredObject = object;
      }
      return;
    }

    // Check for physics objects
    const physicsObjects = this._physics.getInteractableObjects();
    const physicsIntersects = this._raycaster.intersectObjects(physicsObjects, false);

    if (physicsIntersects.length > 0) {
      document.body.style.cursor = "grab";
      this._hoveredObject = physicsIntersects[0].object;
    } else {
      // Hover off
      if (this._hoveredObject) {
        document.body.style.cursor = "default";
        if (this._hoveredObject.userData.glowMaterial) {
          this._hoveredObject.userData.glowMaterial.opacity = 0;
        }
        this._hoveredObject = null;
      }
    }
  }

  _startDrag() {
    if (!this._camera || this._mouse.x === undefined) return;

    this._raycaster.setFromCamera(this._mouse, this._camera);
    const physicsObjects = this._physics.getInteractableObjects();
    const intersects = this._raycaster.intersectObjects(physicsObjects, false);

    if (intersects.length > 0) {
      const mesh = intersects[0].object;
      this._draggedBody = this._physics.getBodyFromMesh(mesh);

      if (this._draggedBody) {
        document.body.style.cursor = "grabbing";
        // Drag along a horizontal plane at the grab height, keeping the
        // offset between where it was grabbed and its centre
        const hit = intersects[0].point;
        this._dragPlane.constant = -hit.y;
        const p = this._draggedBody.position;
        this._dragOffset.set(p.x - hit.x, 0, p.z - hit.z);
        this._dragTarget = null;
      }
    }
  }

  _handleDrag(event) {
    if (!this._draggedBody || !this._camera) return;

    this._raycaster.setFromCamera(this._mouse, this._camera);
    const newPoint = new THREE.Vector3();

    if (this._raycaster.ray.intersectPlane(this._dragPlane, newPoint)) {
      // Only store the target; _Step steers the object toward it every frame
      this._dragTarget = newPoint.add(this._dragOffset);
    }
  }

  _endDrag() {
    if (this._draggedBody) {
      this._draggedBody = null;
      this._dragTarget = null;
      document.body.style.cursor = "default";
    }
  }

  // Opens the LinkedIn page if the pointer is on the icon. Returns true if it did.
  _openLinkUnderPointer() {
    this._raycaster.setFromCamera(this._mouse, this._camera);
    const intersects = this._raycaster.intersectObjects(TextElements.getInteractableObjects(), true);
    if (intersects.length === 0) return false;

    let object = intersects[0].object;
    while (object.parent && !object.userData.isLinkedInIcon) {
      object = object.parent;
    }
    if (!object.userData.url) return false;

    window.open(object.userData.url, "_blank");
    return true;
  }

  _handleClick() {
    if (!this._camera || this._mouse.x === undefined) return;

    if (this._openLinkUnderPointer()) return; // Don't enable camera if clicking on icon

    // Check if clicking on physics objects
    const physicsObjects = this._physics.getInteractableObjects();
    if (physicsObjects.length > 0) {
      const physicsIntersects = this._raycaster.intersectObjects(physicsObjects, false);
      if (physicsIntersects.length > 0) {
        return; // Don't enable camera if clicking on physics object
      }
    }

    // If we get here, clicked on empty space - enable free camera
    if (this._thirdPersonCamera) {
      // Toggle pointer lock on/off with each click
      if (this._thirdPersonCamera.isPointerLocked()) {
        console.log('Clicked again - disabling free camera');
        this._thirdPersonCamera.disablePointerLock();
      } else {
        console.log('Clicked empty space - enabling free camera');
        this._thirdPersonCamera.enablePointerLock();
      }
    }
  }

  _LoadAnimatedModel() {
    const params = {
      camera: this._camera,
      scene: this._scene,
    };

    this._controls = new CharacterController(params);

    this._thirdPersonCamera = new ThirdPersonCamera({
      camera: this._camera,
      target: this._controls,
      canvas: this._threejs.domElement, // Pass the canvas for pointer lock
      walls: this._physics,
    });

    // Add character physics collider after character is loaded
    // We'll check if character is ready in the update loop
    this._characterBody = null;
  }

  _addPhysicsObjects() {
    for (const def of SCENE_OBJECTS) {
      this._physics.addObject(def, this._scene);
    }
  }

  _OnWindowResize() {
    this._camera.aspect = window.innerWidth / window.innerHeight;
    this._camera.updateProjectionMatrix();
    this._threejs.setSize(window.innerWidth, window.innerHeight);
  }

  _RAF() {
    window.requestAnimationFrame((currentTime) => {
      if (this._previousRAF === null) {
        this._previousRAF = currentTime;
      }

      this._RAF();

      this._threejs.render(this._scene, this._camera);
      this._Step(currentTime - this._previousRAF);
      this._previousRAF = currentTime;
    });
  }

  _Step(timeElapsed) {
    // Clamp so a long pause (e.g. switching tabs) doesn't teleport the character
    const timeElapsedS = Math.min(timeElapsed * 0.001, 0.1);

    if (this._mixers) {
      this._mixers.forEach((mixer) => mixer.update(timeElapsedS));
    }

    if (this._controls) {
      if (this._thirdPersonCamera) this._controls.cameraHeading = this._thirdPersonCamera.heading;

      // 1. Controller works out where the character wants to go (animation + desired velocity)
      this._controls.Update(timeElapsedS);

      // Create the character's physics body once the model is loaded
      if (!this._characterBody && this._controls._target) {
        this._characterBody = this._physics.addCharacterCollider(this._controls);
        this._controls.usePhysicsMovement(true);
      }

      // 2. Physics moves her at that velocity, resolving contacts with objects
      if (this._characterBody) {
        this._physics.driveCharacter(this._characterBody, this._controls.desiredVelocity, timeElapsedS);
      }
    }

    if (this._draggedBody && this._dragTarget) {
      this._physics.dragToward(this._draggedBody, this._dragTarget);
    }

    if (this._characterBody) this._nameLetters?.update(timeElapsedS, this._characterBody);
    this._yard.update(timeElapsedS);
    this._park.update(timeElapsedS);
    this._physics.update(timeElapsedS);

    // 3. The visible model follows the physics body
    if (this._characterBody) {
      this._physics.syncCharacterFromBody(this._characterBody, this._controls);
      SceneSetup.moveShadowsTo(this._scene, this._characterBody.position);
    }

    // 4. Camera last, so it follows the final position (no jitter)
    if (this._thirdPersonCamera) {
      if (this._characterBody) {
        const position = this._controls.Position;
        this._thirdPersonCamera.setIndoors(this._house.isInside(position) ? this._house.room : null);
        this._thirdPersonCamera.followPaused = this._house.isOnVeranda(position);
      }
      this._thirdPersonCamera.Update(timeElapsedS);
    }
  }
}