import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CAMERA_PRESETS, CameraPresetId, SCENE_LAYOUT } from '../scene/dimensions';
import { buildPowerMac8100 } from '../scene/powerMacModel';
import { buildM1212Monitor, M1212BuildResult } from '../scene/m1212Monitor';
import { buildPeripheralsAndCables } from '../scene/peripherals';
import { buildBedroomAndDesk, LampLightRig } from '../scene/bedroomEnvironment';

export type LampLevel = 'low' | 'warm' | 'bright';

interface PowerMacSceneProps {
  activePreset: CameraPresetId;
  presetTrigger: number;
  lampLevel: LampLevel;
  monitorOn: boolean;
  onToggleMonitorPower: () => void;
}

const FilmGrainVignetteShader = {
  uniforms: {
    tDiffuse: { value: null },
    uGrainAmount: { value: 0.022 },
    uVignetteDarkness: { value: 0.34 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uGrainAmount;
    uniform float uVignetteDarkness;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec4 color = texture2D(tDiffuse, vUv);
      float grain = (rand(vUv * 820.0) - 0.5) * uGrainAmount;
      vec2 dist = vUv - 0.5;
      float vig = smoothstep(0.82, 0.22, dot(dist, dist) * 1.45);
      color.rgb = (color.rgb + grain) * mix(1.0 - uVignetteDarkness, 1.0, vig);
      gl_FragColor = color;
    }
  `,
};

const LAMP_MULTIPLIERS: Record<LampLevel, number> = {
  low: 0.52,
  warm: 1.0,
  bright: 1.45,
};

const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  const probe = document.createElement('canvas');
  const gl = probe.getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

export function PowerMacScene({
  activePreset,
  presetTrigger,
  lampLevel,
  monitorOn,
  onToggleMonitorPower,
}: PowerMacSceneProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [sceneReady, setSceneReady] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const lampRigRef = useRef<LampLightRig | null>(null);
  const m1212Ref = useRef<M1212BuildResult | null>(null);
  const monitorOnRef = useRef(monitorOn);
  const onToggleMonitorRef = useRef(onToggleMonitorPower);
  monitorOnRef.current = monitorOn;
  onToggleMonitorRef.current = onToggleMonitorPower;

  const requestRenderRef = useRef<(() => void) | null>(null);
  const transitionActiveRef = useRef(false);
  const desiredPosRef = useRef(new THREE.Vector3(...CAMERA_PRESETS[0].position));
  const desiredTargetRef = useRef(new THREE.Vector3(...CAMERA_PRESETS[0].target));

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let cancelled = false;
    let frameId = 0;
    let timeoutId = 0;
    let renderBusy = false;
    let renderDirty = false;
    const cleanups: Array<() => void> = [];

    const init = async () => {
      // Wait for Google Fonts (Cormorant Garamond, Plus Jakarta Sans) before drawing procedural door badges
      try {
        await Promise.race([
          document.fonts.ready,
          new Promise((res) => setTimeout(res, 1200)),
        ]);
      } catch {
        // Proceed with fallback fonts if font API rejects
      }
      if (cancelled) return;

      const isSoftwareGl = detectSoftwareGl();
      const width = container.clientWidth || window.innerWidth;
      const height = container.clientHeight || window.innerHeight;

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      const canvas = renderer.domElement;
      canvas.style.display = 'block';
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      container.appendChild(canvas);

      const onLost = (e: Event) => {
        e.preventDefault();
        setContextLost(true);
      };
      const onRestored = () => {
        setContextLost(false);
        requestRender();
      };
      canvas.addEventListener('webglcontextlost', onLost);
      canvas.addEventListener('webglcontextrestored', onRestored);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x050404);
      scene.fog = new THREE.FogExp2(0x050404, 0.022);

      // Subtle PMREM studio reflection environment so glass, metal, and clearcoat read cleanly
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      scene.environmentIntensity = 0.14;
      pmremGenerator.dispose();

      const camera = new THREE.PerspectiveCamera(38, width / height, 0.15, 90);
      const initialPreset = CAMERA_PRESETS[0];
      camera.position.set(...initialPreset.position);
      cameraRef.current = camera;

      const controls = new OrbitControls(camera, canvas);
      controls.target.set(...initialPreset.target);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.07;
      controls.minDistance = 1.8;
      controls.maxDistance = 19.5;
      controls.maxPolarAngle = Math.PI * 0.56;
      controls.minPolarAngle = 0.12;
      controls.update();
      controlsRef.current = controls;

      // Build Power Mac 8100/80AV, M1212 Color Display, Peripherals + Cables, and 90s Night Bedroom
      const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
      const powerMac = buildPowerMac8100(maxAnisotropy);
      powerMac.group.position.set(
        SCENE_LAYOUT.towerPos.x,
        SCENE_LAYOUT.towerPos.y,
        SCENE_LAYOUT.towerPos.z
      );
      powerMac.group.rotation.y = SCENE_LAYOUT.towerRotY;
      scene.add(powerMac.group);

      const m1212 = buildM1212Monitor(maxAnisotropy, isSoftwareGl);
      m1212.group.position.set(
        SCENE_LAYOUT.monitorPos.x,
        SCENE_LAYOUT.monitorPos.y,
        SCENE_LAYOUT.monitorPos.z
      );
      m1212.group.rotation.y = SCENE_LAYOUT.monitorRotY;
      m1212.setPowerState(monitorOnRef.current, true);
      scene.add(m1212.group);
      m1212Ref.current = m1212;

      const peripherals = buildPeripheralsAndCables(
        maxAnisotropy,
        powerMac.group,
        powerMac.adbPortWorldLocal,
        powerMac.powerInletWorldLocal,
        powerMac.monitorPowerWorldLocal,
        powerMac.avVideoPortWorldLocal,
        m1212.group,
        m1212.videoCableExitLocal,
        m1212.powerInletLocal
      );
      scene.add(peripherals.group);

      const bedroom = buildBedroomAndDesk(maxAnisotropy, isSoftwareGl);
      scene.add(bedroom.group);
      lampRigRef.current = bedroom.lampRig;

      // Post-processing on GPU only (skip multi-pass bottleneck on software WebGL)
      let composer: EffectComposer | null = null;
      if (!isSoftwareGl) {
        composer = new EffectComposer(renderer);
        composer.addPass(new RenderPass(scene, camera));
        const bloomPass = new UnrealBloomPass(
          new THREE.Vector2(width, height),
          0.2,
          0.35,
          0.92
        );
        composer.addPass(bloomPass);
        const filmVigPass = new ShaderPass(FilmGrainVignetteShader);
        composer.addPass(filmVigPass);
        composer.addPass(new OutputPass());
        renderer.compile(scene, camera);
      }

      const afterDraw = (cb: () => void) => {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (cancelled) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            timeoutId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            timeoutId = window.setTimeout(cb, 15);
          }
        };
        timeoutId = window.setTimeout(poll, 5);
      };

      let lastTime = performance.now();
      let frameSeq = 0;

      const renderFrame = () => {
        if (cancelled) return;
        const now = performance.now();
        const dt = Math.min(isSoftwareGl ? 0.35 : 0.05, (now - lastTime) / 1000);
        lastTime = now;

        const crtAnimating = m1212.update(dt, now * 0.001);
        if (crtAnimating || (m1212.isPowerOn() && !isSoftwareGl)) {
          renderDirty = true;
        }
        viewportRef.current?.setAttribute('data-crt-settled', crtAnimating ? 'false' : 'true');

        if (transitionActiveRef.current) {
          if (isSoftwareGl) {
            camera.position.copy(desiredPosRef.current);
            controls.target.copy(desiredTargetRef.current);
            transitionActiveRef.current = false;
          } else {
            const lambda = 6.5;
            camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredPosRef.current.x, lambda, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredPosRef.current.y, lambda, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredPosRef.current.z, lambda, dt);

            controls.target.x = THREE.MathUtils.damp(controls.target.x, desiredTargetRef.current.x, lambda, dt);
            controls.target.y = THREE.MathUtils.damp(controls.target.y, desiredTargetRef.current.y, lambda, dt);
            controls.target.z = THREE.MathUtils.damp(controls.target.z, desiredTargetRef.current.z, lambda, dt);

            _targetPos.copy(camera.position).sub(desiredPosRef.current);
            _targetLook.copy(controls.target).sub(desiredTargetRef.current);
            if (_targetPos.lengthSq() < 0.0005 && _targetLook.lengthSq() < 0.0005) {
              camera.position.copy(desiredPosRef.current);
              controls.target.copy(desiredTargetRef.current);
              transitionActiveRef.current = false;
            } else {
              renderDirty = true;
            }
          }
        }

        const stillMoving = controls.update();
        if (stillMoving && !isSoftwareGl) {
          renderDirty = true;
        }

        if (composer) {
          composer.render();
        } else {
          renderer.render(scene, camera);
        }
      };

      function requestRender() {
        if (cancelled) return;
        if (renderBusy) {
          renderDirty = true;
          return;
        }
        renderBusy = true;
        frameId = requestAnimationFrame(() => {
          renderDirty = false;
          renderFrame();
          const done = () => {
            renderBusy = false;
            viewportRef.current?.setAttribute('data-frame-seq', String(++frameSeq));
            if (renderDirty) requestRender();
          };
          if (isSoftwareGl) afterDraw(done);
          else done();
        });
      }
      requestRenderRef.current = requestRender;

      // Clickable 3D M1212 power button raycasting (only against the small button hit target)
      const raycaster = new THREE.Raycaster();
      const pointerNdc = new THREE.Vector2();
      let downX = 0;
      let downY = 0;
      let lastHoverCheck = 0;

      const hitTestPowerButton = (clientX: number, clientY: number) => {
        const rect = canvas.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return false;
        pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObject(m1212.powerButtonHitTarget, false);
        return hits.length > 0;
      };

      const onPointerDown = (e: PointerEvent) => {
        downX = e.clientX;
        downY = e.clientY;
      };
      const onPointerUp = (e: PointerEvent) => {
        if (Math.hypot(e.clientX - downX, e.clientY - downY) < 6) {
          if (hitTestPowerButton(e.clientX, e.clientY)) {
            onToggleMonitorRef.current();
          }
        }
      };
      const onPointerMove = (e: PointerEvent) => {
        const now = performance.now();
        if (now - lastHoverCheck < 50) return;
        lastHoverCheck = now;
        canvas.style.cursor = hitTestPowerButton(e.clientX, e.clientY) ? 'pointer' : 'grab';
      };

      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointerup', onPointerUp);
      canvas.addEventListener('pointermove', onPointerMove);

      const onControlChange = () => requestRender();
      const onControlStart = () => {
        transitionActiveRef.current = false;
      };
      controls.addEventListener('change', onControlChange);
      controls.addEventListener('start', onControlStart);

      const onResize = () => {
        const w = container.clientWidth || window.innerWidth;
        const h = container.clientHeight || window.innerHeight;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        if (composer) composer.setSize(w, h);
        requestRender();
      };
      window.addEventListener('resize', onResize);

      let markedReady = false;
      const onFirstRender = () => {
        if (!markedReady) {
          markedReady = true;
          setSceneReady(true);
        }
      };

      // Initial render
      frameId = requestAnimationFrame(() => {
        renderFrame();
        if (isSoftwareGl) {
          afterDraw(() => {
            onFirstRender();
          });
        } else {
          onFirstRender();
        }
      });

      cleanups.push(() => {
        window.removeEventListener('resize', onResize);
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointerup', onPointerUp);
        canvas.removeEventListener('pointermove', onPointerMove);
        controls.removeEventListener('change', onControlChange);
        controls.removeEventListener('start', onControlStart);
        canvas.removeEventListener('webglcontextlost', onLost);
        canvas.removeEventListener('webglcontextrestored', onRestored);
        controls.dispose();
        composer?.dispose();
        powerMac.dispose();
        m1212.dispose();
        m1212Ref.current = null;
        peripherals.dispose();
        bedroom.dispose();
        envTex.dispose();
        renderer.dispose();
        if (canvas.parentNode === container) {
          container.removeChild(canvas);
        }
      });
    };

    init();

    return () => {
      cancelled = true;
      cancelAnimationFrame(frameId);
      clearTimeout(timeoutId);
      requestRenderRef.current = null;
      cleanups.forEach((fn) => fn());
    };
  }, []);

  // Trigger smooth camera preset glide when user clicks a preset button
  useEffect(() => {
    const preset = CAMERA_PRESETS.find((p) => p.id === activePreset);
    if (!preset || !cameraRef.current || !controlsRef.current) return;
    desiredPosRef.current.set(...preset.position);
    desiredTargetRef.current.set(...preset.target);
    transitionActiveRef.current = true;
    requestRenderRef.current?.();
  }, [activePreset, presetTrigger]);

  // Adjust crystal desk lamp warmth & brightness without rebuilding the scene
  useEffect(() => {
    const rig = lampRigRef.current;
    if (!rig) return;
    const mult = LAMP_MULTIPLIERS[lampLevel];
    rig.lampBulbLight.intensity = 19 * mult;
    rig.lampConeLight.intensity = 16 * mult;
    rig.bounceLight.intensity = 4.6 * mult;
    rig.bulbMaterial.emissiveIntensity = 3.4 * mult;
    rig.shadeMaterial.emissiveIntensity = 0.46 * mult;
    rig.causticMaterial.opacity = 0.68 * Math.min(1.2, mult);
    requestRenderRef.current?.();
  }, [lampLevel]);

  // Sync M1212 CRT power state and trigger warm-up / cooldown rendering
  useEffect(() => {
    const mon = m1212Ref.current;
    if (!mon) return;
    mon.setPowerState(monitorOn);
    requestRenderRef.current?.();
  }, [monitorOn]);

  return (
    <div
      ref={viewportRef}
      className="relative w-full h-full overflow-hidden bg-[#050404]"
      data-testid="powermac-viewport"
      data-scene-ready={sceneReady ? 'true' : 'false'}
      data-monitor-power={monitorOn ? 'on' : 'off'}
      data-crt-settled="true"
      data-frame-seq="0"
    >
      {/* Isolated WebGL mount container */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Gentle atmospheric vignette framing the dark bedroom corners */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(0,0,0,0) 56%, rgba(4,3,2,0.52) 100%)',
        }}
      />

      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#080706]/90 text-sm text-[#d9d0c1]">
          WebGL rendering context was interrupted. Reload the page to restore the 3D scene.
        </div>
      )}
    </div>
  );
}
