import * as THREE from "three";
import { IS_TOUCH } from "../core/device.js";



// ==========================================
// CAMERA CONTROLLER CLASS
// ==========================================

/**
 * Free orbital camera that rotates around the character
 * Uses pointer lock for mouse control
 * Always active - mouse movement orbits camera around target
 * Preserves initial camera position and angles
 */

export class ThirdPersonCamera {
  constructor(params) {
    this._params = params;
    this._camera = params.camera;

    this._currentPosition = new THREE.Vector3();
    this._currentLookat = new THREE.Vector3();

    // Orbital rotation angles - initialize from current camera position
    this._azimuthAngle = 160;
    this._polarAngle = Math.PI / 3;
    this._distance = 35;
    this._zoom = 1; // pinch zoom on touch screens
    this._touchSensitivity = 0.006; // radians per CSS pixel swiped

    // Auto-follow: swing round behind her while she is steered with the keyboard
    this._followSpeed = 2.5; // higher = catches up faster, per second
    this._followDelay = 1.5; // seconds to leave the view alone after mouse look
    this._sinceMouseLook = Infinity;

    this.followPaused = false; // set by World.js where there's no room to swing

    // Indoors the camera moves in close and stays under the ceiling
    this._room = null; // { ceiling } while she is inside, see setIndoors
    this._indoorBlend = 0; // 0 outside, 1 indoors; eases between them
    this._indoorDistance = 24;

    // Mouse tracking for orbital camera
    this._mouseSensitivity = 0.002;
    this._isPointerLocked = false;

    // Mouse and pointer lock event listeners
    this._onMouseMove = this._onMouseMove.bind(this);
    this._onPointerLockChange = this._onPointerLockChange.bind(this);
    this._onPointerLockError = this._onPointerLockError.bind(this);

    document.addEventListener('mousemove', this._onMouseMove);
    document.addEventListener('pointerlockchange', this._onPointerLockChange);
    document.addEventListener('pointerlockerror', this._onPointerLockError);

    // Initialize camera angles from current position (delayed until character is loaded)
    this._initializeCameraAngles();

    console.log('Free camera initialized. Click empty space to enable camera control.');
  }

  _initializeCameraAngles() {
    // Use manual camera settings instead of calculating from current position
    // This allows you to control the initial camera angle and distance
    console.log('Using manual camera settings:', {
      azimuth: this._azimuthAngle,
      polar: this._polarAngle,
      distance: this._distance
    });

    // All angle calculations are now commented out - use manual values above
    /*
    if (!this._params.target || !this._params.target.Position) {
      console.log('Character not loaded yet, using default angles');
      return;
    }
    const characterPos = this._params.target.Position;
    const offset = this._camera.position.clone().sub(characterPos);
    this._distance = offset.length();

    if (this._distance > 0) {
      this._azimuthAngle = Math.atan2(offset.x, offset.z);
      this._polarAngle = Math.acos(Math.max(-1, Math.min(1, offset.y / this._distance)));
    }
    */
  }

  // Public method to enable pointer lock (called from World.js)
  enablePointerLock() {
    const canvas = this._params.canvas || document.body;
    canvas.requestPointerLock = canvas.requestPointerLock ||
                                  canvas.mozRequestPointerLock ||
                                  canvas.webkitRequestPointerLock;
    if (canvas.requestPointerLock) {
      canvas.requestPointerLock();
      console.log('Free camera enabled - move mouse to orbit around character');
    } else {
      console.error('Pointer lock not supported');
    }
  }

  // Public method to check if pointer lock is active
  isPointerLocked() {
    return this._isPointerLocked;
  }

  // Public method to disable pointer lock
  disablePointerLock() {
    if (document.exitPointerLock) {
      document.exitPointerLock();
      console.log('Free camera disabled');
    }
  }

  _onPointerLockChange() {
    const canvas = this._params.canvas || document.body;
    this._isPointerLocked = document.pointerLockElement === canvas ||
                             document.mozPointerLockElement === canvas ||
                             document.webkitPointerLockElement === canvas;

    if (this._isPointerLocked) {
      console.log('✓ Free camera ACTIVE - Move mouse to orbit. Press ESC or click to exit.');
    } else {
      console.log('✗ Free camera DISABLED - Click empty space to enable');
    }
  }

  _onPointerLockError() {
    console.error('Pointer lock error');
  }

  _onMouseMove(event) {
    if (!this._isPointerLocked) return;

    // movementX/Y gives us the mouse movement delta directly when pointer is locked
    const deltaX = event.movementX || event.mozMovementX || event.webkitMovementX || 0;
    const deltaY = event.movementY || event.mozMovementY || event.webkitMovementY || 0;

    this._rotate(deltaX * this._mouseSensitivity, deltaY * this._mouseSensitivity);
    this._sinceMouseLook = 0;
  }

  // One-finger swipe (called from World.js), in CSS pixels
  swipe(deltaX, deltaY) {
    this._rotate(deltaX * this._touchSensitivity, deltaY * this._touchSensitivity);
  }

  // Two-finger pinch: scale > 1 means the fingers moved apart (zoom in)
  pinch(scale) {
    this._zoom = Math.max(0.5, Math.min(2, this._zoom / scale));
  }

