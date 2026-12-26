import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  type AllowedMass,
  type AllowedN1,
  type SimulationSample,
} from '../physics/flywheelPhysics';
import { createFlywheelRig, RIG_CONSTANTS } from '../scene/flywheelRig';
import { createLabTextures } from '../scene/textures';

export type CameraPreset = 'overview' | 'axle' | 'pointer' | 'whiteboard' | 'caliper';

const CAMERA_PRESETS: Record<
  CameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  overview: {
    pos: [0.3, 5.2, 16.8],
    target: [0.3, 4.45, 0.85],
  },
  axle: {
    pos: [RIG_CONSTANTS.flywheelX + 1.85, RIG_CONSTANTS.axleY + 0.35, 6.25],
    target: [RIG_CONSTANTS.flywheelX + 0.05, RIG_CONSTANTS.axleY - 0.1, 2.55],
  },
  pointer: {
    pos: [RIG_CONSTANTS.flywheelX - 2.35, RIG_CONSTANTS.axleY + 1.45, 5.8],
    target: [RIG_CONSTANTS.flywheelX - 1.15, RIG_CONSTANTS.axleY + 0.82, RIG_CONSTANTS.flywheelZ + 0.15],
  },
  whiteboard: {
    pos: [RIG_CONSTANTS.whiteboardX, RIG_CONSTANTS.whiteboardY, 6.8],
    target: [RIG_CONSTANTS.whiteboardX, RIG_CONSTANTS.whiteboardY, 0.05],
  },
  caliper: {
    pos: [RIG_CONSTANTS.flywheelX + 0.85, RIG_CONSTANTS.axleY + 0.55, 5.85],
    target: [RIG_CONSTANTS.flywheelX + 0.65, RIG_CONSTANTS.axleY + 0.12, RIG_CONSTANTS.windingAxleEndZ - 0.18],
  },
};

export interface FlywheelCanvasProps {
  sampleRef: React.MutableRefObject<SimulationSample>;
  selectedN1: AllowedN1;
  selectedMass: AllowedMass;
  cameraPreset: CameraPreset;
  cameraRequestNonce: number;
  caliperActive: boolean;
  caliperJawCm: number;
  pointerFlashRef: React.MutableRefObject<number>;
  isActiveLoop: boolean;
}

