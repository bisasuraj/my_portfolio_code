// ==========================================
// INPUT HANDLER CLASS
// ==========================================

/**
 * Handles keyboard input for character movement
 * Tracks which keys are currently pressed
 */
export class CharacterInput {
  constructor() {
    this._Init();
  }

  _Init() {
    this._keys = {
      forward: false,
      backward: false,
      left: false,
      right: false,
      space: false,
      shift: false,
    };

    // Joystick state
    this._joystickActive = false;
    this._joystickVector = { x: 0, y: 0 };

    // Keyboard input
    document.addEventListener("keydown", (e) => this._onKeyDown(e), false);
    document.addEventListener("keyup", (e) => this._onKeyUp(e), false);

    // Setup virtual joystick
    this._setupJoystick();
  }

  _setupJoystick() {
    const trySetup = () => {
      const container = document.getElementById("joystick-container");
      const stick = document.getElementById("joystick-stick");
      const base = document.getElementById("joystick-base");

      if (!container || !stick || !base) {
        setTimeout(trySetup, 100);
        return;
      }

      // Pointer events, tied to the one finger that grabbed the stick, so other
      // fingers can move the camera at the same time.
      let activePointer = null;

      const update = (event) => {
        const rect = base.getBoundingClientRect();
        const maxDistance = rect.width * 0.33; // how far the stick travels
        let x = event.clientX - (rect.left + rect.width / 2);
        let y = event.clientY - (rect.top + rect.height / 2);

        const distance = Math.hypot(x, y);
        if (distance > maxDistance) {
          x *= maxDistance / distance;
          y *= maxDistance / distance;
        }

        stick.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`;
        this._joystickVector.x = x / maxDistance;
        this._joystickVector.y = y / maxDistance;

        // CharacterController turns her toward the stick, so any push is "forward".
        // Pushing it all the way out runs.
        const push = Math.min(distance / maxDistance, 1);
        this._joystickActive = push > 0.25;
        this._keys.forward = this._joystickActive;
        this._keys.shift = push > 0.95;
      };

      container.addEventListener("pointerdown", (event) => {
        if (activePointer !== null) return;
        event.preventDefault();
        activePointer = event.pointerId;
        container.setPointerCapture(event.pointerId);
        stick.classList.add("active");
        update(event);
      });

      container.addEventListener("pointermove", (event) => {
        if (event.pointerId === activePointer) update(event);
      });

      const release = (event) => {
        if (event.pointerId !== activePointer) return;
        activePointer = null;
        stick.style.transform = "translate(-50%, -50%)";
        stick.classList.remove("active");
        this._joystickVector.x = 0;
        this._joystickVector.y = 0;
        this._joystickActive = false;
        this._keys.forward = false;
        this._keys.shift = false;
      };
      container.addEventListener("pointerup", release);
      container.addEventListener("pointercancel", release);

      const dance = document.getElementById("dance-button");
      dance?.addEventListener("pointerdown", () => (this._keys.space = true));
      for (const type of ["pointerup", "pointercancel", "pointerleave"]) {
        dance?.addEventListener(type, () => (this._keys.space = false));
      }
    };

    trySetup();
  }

  // Stick angle in radians (0 = pushed up, positive = left), or null when idle
  get joystickAngle() {
    if (!this._joystickActive) return null;
    return Math.atan2(-this._joystickVector.x, -this._joystickVector.y);
  }

  _onKeyDown(event) {
    switch (event.code) {
      case "KeyW":
      case "ArrowUp":
        this._keys.forward = true;
        break;
      case "KeyA":
      case "ArrowLeft":
        this._keys.left = true;
        break;
      case "KeyS":
      case "ArrowDown":
        this._keys.backward = true;
        break;
      case "KeyD":
      case "ArrowRight":
        this._keys.right = true;
        break;
      case "Space":
        this._keys.space = true;
        break;
      case "ShiftLeft":
      case "ShiftRight":
        this._keys.shift = true;
        break;
    }
  }

  _onKeyUp(event) {
    switch (event.code) {
      case "KeyW":
      case "ArrowUp":
        this._keys.forward = false;
        break;
      case "KeyA":
      case "ArrowLeft":
        this._keys.left = false;
        break;
      case "KeyS":
      case "ArrowDown":
        this._keys.backward = false;
        break;
      case "KeyD":
      case "ArrowRight":
        this._keys.right = false;
        break;
      case "Space":
        this._keys.space = false;
        break;
      case "ShiftLeft":
      case "ShiftRight":
        this._keys.shift = false;
        break;
    }
  }
}
