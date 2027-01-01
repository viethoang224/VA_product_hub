'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  RotateCcw,
  RotateCw,
  ZoomIn,
  ZoomOut,
  Download,
  Box,
  AlertTriangle,
} from 'lucide-react';
import type { Model3DTier, Product } from '@/lib/types';
import { downloadTextFile } from '@/lib/format';

interface ThreeLampViewerProps {
  product: Product;
  tier: Model3DTier;
  onExport?: (format: 'json' | 'glb-meta') => void;
}

const DEFAULT_CAMERA_POS = new THREE.Vector3(2.4, 1.5, 3.2);
const DEFAULT_TARGET = new THREE.Vector3(0, 0, 0);
const _tmpOffset = new THREE.Vector3();

let cachedSoftwareGl: boolean | null = null;

function detectSoftwareGl(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return cachedSoftwareGl;
  } catch {
    cachedSoftwareGl = true;
    return true;
  }
}

function createContactShadowTexture(): THREE.CanvasTexture | null {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 120);
  grad.addColorStop(0, 'rgba(10, 17, 40, 0.42)');
  grad.addColorStop(0.55, 'rgba(10, 17, 40, 0.14)');
  grad.addColorStop(1, 'rgba(10, 17, 40, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRattanTexture(maxAnisotropy: number): THREE.CanvasTexture | null {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#c8a165';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    for (let x = 0; x < 256; x += 16) {
      const offset = (y / 16) % 2 === 0 ? 0 : 8;
      ctx.fillStyle = '#a87d3e';
      ctx.fillRect(x + offset, y + 2, 12, 6);
      ctx.fillStyle = '#dfc08b';
      ctx.fillRect(x + offset + 2, y + 9, 8, 5);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function createCeramicTexture(maxAnisotropy: number): THREE.CanvasTexture | null {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#003067');
  grad.addColorStop(0.5, '#1b4f8c');
  grad.addColorStop(1, '#dce5f2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 40; i++) {
    ctx.beginPath();
    const x = (i * 37) % 256;
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + 25, 80, x - 20, 170, (x + 40) % 256, 256);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function buildProductGroup(
  type: Product['model3DType'],
  tier: Model3DTier,
  maxAnisotropy: number
): { group: THREE.Group; disposables: Array<{ dispose: () => void }> } {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const isConcept = tier === 'concept';
  const isProduction = tier === 'production';

  const makeMat = (params: THREE.MeshStandardMaterialParameters) => {
    const mat = new THREE.MeshStandardMaterial({
      ...params,
      wireframe: isConcept && Boolean(params.wireframe),
      roughness: isConcept ? 0.85 : params.roughness ?? 0.5,
      metalness: isProduction
        ? Math.min(1, (params.metalness ?? 0.1) + 0.1)
        : params.metalness ?? 0.05,
    });
    disposables.push(mat);
    return mat;
  };

  if (type === 'lamp_rattan') {
    const tex = createRattanTexture(maxAnisotropy);
    if (tex) disposables.push(tex);
    const shadeGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.18, 0.72),
        new THREE.Vector2(0.6, 0.65),
        new THREE.Vector2(1.08, 0.25),
        new THREE.Vector2(1.15, -0.25),
        new THREE.Vector2(0.95, -0.45),
      ],
      isConcept ? 14 : 36
    );
    disposables.push(shadeGeo);
    const shadeMat = makeMat({
      color: isConcept ? 0x6b85b3 : 0xdcb982,
      map: isConcept ? null : tex || undefined,
      side: THREE.DoubleSide,
      roughness: 0.78,
      wireframe: isConcept,
    });
    const shade = new THREE.Mesh(shadeGeo, shadeMat);
    shade.castShadow = true;
    group.add(shade);

    const cordGeo = new THREE.CylinderGeometry(0.025, 0.025, 1.0, 12);
    disposables.push(cordGeo);
    const cordMat = makeMat({ color: 0x1a1e2e, roughness: 0.6 });
    const cord = new THREE.Mesh(cordGeo, cordMat);
    cord.position.y = 1.22;
    group.add(cord);

    const capGeo = new THREE.CylinderGeometry(0.16, 0.2, 0.12, 24);
    disposables.push(capGeo);
    const capMat = makeMat({ color: 0x0a1128, roughness: 0.35, metalness: 0.55 });
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.y = 1.72;
    group.add(cap);

    const bulbGeo = new THREE.SphereGeometry(0.18, 24, 16);
    disposables.push(bulbGeo);
    const bulbMat = makeMat({
      color: 0xfff3c4,
      emissive: isConcept ? 0x000000 : 0xffd27d,
      emissiveIntensity: isProduction ? 1.8 : 1.2,
      roughness: 0.2,
    });
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.y = 0.08;
    group.add(bulb);
  } else if (type === 'vase_ceramic') {
    const tex = createCeramicTexture(maxAnisotropy);
    if (tex) disposables.push(tex);
    const vaseGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, -0.95),
        new THREE.Vector2(0.45, -0.95),
        new THREE.Vector2(0.75, -0.35),
        new THREE.Vector2(0.82, 0.15),
        new THREE.Vector2(0.55, 0.65),
        new THREE.Vector2(0.32, 0.95),
        new THREE.Vector2(0.38, 1.1),
      ],
      isConcept ? 16 : 40
    );
    disposables.push(vaseGeo);
    const vaseMat = makeMat({
      color: isConcept ? 0x6b85b3 : 0xffffff,
      map: isConcept ? null : tex || undefined,
      roughness: 0.18,
      metalness: 0.08,
      wireframe: isConcept,
    });
    const vase = new THREE.Mesh(vaseGeo, vaseMat);
    vase.castShadow = true;
    group.add(vase);

    const rimGeo = new THREE.TorusGeometry(0.36, 0.04, 12, 32);
    disposables.push(rimGeo);
    const rimMat = makeMat({ color: 0xb8860b, roughness: 0.3, metalness: 0.72 });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 1.09;
    group.add(rim);
  } else if (type === 'chair_wood') {
    const woodMat = makeMat({
      color: isConcept ? 0x5c75a6 : 0xb88b5a,
      roughness: 0.58,
      wireframe: isConcept,
    });
    const cushionMat = makeMat({
      color: isConcept ? 0x8ea4cc : 0x263859,
      roughness: 0.85,
      wireframe: isConcept,
    });

    const seatGeo = new THREE.BoxGeometry(1.4, 0.16, 1.25);
    disposables.push(seatGeo);
    const seat = new THREE.Mesh(seatGeo, cushionMat);
    seat.position.set(0, -0.05, 0);
    seat.castShadow = true;
    group.add(seat);

    const backGeo = new THREE.BoxGeometry(1.4, 0.95, 0.16);
    disposables.push(backGeo);
    const back = new THREE.Mesh(backGeo, cushionMat);
    back.position.set(0, 0.45, -0.58);
    back.rotation.x = -0.18;
    back.castShadow = true;
    group.add(back);

    const legGeo = new THREE.CylinderGeometry(0.055, 0.04, 0.85, 16);
    disposables.push(legGeo);
    const legPositions: [number, number, number, number][] = [
      [-0.58, -0.48, 0.48, 0.08],
      [0.58, -0.48, 0.48, 0.08],
      [-0.58, -0.48, -0.48, -0.12],
      [0.58, -0.48, -0.48, -0.12],
    ];
    legPositions.forEach(([x, y, z, rx]) => {
      const leg = new THREE.Mesh(legGeo, woodMat);
      leg.position.set(x, y, z);
      leg.rotation.x = rx;
      leg.castShadow = true;
      group.add(leg);
    });

    const armGeo = new THREE.BoxGeometry(0.12, 0.08, 1.15);
    disposables.push(armGeo);
    [-0.68, 0.68].forEach((x) => {
      const arm = new THREE.Mesh(armGeo, woodMat);
      arm.position.set(x, 0.34, -0.04);
      group.add(arm);
    });
  } else if (type === 'lamp_brass') {
    const brassMat = makeMat({
      color: isConcept ? 0x5c75a6 : 0xc9a44c,
      roughness: 0.22,
      metalness: 0.86,
      wireframe: isConcept,
    });
    const baseGeo = new THREE.CylinderGeometry(0.42, 0.48, 0.12, 32);
    const stemGeo = new THREE.CylinderGeometry(0.05, 0.06, 1.25, 20);
    const domeGeo = new THREE.SphereGeometry(0.55, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2);
    disposables.push(baseGeo, stemGeo, domeGeo);

    const base = new THREE.Mesh(baseGeo, brassMat);
    base.position.y = -0.82;
    base.castShadow = true;
    group.add(base);

    const stem = new THREE.Mesh(stemGeo, brassMat);
    stem.position.y = -0.15;
    group.add(stem);

    const dome = new THREE.Mesh(domeGeo, brassMat);
    dome.position.y = 0.42;
    dome.castShadow = true;
    group.add(dome);

    const bulbGeo = new THREE.SphereGeometry(0.16, 20, 16);
    disposables.push(bulbGeo);
    const bulbMat = makeMat({
      color: 0xfff7d1,
      emissive: 0xffd27d,
      emissiveIntensity: 1.4,
    });
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.y = 0.32;
    group.add(bulb);
  } else {
    const tex = createRattanTexture(maxAnisotropy);
    if (tex) disposables.push(tex);
    const bambooMat = makeMat({
      color: isConcept ? 0x6b85b3 : 0xd9b37c,
      map: isConcept ? null : tex || undefined,
      roughness: 0.72,
      wireframe: isConcept,
    });
    const baseGeo = new THREE.CylinderGeometry(1.15, 1.05, 0.08, isConcept ? 16 : 40);
    const rimGeo = new THREE.TorusGeometry(1.1, 0.09, 14, isConcept ? 16 : 48);
    disposables.push(baseGeo, rimGeo);

    const base = new THREE.Mesh(baseGeo, bambooMat);
    base.position.y = -0.15;
    base.castShadow = true;
    group.add(base);

    const rim = new THREE.Mesh(rimGeo, bambooMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = -0.02;
    group.add(rim);

    const handleGeo = new THREE.TorusGeometry(0.22, 0.04, 10, 24, Math.PI);
    disposables.push(handleGeo);
    [-1.12, 1.12].forEach((x) => {
      const h = new THREE.Mesh(handleGeo, bambooMat);
      h.position.set(x, 0.04, 0);
      h.rotation.y = Math.PI / 2;
      group.add(h);
    });
  }

  return { group, disposables };
}

