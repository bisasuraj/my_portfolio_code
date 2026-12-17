import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { CharacterInput } from './CharacterInput.js';
import { AnimationProxy } from './animations/AnimationProxy.js';
import { CharacterFSM } from './animations/CharacterFSM.js'; // Changed!

export class CharacterController {
  constructor(params) {
    this._Init(params);
  }

  _Init(params) {
    this._params = params;
    
    this._decceleration = new THREE.Vector3(-0.0005, -0.0001, -5.0);
    this._acceleration = new THREE.Vector3(1, 0.25, 50.0);
    this._velocity = new THREE.Vector3(0, 0, 0);
    this._position = new THREE.Vector3();

    // When physics drives movement, Update() only fills desiredVelocity and
    // World moves the character through the physics body.
    this._usePhysics = false;
    this.desiredVelocity = new THREE.Vector3();

    this._animations = {};
    this._input = new CharacterInput();
    this._stateMachine = new CharacterFSM(
      new AnimationProxy(this._animations)
    );

    this._LoadModels();
  }

  _LoadModels() {
    this._setupLoadingScreen();

    // One compressed file holds the character, its textures and all four animations.
    // Converted from the original FBX files with tools/convert-character (see its README).
    const characterPath = "resources/character/character.glb";
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);

    this._setupLoadingProgress(loader);

    loader.load(
      characterPath,
      (gltf) => this._onCharacterLoaded(gltf),
      undefined,
      (err) => console.error("Failed to load character.glb:", err)
    );
  }

  _setupLoadingScreen() {
    const canvas = document.getElementsByTagName("canvas");
    console.log("Canvas elements found:", canvas.length);

    if (canvas[0]) {
      canvas[0].style.display = "none";
      console.log("Canvas hidden during loading");
    } else {
      console.warn("No canvas found");
    }
  }

_setupLoadingProgress(loader) {
  const progressBar = document.getElementById("progress-bar");
  const percentText = document.getElementById("loading-percent");

  loader.manager.onProgress = function (url, loaded, total) {
    const progress = (loaded / total) * 100;
    if (progressBar) progressBar.style.width = progress + "%";
    if (percentText) percentText.textContent = Math.floor(progress) + "%";
  };

  // Character, fonts and textures use the default manager; animations use their own.
  // Only hide the loading screen once BOTH are done, so the character never appears frozen.
  this._assetsLoaded = false;
  this._animationsLoaded = false;
  loader.manager.onLoad = () => {
    this._assetsLoaded = true;
    this._tryHideLoadingScreen();
  };
}