const _camTargetPos = new THREE.Vector3();
const _camTargetLook = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function FlywheelCanvas({
  sampleRef,
  selectedN1,
  selectedMass,
  cameraPreset,
  cameraRequestNonce,
  caliperActive,
  caliperJawCm,
  pointerFlashRef,
  isActiveLoop,
}: FlywheelCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  // Store changing React props inside refs so WebGLRenderer mounts ONCE and never resets!
  const n1Ref = useRef<AllowedN1>(selectedN1);
  const massRef = useRef<AllowedMass>(selectedMass);
  const caliperActiveRef = useRef<boolean>(caliperActive);
  const caliperJawRef = useRef<number>(caliperJawCm);
  const isActiveLoopRef = useRef<boolean>(isActiveLoop);
  const presetTargetRef = useRef<{
    pos: [number, number, number];
    target: [number, number, number];
    active: boolean;
  }>({
    ...CAMERA_PRESETS.overview,
    active: false,
  });
  const triggerRenderRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    n1Ref.current = selectedN1;
    massRef.current = selectedMass;
    triggerRenderRef.current?.();
  }, [selectedN1, selectedMass]);

  useEffect(() => {
    caliperActiveRef.current = caliperActive;
    caliperJawRef.current = caliperJawCm;
    triggerRenderRef.current?.();
  }, [caliperActive, caliperJawCm]);

  useEffect(() => {
    isActiveLoopRef.current = isActiveLoop;
    triggerRenderRef.current?.();
  }, [isActiveLoop]);

  useEffect(() => {
    if (cameraRequestNonce === 0) return;
    const p = CAMERA_PRESETS[cameraPreset];
    presetTargetRef.current = {
      pos: p.pos,
      target: p.target,
      active: true,
    };
    triggerRenderRef.current?.();
  }, [cameraPreset, cameraRequestNonce]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xe6dcc8);
    scene.fog = new THREE.Fog(0xe6dcc8, 24, 52);

    // Zero-dependency procedural studio environment reflections for brushed steel & brass
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 100);
    camera.position.set(...CAMERA_PRESETS.overview.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.overview.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.4;
    controls.maxDistance = 24;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.minAzimuthAngle = -Math.PI * 0.42;
    controls.maxAzimuthAngle = Math.PI * 0.42;
    controls.update();

    // Warm sunlit school physics lab lighting rig (1 shadow caster with tight frustum)
    const hemiLight = new THREE.HemisphereLight(0xfdf8ee, 0x8f7458, 0.88);
    hemiLight.position.set(0, 14, 4);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffe7c2, 1.72);
    keyLight.position.set(6.5, 13.5, 9.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 32;
    keyLight.shadow.camera.left = -10;
    keyLight.shadow.camera.right = 10;
    keyLight.shadow.camera.top = 11;
    keyLight.shadow.camera.bottom = -2;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xc8ddf7, 0.75);
    rimLight.position.set(-8, 9, 6);
    scene.add(rimLight);

    // Build textures and composite 3D apparatus
    const textures = createLabTextures(renderer);
    const rig = createFlywheelRig(textures);
    scene.add(rig.root);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Cancel camera preset transitions immediately if user drags/zooms
    const onControlStart = () => {
      presetTargetRef.current.active = false;
    };
    controls.addEventListener('start', onControlStart);

    // Animation & software-WebGL-safe rendering scheduler
    let disposed = false;
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let caliperProgress = 0;
    let lastTimestamp = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    }

    function stepAndRender(now: number): boolean {
      const delta = Math.min(0.1, Math.max(0.001, (now - lastTimestamp) / 1000));
      lastTimestamp = now;

      let needsMore = isActiveLoopRef.current;

      // Update flywheel & falling mass visuals from shared simulation ref
      rig.updateVisualState(sampleRef.current, n1Ref.current, massRef.current);

      // Smoothly glide 3D Vernier caliper between bench & steel axle
      const targetCaliper = caliperActiveRef.current ? 1 : 0;
      if (Math.abs(caliperProgress - targetCaliper) > 0.005) {
        caliperProgress = isSoftwareGl
          ? targetCaliper
          : THREE.MathUtils.damp(caliperProgress, targetCaliper, 6.5, delta);
        needsMore = needsMore || Math.abs(caliperProgress - targetCaliper) > 0.005;
      } else {
        caliperProgress = targetCaliper;
      }
      rig.setCaliperInspectProgress(caliperProgress, caliperJawRef.current);

      // Decay pointer flash gently
      if (pointerFlashRef.current > 0.01) {
        pointerFlashRef.current = Math.max(0, pointerFlashRef.current - delta * 3.5);
        rig.setPointerFlash(pointerFlashRef.current);
        needsMore = true;
      } else {
        rig.setPointerFlash(0);
      }

      // Smooth camera preset transitions
      const pt = presetTargetRef.current;
      if (pt.active) {
        _camTargetPos.set(pt.pos[0], pt.pos[1], pt.pos[2]);
        _camTargetLook.set(pt.target[0], pt.target[1], pt.target[2]);
        if (isSoftwareGl) {
          camera.position.copy(_camTargetPos);
          controls.target.copy(_camTargetLook);
          pt.active = false;
        } else {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTargetPos.x, 5.5, delta);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTargetPos.y, 5.5, delta);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTargetPos.z, 5.5, delta);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _camTargetLook.x, 5.5, delta);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _camTargetLook.y, 5.5, delta);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _camTargetLook.z, 5.5, delta);
          const dist = camera.position.distanceTo(_camTargetPos) + controls.target.distanceTo(_camTargetLook);
          if (dist < 0.025) {
            camera.position.copy(_camTargetPos);
            controls.target.copy(_camTargetLook);
            pt.active = false;
          } else {
            needsMore = true;
          }
        }
      }

      controls.update();
      renderer.render(scene, camera);
      return needsMore;
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        if (disposed) return;
        renderDirty = false;
        const needsMore = stepAndRender(now);
        const done = () => {
          renderBusy = false;
          if (!disposed && (renderDirty || needsMore)) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    triggerRenderRef.current = requestRender;

    const onControlChange = () => requestRender();
    controls.addEventListener('change', onControlChange);

    const onResize = () => {
      if (!container || disposed) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', onResize);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
    };
    const onContextRestored = () => requestRender();
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // Expose live render trigger hook for simulation loop ticks
    requestRender();

    return () => {
      disposed = true;
      triggerRenderRef.current = null;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      rig.dispose();
      textures.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
    // Mount WebGLRenderer ONCE
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={mountRef}
      data-testid="flywheel-canvas-mount"
      className="h-full w-full"
      aria-label="Interactive 3D flywheel laboratory apparatus"
    />
  );
}