interface EngineState {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  controls: OrbitControls;
  keyLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  productRoot: THREE.Group;
  grid: THREE.GridHelper | null;
  productDisposables: Array<{ dispose: () => void }>;
  isSoftwareGl: boolean;
  maxAnisotropy: number;
  desiredCamPos: THREE.Vector3 | null;
  desiredTarget: THREE.Vector3 | null;
  requestRender: () => void;
}

export function ThreeLampViewer({ product, tier, onExport }: ThreeLampViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<EngineState | null>(null);
  const autoRotateRef = useRef(true);
  const inViewRef = useRef(true);
  const [autoRotate, setAutoRotate] = useState(true);
  const [contextLost, setContextLost] = useState(false);

  // Single-mount WebGL lifecycle
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const isSoftwareGl = detectSoftwareGl();
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const width = Math.max(240, el.clientWidth);
    const height = Math.max(240, el.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xedf1fc);
    scene.fog = new THREE.Fog(0xedf1fc, 7.5, 16);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.copy(DEFAULT_CAMERA_POS);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.innerHTML = '';
    el.appendChild(renderer.domElement);

    // Studio RoomEnvironment reflection map
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.autoRotate = !isSoftwareGl && !prefersReducedMotion && autoRotateRef.current;
    controls.autoRotateSpeed = 1.5;
    controls.minDistance = 1.4;
    controls.maxDistance = 7;

    // Balanced 3-point studio lighting with warm/cool contrast
    const hemiLight = new THREE.HemisphereLight(0xf3f7ff, 0xd8dfed, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e4, 1.35);
    keyLight.position.set(4, 6, 4);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x88b4ff, 0.65);
    rimLight.position.set(-4, 2.2, -3);
    scene.add(rimLight);

    // Soft contact shadow plane directly beneath product
    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(3.2, 3.2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex || undefined,
      transparent: true,
      depthWrite: false,
      opacity: 0.9,
    });
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -1.03;
    scene.add(shadowPlane);

    const productRoot = new THREE.Group();
    scene.add(productRoot);

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const requestRender = () => {
      if (disposed || document.hidden || !inViewRef.current) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        if (disposed) return;
        renderDirty = false;
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        const engine = engineRef.current;
        let animatingCamera = false;

        if (engine?.desiredCamPos && engine.desiredTarget) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, engine.desiredCamPos.x, 9, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, engine.desiredCamPos.y, 9, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, engine.desiredCamPos.z, 9, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, engine.desiredTarget.x, 9, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, engine.desiredTarget.y, 9, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, engine.desiredTarget.z, 9, dt);

          const posDist = camera.position.distanceTo(engine.desiredCamPos);
          const tgtDist = controls.target.distanceTo(engine.desiredTarget);
          if (posDist < 0.01 && tgtDist < 0.01) {
            camera.position.copy(engine.desiredCamPos);
            controls.target.copy(engine.desiredTarget);
            engine.desiredCamPos = null;
            engine.desiredTarget = null;
          } else {
            animatingCamera = true;
          }
        }

        const controlsChanged = controls.update();
        renderer.render(scene, camera);

        const shouldContinue =
          renderDirty ||
          animatingCamera ||
          (!isSoftwareGl && controls.autoRotate && !prefersReducedMotion) ||
          (!isSoftwareGl && controlsChanged);

        const finish = () => {
          renderBusy = false;
          if (shouldContinue && !document.hidden && inViewRef.current && !disposed) {
            requestRender();
          }
        };

        if (isSoftwareGl) afterDraw(finish);
        else finish();
      });
    };

    const handleControlStart = () => {
      if (engineRef.current) {
        engineRef.current.desiredCamPos = null;
        engineRef.current.desiredTarget = null;
      }
      requestRender();
    };

    const handleControlChange = () => {
      requestRender();
    };

    controls.addEventListener('start', handleControlStart);
    controls.addEventListener('change', handleControlChange);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const handleVisibility = () => {
      if (!document.hidden) {
        lastTime = performance.now();
        requestRender();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    const resizeObserver = new ResizeObserver(() => {
      if (!el || disposed) return;
      const w = Math.max(240, el.clientWidth);
      const h = Math.max(240, el.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(el);

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries[0]?.isIntersecting ?? true;
        inViewRef.current = visible;
        if (visible) {
          lastTime = performance.now();
          requestRender();
        }
      },
      { threshold: 0.05 }
    );
    intersectionObserver.observe(el);

    engineRef.current = {
      scene,
      camera,
      renderer,
      controls,
      keyLight,
      hemiLight,
      productRoot,
      grid: null,
      productDisposables: [],
      isSoftwareGl,
      maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
      desiredCamPos: null,
      desiredTarget: null,
      requestRender,
    };

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener('visibilitychange', handleVisibility);
      controls.removeEventListener('start', handleControlStart);
      controls.removeEventListener('change', handleControlChange);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      controls.dispose();
      engineRef.current?.productDisposables.forEach((d) => d.dispose());
      if (engineRef.current?.grid) {
        scene.remove(engineRef.current.grid);
        engineRef.current.grid.geometry.dispose();
        (engineRef.current.grid.material as THREE.Material).dispose();
      }
      shadowGeo.dispose();
      shadowMat.dispose();
      shadowTex?.dispose();
      envTarget.dispose();
      renderer.dispose();
      engineRef.current = null;
    };
  }, []);

  // Swap product geometry/materials & lighting preset in-place without destroying WebGL context
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;

    const { scene, productRoot, keyLight, hemiLight, maxAnisotropy, isSoftwareGl, renderer, camera } =
      engine;

    // Clear previous product meshes & dispose resources
    productRoot.clear();
    engine.productDisposables.forEach((d) => d.dispose());

    const isProduction = tier === 'production';
    const bgHex = isProduction ? 0x0f172a : 0xedf1fc;
    if (scene.background instanceof THREE.Color) {
      scene.background.setHex(bgHex);
    } else {
      scene.background = new THREE.Color(bgHex);
    }
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.setHex(bgHex);
    } else {
      scene.fog = new THREE.Fog(bgHex, 7.5, 16);
    }

    hemiLight.intensity = isProduction ? 0.65 : 0.88;
    keyLight.intensity = isProduction ? 1.8 : 1.35;

    if (engine.grid) {
      scene.remove(engine.grid);
      engine.grid.geometry.dispose();
      (engine.grid.material as THREE.Material).dispose();
    }
    const grid = new THREE.GridHelper(
      6,
      12,
      isProduction ? 0x334155 : 0x9aa4c2,
      isProduction ? 0x1e293b : 0xcbd2e3
    );
    grid.position.y = -1.05;
    scene.add(grid);
    engine.grid = grid;

    const { group, disposables } = buildProductGroup(product.model3DType, tier, maxAnisotropy);
    productRoot.add(group);
    engine.productDisposables = disposables;

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    engine.requestRender();
  }, [product.model3DType, tier]);

  // Toggle 360 auto-rotate without re-mounting WebGL
  useEffect(() => {
    autoRotateRef.current = autoRotate;
    const engine = engineRef.current;
    if (!engine) return;
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    engine.controls.autoRotate = !engine.isSoftwareGl && !prefersReducedMotion && autoRotate;
    engine.requestRender();
  }, [autoRotate]);

  const handleReset = () => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.desiredCamPos = DEFAULT_CAMERA_POS.clone();
    engine.desiredTarget = DEFAULT_TARGET.clone();
    engine.requestRender();
  };

  const handleZoom = (factor: number) => {
    const engine = engineRef.current;
    if (!engine) return;
    const basePos = engine.desiredCamPos || engine.camera.position;
    const target = engine.desiredTarget || engine.controls.target;
    _tmpOffset.copy(basePos).sub(target);
    const nextLen = THREE.MathUtils.clamp(_tmpOffset.length() * factor, 1.5, 6.8);
    _tmpOffset.setLength(nextLen).add(target);
    engine.desiredCamPos = _tmpOffset.clone();
    engine.desiredTarget = target.clone();
    engine.requestRender();
  };

  const handleExportJson = () => {
    const payload = {
      asset: product.model3DFile || `${product.sku.toLowerCase()}.glb`,
      sku: product.sku,
      name: product.name,
      tier,
      modelType: product.model3DType,
      dimensions: product.dimensions,
      polygons: product.model3DPolygons || 24800,
      exportedAt: new Date().toISOString(),
    };
    downloadTextFile(
      `${product.sku.toLowerCase()}-3d-spec.json`,
      JSON.stringify(payload, null, 2),
      'application/json'
    );
    onExport?.('json');
  };

  return (
    <div className="bg-surface border border-outline-variant rounded-md overflow-hidden">
      <div className="px-4 py-2.5 border-b border-outline-variant bg-surface-container-low flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[12px] font-mono text-on-surface">
          <Box className="w-4 h-4 text-primary" />
          <span className="font-semibold">
            {product.model3DFile || `${product.sku.toLowerCase()}.glb`}
          </span>
          <span className="text-[11px] font-semibold uppercase text-primary">
            · {tier} 3D
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAutoRotate((r) => !r)}
            className={`inline-flex items-center gap-1 h-7 px-2.5 rounded text-[11px] font-semibold border transition-colors whitespace-nowrap ${
              autoRotate
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-surface text-on-surface border-outline hover:bg-surface-container'
            }`}
          >
            <RotateCw className="w-3.5 h-3.5" />
            Xoay 360°
          </button>
          <button
            type="button"
            onClick={() => handleZoom(0.84)}
            aria-label="Phóng to"
            className="w-7 h-7 rounded border border-outline bg-surface flex items-center justify-center hover:bg-surface-container"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleZoom(1.2)}
            aria-label="Thu nhỏ"
            className="w-7 h-7 rounded border border-outline bg-surface flex items-center justify-center hover:bg-surface-container"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleReset}
            title="Đặt lại góc nhìn"
            aria-label="Đặt lại góc nhìn"
            className="w-7 h-7 rounded border border-outline bg-surface flex items-center justify-center hover:bg-surface-container"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1 h-7 px-2.5 rounded border border-outline bg-surface text-[11px] font-semibold hover:bg-surface-container whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Xuất JSON / GLB
          </button>
        </div>
      </div>

      <div className="relative w-full h-[280px] sm:h-[360px] lg:h-[400px] bg-surface-container">
        <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
        {contextLost && (
          <div className="absolute inset-0 bg-surface-container flex flex-col items-center justify-center gap-2 p-6 text-center">
            <AlertTriangle className="w-6 h-6 text-amber-700" />
            <div className="text-[13px] font-semibold text-on-surface">
              Ngữ cảnh đồ họa WebGL tạm gián đoạn
            </div>
            <p className="text-[12px] text-on-surface-variant max-w-xs">
              Hệ thống đang tự động khôi phục khung xem 3D. Bạn có thể chuyển tab hoặc tải lại nếu cần.
            </p>
          </div>
        )}
      </div>

      <div className="px-4 py-2 border-t border-outline-variant bg-surface-container-low text-[11px] text-on-surface-variant flex flex-wrap items-center justify-between gap-2">
        <span>Kéo chuột để xoay mô hình · Cuộn để thu phóng · Tự động nghỉ khi không thao tác</span>
        <span className="font-mono tabular-nums">
          {(product.model3DPolygons || 24800).toLocaleString('en-US')} Polygons · PBR Studio
        </span>
      </div>
    </div>
  );
}