_tryHideLoadingScreen() {
  if (!this._assetsLoaded || !this._animationsLoaded) return;
  const loadingScreen = document.getElementById("loading-screen");
  if (loadingScreen) {
    loadingScreen.classList.add("hidden"); // fade out
    setTimeout(() => loadingScreen.remove(), 1000);
  }
  const canvas = document.getElementsByTagName("canvas")[0];
  if (canvas) canvas.style.display = "block";
}

  _onCharacterLoaded(gltf) {
    const model = gltf.scene;

    model.traverse((child) => {
      child.castShadow = true;
      if (child.isSkinnedMesh) {
        // glTF stores a PBR material; rebuild the original FBX Phong look exactly.
        // The FBX specular map was a flat 56/255, so it is folded into the specular colour.
        const old = child.material;
        child.material = new THREE.MeshPhongMaterial({
          name: old.name,
          map: old.map,
          normalMap: old.normalMap,
          normalScale: old.normalScale,
          color: 0xcccccc,
          specular: new THREE.Color(0x7f7f7f).multiplyScalar(56 / 255),
          shininess: 20,
        });
        old.dispose();
        child.frustumCulled = false; // skinned meshes can be culled wrongly while animating
      }
    });

    model.scale.setScalar(0.1);

    this._target = model;
    this._params.scene.add(this._target);

    this._mixer = new THREE.AnimationMixer(this._target);
    for (const clip of gltf.animations) {
      this._animations[clip.name] = { clip, action: this._mixer.clipAction(clip) };
    }

    this._stateMachine.SetState("idle");
    this._animationsLoaded = true;
    this._tryHideLoadingScreen();
  }

  usePhysicsMovement(enabled) {
    this._usePhysics = enabled;
  }

  get Position() {
    return this._position;
  }

  get Rotation() {
    if (!this._target) {
      return new THREE.Quaternion();
    }
    return this._target.quaternion;
  }

  // Set by World.js every frame: which way "up" on the joystick points
  cameraHeading = 0;

  // True while she is walked or turned with the keyboard
  get isKeyboardSteering() {
    const { forward, backward, left, right } = this._input._keys;
    return this._input.joystickAngle === null && (forward || backward || left || right);
  }

  Update(timeInSeconds) {
    if (!this._stateMachine._currentState) {
      return;
    }

    this._stateMachine.Update(timeInSeconds, this._input);

    const velocity = this._velocity;
    const frameDecceleration = new THREE.Vector3(
      velocity.x * this._decceleration.x,
      velocity.y * this._decceleration.y,
      velocity.z * this._decceleration.z
    );
    
    frameDecceleration.multiplyScalar(timeInSeconds);
    frameDecceleration.z = Math.sign(frameDecceleration.z) * 
                          Math.min(Math.abs(frameDecceleration.z), Math.abs(velocity.z));

    velocity.add(frameDecceleration);

    const controlObject = this._target;
    const quaternion = new THREE.Quaternion();
    const axis = new THREE.Vector3();
    const rotation = controlObject.quaternion.clone();

    const acc = this._acceleration.clone();
    if (this._input._keys.shift) {
      acc.multiplyScalar(5.0);
    }

    if (this._stateMachine._currentState.Name == "dance") {
      acc.multiplyScalar(0.0);
    }

    if (this._input._keys.forward) {
      velocity.z += acc.z * timeInSeconds;
    }
    if (this._input._keys.backward) {
      velocity.z -= acc.z * timeInSeconds;
    }

    if (this._input._keys.left) {
      axis.set(0, 1, 0);
      quaternion.setFromAxisAngle(axis, 2.0 * Math.PI * timeInSeconds * this._acceleration.y);
      rotation.multiply(quaternion);
    }
    if (this._input._keys.right) {
      axis.set(0, 1, 0);
      quaternion.setFromAxisAngle(axis, 2.0 * -Math.PI * timeInSeconds * this._acceleration.y);
      rotation.multiply(quaternion);
    }

    // Joystick: turn her toward where the stick points, as seen by the camera
    const stickAngle = this._input.joystickAngle;
    if (stickAngle !== null && this._stateMachine._currentState.Name != "dance") {
      axis.set(0, 1, 0);
      quaternion.setFromAxisAngle(axis, this.cameraHeading + stickAngle);
      rotation.slerp(quaternion, 1 - Math.exp(-10 * timeInSeconds));
    }

    controlObject.quaternion.copy(rotation);

    const oldPosition = new THREE.Vector3();
    oldPosition.copy(controlObject.position);

    const forward = new THREE.Vector3(0, 0, 1);
    forward.applyQuaternion(controlObject.quaternion);
    forward.normalize();

    const sideways = new THREE.Vector3(1, 0, 0);
    sideways.applyQuaternion(controlObject.quaternion);
    sideways.normalize();

    sideways.multiplyScalar(velocity.x);
    forward.multiplyScalar(velocity.z);
    this.desiredVelocity.copy(forward).add(sideways);

    if (!this._usePhysics) {
      controlObject.position.addScaledVector(this.desiredVelocity, timeInSeconds);
      this._position.copy(controlObject.position);
    }

    if (this._mixer) {
      this._mixer.update(timeInSeconds);
    }
  }
}