  // Portrait screens are narrow, so stand further back to fit the same scene
  get _viewDistance() {
    const portrait = IS_TOUCH && this._camera.aspect < 1;
    const outside = this._distance * this._zoom * (portrait ? 2.1 : 1);
    const inside = this._indoorDistance * THREE.MathUtils.clamp(this._zoom, 0.7, 1.3);
    return THREE.MathUtils.lerp(outside, inside, this._indoorBlend);
  }

  // room: { ceiling } while she is indoors, or null. The camera eases in close.
  setIndoors(room) {
    this._room = room;
  }

  // Which way is "up" on the joystick: the direction the camera looks, as a turn around y
  get heading() {
    const view = this._camera.getWorldDirection(new THREE.Vector3());
    return Math.atan2(view.x, view.z);
  }

  _rotate(azimuth, polar) {
    this._azimuthAngle -= azimuth;
    this._polarAngle -= polar;

    // Stop just short of straight above, and just above the ground
    const minPolarAngle = 0.1;
    const maxPolarAngle = 1.5;
    this._polarAngle = Math.max(minPolarAngle, Math.min(maxPolarAngle, this._polarAngle));

    // Wrap azimuth angle to keep it in reasonable range
    if (this._azimuthAngle > Math.PI * 2) this._azimuthAngle -= Math.PI * 2;
    if (this._azimuthAngle < -Math.PI * 2) this._azimuthAngle += Math.PI * 2;
  }

  // Eases the camera round to behind her. Only while she is being steered, so
  // you can still look at her from any side when she stands still.
  _followBehind(timeElapsed) {
    this._sinceMouseLook += timeElapsed;
    if (this.followPaused) return;
    if (this._sinceMouseLook < this._followDelay || !this._params.target.isKeyboardSteering) return;

    const facing = new THREE.Vector3(0, 0, 1).applyQuaternion(this._params.target.Rotation);
    const behind = Math.atan2(-facing.x, -facing.z);
    // Shortest way round, between -PI and PI
    const difference = behind - this._azimuthAngle;
    const turn = Math.atan2(Math.sin(difference), Math.cos(difference));
    this._azimuthAngle += turn * (1 - Math.exp(-this._followSpeed * timeElapsed));
  }

  // Pulls the camera in front of any wall between it and her
  _avoidWalls(characterPos) {
    const head = new THREE.Vector3(0, 12, 0).add(characterPos);
    const distance = this._params.walls.distanceToWall(head, this._currentPosition);
    if (distance === null) return;

    const direction = this._currentPosition.clone().sub(head).normalize();
    const room = Math.max(distance - 1.5, 0);
    this._camera.position.copy(head).addScaledVector(direction, room);
    // Very close: rise above her, rather than looking through her head
    this._camera.position.y += Math.max(0, 12 - room) * 0.8;
  }

  Update(timeElapsed) {
    // Check if character loaded and angles not initialized yet
    if (this._distance === 30 && this._params.target && this._params.target.Position) {
      this._initializeCameraAngles();
    }

    // Always use orbital camera
    const characterPos = this._params.target.Position;
    if (!characterPos) return;

    const goal = this._room ? 1 : 0;
    this._indoorBlend += (goal - this._indoorBlend) * (1 - Math.exp(-4 * timeElapsed));

    this._followBehind(timeElapsed);

    // Calculate camera position based on spherical coordinates
    const distance = this._viewDistance;
    // Indoors, don't look straight down or up from the floor: she'd be cut off
    const b = this._indoorBlend;
    const polar = THREE.MathUtils.clamp(this._polarAngle, 0.1 + 0.5 * b, 1.5 - 0.2 * b);
    const x = distance * Math.sin(polar) * Math.sin(this._azimuthAngle);
    const y = distance * Math.cos(polar);
    const z = distance * Math.sin(polar) * Math.cos(this._azimuthAngle);

    // Apply smooth interpolation for camera movement
    const targetPosition = new THREE.Vector3(
      characterPos.x + x,
      characterPos.y + y,
      characterPos.z + z
    );

    // Look ahead of the character in the direction they're facing
    // Indoors, look closer and higher: at her, not the floor
    const lookAheadDistance = 10 - 6 * this._indoorBlend;
    const lookAtOffset = new THREE.Vector3(0, 5 + 6 * this._indoorBlend, lookAheadDistance);
    lookAtOffset.applyQuaternion(this._params.target.Rotation); // Apply character's rotation
    const lookAtTarget = characterPos.clone().add(lookAtOffset);

    // Smooth camera movement
    const t = 1.0 - Math.pow(0.001, timeElapsed);
    this._currentPosition.lerp(targetPosition, t);
    this._currentLookat.lerp(lookAtTarget, t);

    this._camera.position.copy(this._currentPosition);
    this._avoidWalls(characterPos);
    if (this._room) {
      this._camera.position.y = Math.min(this._camera.position.y, this._room.ceiling - 2);
    }
    this._camera.lookAt(this._currentLookat);
  }

  // Clean up event listeners
  dispose() {
    document.removeEventListener('mousemove', this._onMouseMove);
    document.removeEventListener('pointerlockchange', this._onPointerLockChange);
    document.removeEventListener('pointerlockerror', this._onPointerLockError);

    // Exit pointer lock if active
    if (this._isPointerLocked && document.exitPointerLock) {
      document.exitPointerLock();
    }
  }
}
