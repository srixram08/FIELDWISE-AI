import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { ChevronDown, ChevronUp, DoorOpen, Layers, RotateCcw } from 'lucide-react';
import { DEMO_ASSETS } from '../shared/demoData.ts';
import { SafeImage } from './SafeImage.tsx';
import {
  createAmmeterTexture,
  createBrushedSteelMaps,
  createCautionLabelTexture,
  createConcreteFloorMaps,
  createContactShadowTexture,
  createEStopCollarTexture,
  createFloorHazardTexture,
  createHmiScreen,
  createLegendPlateTexture,
  createNameplateTexture,
  createPowderCoatMaps,
  createTagTexture,
  createWallConcreteTexture,
} from './panel3dTextures.ts';

export type CameraFocus = 'overview' | 'R01' | 'R02' | 'R03';

interface InspectionPanel3DProps {
  focusRequirement?: CameraFocus;
  heightClass?: string;
  title?: string;
  onSelectFocus?: (focus: CameraFocus) => void;
  defaultCollapsedControls?: boolean;
}

// Carefully framed presets so the full cabinet + cables + JB-A1 sit cleanly above the single-row bottom dock
const CAMERA_PRESETS: Record<CameraFocus, { pos: [number, number, number]; target: [number, number, number] }> = {
  overview: { pos: [2.75, 1.85, 4.95], target: [0.04, 1.38, 0.08] },
  R01: { pos: [-0.28, 2.22, 1.82], target: [-0.36, 2.18, 0.44] },
  R02: { pos: [0.16, 1.56, 2.12], target: [0.02, 1.5, 0.44] },
  R03: { pos: [-2.45, 1.55, 4.35], target: [0.05, 1.25, 0.1] },
};

// Reusable module-scope temp vectors to avoid GC churn in tick loop
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();

function createBeveledPanelGeometry(w: number, h: number, depth: number, radius = 0.04, bevel = 0.015): THREE.ExtrudeGeometry {
  const hw = w / 2;
  const hh = h / 2;
  const r = Math.min(radius, hw * 0.4, hh * 0.4);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, depth - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.center();
  return geo;
}

export function InspectionPanel3D({
  focusRequirement = 'overview',
  heightClass = 'h-[450px] sm:h-[500px]',
  title = 'Panel FW-402A · Drag to Orbit · Open Door to Inspect Interior',
  onSelectFocus,
  defaultCollapsedControls = false,
}: InspectionPanel3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [activeFocus, setActiveFocus] = useState<CameraFocus>(focusRequirement);
  const [doorOpen, setDoorOpen] = useState(false);
  const [exploded, setExploded] = useState(false);
  const [controlsCollapsed, setControlsCollapsed] = useState(defaultCollapsedControls);
  const [webglFailed, setWebglFailed] = useState(false);

  const focusRef = useRef<CameraFocus>(focusRequirement);
  const doorOpenRef = useRef<boolean>(false);
  const explodedRef = useRef<boolean>(false);
  const manualOrbitRef = useRef<boolean>(false);

  useEffect(() => {
    setActiveFocus(focusRequirement);
    focusRef.current = focusRequirement;
    manualOrbitRef.current = false;
  }, [focusRequirement]);

  useEffect(() => {
    doorOpenRef.current = doorOpen;
  }, [doorOpen]);

  useEffect(() => {
    explodedRef.current = exploded;
  }, [exploded]);

  const handleSetFocus = (f: CameraFocus) => {
    setActiveFocus(f);
    focusRef.current = f;
    manualOrbitRef.current = false;
    onSelectFocus?.(f);
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Detect software WebGL strictly for rendering cost pacing
    const isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(Math.max(container.clientWidth, 1), Math.max(container.clientHeight, 1), false);
    renderer.domElement.className = 'block w-full h-full';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      setWebglFailed(true);
    };
    const onContextRestored = () => {
      setWebglFailed(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#232830');
    scene.fog = new THREE.FogExp2('#232830', 0.044);

    // Mandatory studio environment map for realistic steel, chrome & brass reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    scene.environment = pmremGenerator.fromScene(roomEnv, 0.035).texture;
    scene.environmentIntensity = 0.92;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      34,
      Math.max(container.clientWidth, 1) / Math.max(container.clientHeight, 1),
      0.1,
      60
    );
    camera.position.set(...CAMERA_PRESETS.overview.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.overview.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 1.35;
    controls.maxDistance = 9.0;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.minPolarAngle = 0.25;
    controls.addEventListener('start', () => {
      manualOrbitRef.current = true;
    });
    controls.update();

    // Tracking arrays for guaranteed cleanup on unmount
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };
    const trackTex = <T extends THREE.Texture>(t: T): T => {
      textures.push(t);
      return t;
    };

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Procedural PBR Textures
    const powderLight = createPowderCoatMaps(maxAniso, '#A4ACB6');
    trackTex(powderLight.albedo);
    trackTex(powderLight.bump);
    trackTex(powderLight.roughness);

    const powderDark = createPowderCoatMaps(maxAniso, '#363E47');
    trackTex(powderDark.albedo);
    trackTex(powderDark.bump);
    trackTex(powderDark.roughness);

    const brushedSteel = createBrushedSteelMaps(maxAniso);
    trackTex(brushedSteel.albedo);
    trackTex(brushedSteel.roughness);

    const floorMaps = createConcreteFloorMaps(maxAniso);
    trackTex(floorMaps.albedo);
    trackTex(floorMaps.roughness);
    trackTex(floorMaps.bump);

    const wallTex = trackTex(createWallConcreteTexture(maxAniso));
    const hazardTex = trackTex(createFloorHazardTexture(maxAniso));
    const shadowTex = trackTex(createContactShadowTexture());
    const nameplateTex = trackTex(createNameplateTexture(maxAniso));
    const cautionTex = trackTex(createCautionLabelTexture(maxAniso));
    const ammeterTex = trackTex(createAmmeterTexture(maxAniso));
    const eStopCollarTex = trackTex(createEStopCollarTexture(maxAniso));
    const hmiScreen = createHmiScreen(maxAniso);
    trackTex(hmiScreen.texture);

    // 3-Point Warm/Cool Studio Lighting + Softboxes (RectAreaLight on GPU)
    const hemiLight = new THREE.HemisphereLight('#DCE8F4', '#262C34', 0.88);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFF5E6', 2.15);
    keyLight.position.set(4.8, 6.2, 5.2);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 18;
    keyLight.shadow.camera.left = -4.2;
    keyLight.shadow.camera.right = 4.2;
    keyLight.shadow.camera.top = 4.8;
    keyLight.shadow.camera.bottom = -2.0;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.025;
    keyLight.shadow.radius = 3;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#CBD8E8', 0.65);
    fillLight.position.set(-4.5, 3.2, 2.8);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight('#FFE4C4', 0.72);
    rimLight.position.set(-3.2, 4.4, -4.0);
    scene.add(rimLight);

    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const softboxTop = new THREE.RectAreaLight('#FFFFFF', 2.8, 4.5, 1.8);
      softboxTop.position.set(0.5, 4.3, 2.8);
      softboxTop.lookAt(0, 1.6, 0.2);
      scene.add(softboxTop);

      const softboxSide = new THREE.RectAreaLight('#FFF1E0', 1.9, 1.6, 3.6);
      softboxSide.position.set(-3.6, 2.2, 1.8);
      softboxSide.lookAt(0, 1.6, 0.2);
      scene.add(softboxSide);
    }

    // Shared High-Fidelity PBR Material Library
    const matCabinetBody = trackMat(
      new THREE.MeshStandardMaterial({
        map: powderLight.albedo,
        bumpMap: powderLight.bump,
        bumpScale: 0.0035,
        roughnessMap: powderLight.roughness,
        roughness: 0.56,
        metalness: 0.38,
      })
    );
    const matDoorSteel = trackMat(
      new THREE.MeshStandardMaterial({
        map: powderLight.albedo,
        bumpMap: powderLight.bump,
        bumpScale: 0.003,
        roughnessMap: powderLight.roughness,
        roughness: 0.48,
        metalness: 0.42,
      })
    );
    const matDarkSteel = trackMat(
      new THREE.MeshStandardMaterial({
        map: powderDark.albedo,
        bumpMap: powderDark.bump,
        bumpScale: 0.004,
        roughness: 0.62,
        metalness: 0.45,
      })
    );
    const matGasket = trackMat(
      new THREE.MeshStandardMaterial({ color: '#171B20', roughness: 0.92, metalness: 0.04 })
    );
    const matBrushedStainless = trackMat(
      new THREE.MeshPhysicalMaterial({
        map: brushedSteel.albedo,
        roughnessMap: brushedSteel.roughness,
        metalness: 0.92,
        roughness: 0.24,
        clearcoat: 0.15,
      })
    );
    const matChrome = trackMat(
      new THREE.MeshStandardMaterial({ color: '#E2E7ED', metalness: 0.98, roughness: 0.14 })
    );
    const matBrass = trackMat(
      new THREE.MeshStandardMaterial({ color: '#C59A3D', metalness: 0.92, roughness: 0.28 })
    );
    const matCopper = trackMat(
      new THREE.MeshStandardMaterial({ color: '#C87544', metalness: 0.9, roughness: 0.26 })
    );
    const matGalvanized = trackMat(
      new THREE.MeshStandardMaterial({ color: '#8F98A3', metalness: 0.82, roughness: 0.38 })
    );
    const matSafetyOrange = trackMat(
      new THREE.MeshStandardMaterial({ color: '#EA580C', metalness: 0.12, roughness: 0.42 })
    );
    const matRedPlastic = trackMat(
      new THREE.MeshPhysicalMaterial({ color: '#C81E1E', roughness: 0.32, metalness: 0.05, clearcoat: 0.45 })
    );
    const matBlackCable = trackMat(
      new THREE.MeshStandardMaterial({ color: '#1A1E24', roughness: 0.72, metalness: 0.08 })
    );
    const matGrayBox = trackMat(
      new THREE.MeshStandardMaterial({ color: '#7D8692', roughness: 0.54, metalness: 0.42 })
    );
    const matGlassCover = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#FFFFFF',
        transparent: true,
        opacity: 0.16,
        roughness: 0.06,
        metalness: 0.05,
        clearcoat: 1.0,
        depthWrite: false,
      })
    );

    // =========================================================================
    // 1. ARCHITECTURAL FACTORY BAY STAGE (NO EMPTY WIREFRAME VOID!)
    // =========================================================================
    const floorMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: floorMaps.albedo,
        roughnessMap: floorMaps.roughness,
        bumpMap: floorMaps.bump,
        bumpScale: 0.012,
        roughness: 0.78,
        metalness: 0.06,
      })
    );
    const floor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(32, 32)), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // Safety yellow/black inspection clearance bay decal on floor
    const hazardMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: hazardTex,
        transparent: true,
        roughness: 0.72,
        metalness: 0.05,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    const hazardBay = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(4.2, 2.15)), hazardMat);
    hazardBay.rotation.x = -Math.PI / 2;
    hazardBay.position.set(0.05, 0.014, 0.28);
    hazardBay.receiveShadow = true;
    scene.add(hazardBay);

    // Soft contact shadow directly under pillar & enclosure
    const contactShadow = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(3.8, 2.2)),
      trackMat(
        new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.72,
        })
      )
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(0, 0.022, -0.05);
    scene.add(contactShadow);

    // Concrete structural column behind wall-mounted panel
    const wallMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: wallTex,
        roughness: 0.88,
        metalness: 0.04,
      })
    );
    const pillar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.55, 5.4, 0.72)), wallMat);
    pillar.position.set(0, 2.7, -0.66);
    pillar.receiveShadow = true;
    pillar.castShadow = true;
    scene.add(pillar);

    // Baseboard steel kickplate wrapping concrete column bottom
    const kickplate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 0.16, 0.76)), matDarkSteel);
    kickplate.position.set(0, 0.08, -0.66);
    kickplate.receiveShadow = true;
    scene.add(kickplate);

    // Subtle recessed architectural backdrop wall further back for depth
    const backWall = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(28, 12)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#1F252C', roughness: 0.96, metalness: 0.02 }))
    );
    backWall.position.set(0, 6, -4.6);
    scene.add(backWall);

    // Horizontal steel unistrut mounting rails securing enclosure to pillar
    for (const ry of [0.85, 2.38]) {
      const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.12, 0.075, 0.06)), matGalvanized);
      rail.position.set(0, ry, -0.27);
      rail.castShadow = true;
      rail.receiveShadow = true;
      scene.add(rail);
    }

    // Vertical galvanized steel conduit drops on left & right of pillar
    const topLeftConduit = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 2.5, 16)), matGalvanized);
    topLeftConduit.position.set(-0.22, 3.82, -0.24);
    scene.add(topLeftConduit);

    const rightConduit = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 4.9, 16)), matGalvanized);
    rightConduit.position.set(1.06, 2.45, -0.25);
    rightConduit.castShadow = true;
    scene.add(rightConduit);

    // Conduit saddle clamps
    for (const cy of [1.5, 2.8, 3.7]) {
      const clamp = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.04, 0.08)), matBrushedStainless);
      clamp.position.set(1.06, cy, -0.26);
      scene.add(clamp);
    }

    // =========================================================================
    // 2. ROOT ENCLOSURE GROUP (CHASSIS, LOUVERS, GASKET, LIFTING EYES)
    // =========================================================================
    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    const cabW = 1.66;
    const cabH = 1.98;
    const cabD = 0.62;
    const cabCenterY = 1.68;

    // Main outer cabinet shell (hollow recessed look built cleanly from 5 plates + beveled rim)
    const wallT = 0.055;
    const shellBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(cabW, cabH, wallT)), matCabinetBody);
    shellBack.position.set(0, cabCenterY, -cabD / 2 + wallT / 2 + 0.06);
    shellBack.castShadow = true;
    shellBack.receiveShadow = true;
    rootGroup.add(shellBack);

    const shellLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wallT, cabH, cabD)), matCabinetBody);
    shellLeft.position.set(-cabW / 2 + wallT / 2, cabCenterY, 0.06);
    shellLeft.castShadow = true;
    shellLeft.receiveShadow = true;
    rootGroup.add(shellLeft);

    const shellRight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wallT, cabH, cabD)), matCabinetBody);
    shellRight.position.set(cabW / 2 - wallT / 2, cabCenterY, 0.06);
    shellRight.castShadow = true;
    shellRight.receiveShadow = true;
    rootGroup.add(shellRight);

    const shellTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(cabW, wallT, cabD)), matCabinetBody);
    shellTop.position.set(0, cabCenterY + cabH / 2 - wallT / 2, 0.06);
    shellTop.castShadow = true;
    shellTop.receiveShadow = true;
    rootGroup.add(shellTop);

    const shellBottom = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(cabW, wallT, cabD)), matCabinetBody);
    shellBottom.position.set(0, cabCenterY - cabH / 2 + wallT / 2, 0.06);
    shellBottom.castShadow = true;
    shellBottom.receiveShadow = true;
    rootGroup.add(shellBottom);

    // Top overhanging IP65 rain/drip hood lip
    const dripHood = new THREE.Mesh(
      trackGeo(createBeveledPanelGeometry(cabW + 0.05, 0.06, cabD + 0.08, 0.02, 0.01)),
      matDarkSteel
    );
    dripHood.position.set(0, cabCenterY + cabH / 2 + 0.022, 0.085);
    dripHood.castShadow = true;
    rootGroup.add(dripHood);

    // Top forged steel lifting eye bolts
    for (const ex of [-0.66, 0.66]) {
      const collar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.05, 0.06, 0.04, 16)), matBrushedStainless);
      collar.position.set(ex, cabCenterY + cabH / 2 + 0.068, 0.06);
      rootGroup.add(collar);
      const eye = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.052, 0.016, 12, 24)), matBrushedStainless);
      eye.position.set(ex, cabCenterY + cabH / 2 + 0.13, 0.06);
      eye.castShadow = true;
      rootGroup.add(eye);
    }

    // Stamped cooling louvers on left and right enclosure side walls
    const louverGroup = new THREE.Group();
    rootGroup.add(louverGroup);
    const slatGeo = trackGeo(new THREE.BoxGeometry(0.028, 0.022, 0.34));
    for (const side of [-1, 1]) {
      const frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.02, 0.44, 0.38)), matDarkSteel);
      frame.position.set(side * (cabW / 2 + 0.008), cabCenterY + 0.46, 0.06);
      louverGroup.add(frame);

      for (let i = 0; i < 8; i++) {
        const slat = new THREE.Mesh(slatGeo, matCabinetBody);
        slat.position.set(side * (cabW / 2 + 0.018), cabCenterY + 0.29 + i * 0.048, 0.06);
        slat.rotation.z = side * 0.35;
        louverGroup.add(slat);
      }
    }

    // Hollow 4-strip rubber perimeter gasket frame around front door opening (keeps interior completely open!)
    const gThick = 0.036;
    const gDepth = 0.034;
    const gZ = cabD / 2 + 0.056;
    const gTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(cabW - 0.04, gThick, gDepth)), matGasket);
    gTop.position.set(0, cabCenterY + cabH / 2 - gThick / 2 - 0.015, gZ);
    const gBottom = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(cabW - 0.04, gThick, gDepth)), matGasket);
    gBottom.position.set(0, cabCenterY - cabH / 2 + gThick / 2 + 0.015, gZ);
    const gLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(gThick, cabH - 0.04, gDepth)), matGasket);
    gLeft.position.set(-cabW / 2 + gThick / 2 + 0.015, cabCenterY, gZ);
    const gRight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(gThick, cabH - 0.04, gDepth)), matGasket);
    gRight.position.set(cabW / 2 - gThick / 2 - 0.015, cabCenterY, gZ);
    rootGroup.add(gTop, gBottom, gLeft, gRight);

    // Subtle interior enclosure LED work light strip mounted inside top front lip
    const ledStripFixture = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.68, 0.026, 0.042)),
      matDarkSteel
    );
    ledStripFixture.position.set(0, cabCenterY + cabH / 2 - 0.072, 0.24);
    rootGroup.add(ledStripFixture);
    const ledStripDiffuser = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.62, 0.012, 0.028)),
      trackMat(new THREE.MeshBasicMaterial({ color: '#F8FAFC' }))
    );
    ledStripDiffuser.position.set(0, cabCenterY + cabH / 2 - 0.086, 0.24);
    rootGroup.add(ledStripDiffuser);

    const interiorLight = new THREE.PointLight('#F5F8FF', 1.45, 2.8, 1.6);
    interiorLight.position.set(0, cabCenterY + 0.72, 0.34);
    rootGroup.add(interiorLight);

    // =========================================================================
    // 3. DETAILED ELECTRICAL INTERIOR (VISIBLE ON "OPEN DOOR" / "EXPLODE")
    // =========================================================================
    const interiorGroup = new THREE.Group();
    interiorGroup.position.set(0, cabCenterY, 0.14);
    rootGroup.add(interiorGroup);

    // Galvanized sub-panel mounting plate with corner mounting studs
    const backplateMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#9BA5B0',
        metalness: 0.72,
        roughness: 0.38,
      })
    );
    const backplate = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.44, 1.76, 0.03)),
      backplateMat
    );
    backplate.position.set(0, 0, -0.18);
    backplate.receiveShadow = true;
    interiorGroup.add(backplate);

    const studGeo = trackGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.026, 6));
    for (const [sx, sy] of [
      [-0.66, 0.82],
      [0.66, 0.82],
      [-0.66, -0.82],
      [0.66, -0.82],
    ]) {
      const stud = new THREE.Mesh(studGeo, matChrome);
      stud.rotation.x = Math.PI / 2;
      stud.position.set(sx, sy, -0.155);
      interiorGroup.add(stud);
    }

    // Slotted wiring trunking ducts (orange industrial Panduit raceways + dark slot ribs)
    const ductPositions: Array<[number, number, number, number]> = [
      [0, 0.74, 1.32, 0.088],
      [0, 0.1, 1.32, 0.082],
      [0, -0.44, 1.32, 0.078],
      [-0.62, 0.0, 0.085, 1.56],
      [0.62, 0.0, 0.085, 1.56],
    ];
    ductPositions.forEach(([dx, dy, dw, dh]) => {
      const duct = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(dw, dh, 0.085)), matSafetyOrange);
      duct.position.set(dx, dy, -0.125);
      duct.castShadow = true;
      interiorGroup.add(duct);

      // Subtle inner dark groove channel line for slotted duct realism
      const isHoriz = dw > dh;
      const groove = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(isHoriz ? dw - 0.08 : 0.012, isHoriz ? 0.012 : dh - 0.08, 0.014)),
        matGasket
      );
      groove.position.set(dx, dy, -0.078);
      interiorGroup.add(groove);
    });

    // Upper Left: Three-phase Copper Busbar Assembly + Red/Yellow/Blue phase sleeves & insulator standoffs
    const standoffMat = trackMat(new THREE.MeshStandardMaterial({ color: '#991B1B', roughness: 0.42, metalness: 0.08 }));
    for (const sx of [-0.46, -0.14]) {
      const standoff = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.24, 0.07)), standoffMat);
      standoff.position.set(sx, 0.44, -0.13);
      interiorGroup.add(standoff);
    }
    const phaseColors = ['#B91C1C', '#EAB308', '#1D4ED8'];
    for (let b = 0; b < 3; b++) {
      const barY = 0.515 - b * 0.072;
      const bar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.5, 0.034, 0.026)), matCopper);
      bar.position.set(-0.3, barY, -0.088);
      interiorGroup.add(bar);
      const sleeve = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.085, 0.038, 0.03)),
        trackMat(new THREE.MeshStandardMaterial({ color: phaseColors[b], roughness: 0.45 }))
      );
      sleeve.position.set(-0.09, barY, -0.088);
      interiorGroup.add(sleeve);
    }

    // Upper Center: 24V DC DIN-Rail Power Supply Unit (PSU) with cooling fins
    const psuBody = new THREE.Mesh(
      trackGeo(createBeveledPanelGeometry(0.24, 0.34, 0.14, 0.012, 0.004)),
      matBrushedStainless
    );
    psuBody.position.set(0.08, 0.42, -0.095);
    interiorGroup.add(psuBody);
    for (let f = 0; f < 5; f++) {
      const fin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.012, 0.02)), matDarkSteel);
      fin.position.set(0.08, 0.51 - f * 0.032, -0.02);
      interiorGroup.add(fin);
    }
    const psuLed = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.02, 0.012, 0.012)),
      trackMat(new THREE.MeshBasicMaterial({ color: '#4ADE80' }))
    );
    psuLed.position.set(0.02, 0.3, -0.02);
    interiorGroup.add(psuLed);
    const psuLabel = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.18, 0.045)),
      trackMat(new THREE.MeshStandardMaterial({ map: trackTex(createTagTexture('24V PSU', maxAniso)), roughness: 0.45 }))
    );
    psuLabel.position.set(0.08, 0.33, -0.022);
    interiorGroup.add(psuLabel);

    // Upper Right: Main MCCB Molded-Case Circuit Breaker
    const mccbBody = new THREE.Mesh(
      trackGeo(createBeveledPanelGeometry(0.28, 0.36, 0.145, 0.016, 0.005)),
      matDarkSteel
    );
    mccbBody.position.set(0.39, 0.42, -0.095);
    interiorGroup.add(mccbBody);
    const mccbFace = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.22, 0.02)), matGrayBox);
    mccbFace.position.set(0.39, 0.42, -0.018);
    interiorGroup.add(mccbFace);
    const mccbTag = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.18, 0.045)),
      trackMat(new THREE.MeshStandardMaterial({ map: trackTex(createTagTexture('MAIN 100A', maxAniso)), roughness: 0.45 }))
    );
    mccbTag.position.set(0.39, 0.56, -0.016);
    interiorGroup.add(mccbTag);
    const mccbToggle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.075, 0.11, 0.065)), matRedPlastic);
    mccbToggle.position.set(0.39, 0.43, 0.025);
    mccbToggle.rotation.x = -0.25;
    interiorGroup.add(mccbToggle);
    for (let l = 0; l < 3; l++) {
      const lug = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.024, 6)), matBrass);
      lug.rotation.x = Math.PI / 2;
      lug.position.set(0.31 + l * 0.08, 0.61, -0.085);
      interiorGroup.add(lug);
    }

    // Middle Row: DIN Rail + 8 Miniature Circuit Breakers (MCBs)
    const dinRailTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.12, 0.068, 0.022)), matBrushedStainless);
    dinRailTop.position.set(0, -0.17, -0.145);
    interiorGroup.add(dinRailTop);

    const mcbShellMat = trackMat(new THREE.MeshStandardMaterial({ color: '#DDE2E8', roughness: 0.42, metalness: 0.08 }));
    const mcbScrewGeo = trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.018, 8));
    const mcbScrews = new THREE.InstancedMesh(mcbScrewGeo, matBrass, 16);
    const screwDummy = new THREE.Object3D();

    for (let i = 0; i < 8; i++) {
      const mx = -0.46 + i * 0.13;
      const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.27, 0.115)), mcbShellMat);
      body.position.set(mx, -0.17, -0.085);
      body.castShadow = true;
      interiorGroup.add(body);

      const stripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.092, 0.025, 0.012)), matDarkSteel);
      stripe.position.set(mx, -0.095, -0.025);
      interiorGroup.add(stripe);

      const toggleMat = i < 3 ? matSafetyOrange : i < 6 ? matRedPlastic : trackMat(new THREE.MeshStandardMaterial({ color: '#1D4ED8', roughness: 0.35 }));
      const toggle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.062, 0.036, 0.044)), toggleMat);
      toggle.position.set(mx, -0.175, -0.015);
      interiorGroup.add(toggle);

      for (let t = 0; t < 2; t++) {
        screwDummy.position.set(mx, -0.17 + (t === 0 ? 0.105 : -0.105), -0.022);
        screwDummy.rotation.set(Math.PI / 2, 0, 0);
        screwDummy.updateMatrix();
        mcbScrews.setMatrixAt(i * 2 + t, screwDummy.matrix);
      }
    }
    mcbScrews.instanceMatrix.needsUpdate = true;
    mcbScrews.computeBoundingSphere();
    interiorGroup.add(mcbScrews);

    // Lower Row: PLC Controller Rack (left) + Control Relays / Contactors (right)
    const dinRailBot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.12, 0.068, 0.022)), matBrushedStainless);
    dinRailBot.position.set(0, -0.66, -0.145);
    interiorGroup.add(dinRailBot);

    const plcBody = new THREE.Mesh(
      trackGeo(createBeveledPanelGeometry(0.46, 0.28, 0.125, 0.014, 0.004)),
      matDarkSteel
    );
    plcBody.position.set(-0.3, -0.66, -0.088);
    interiorGroup.add(plcBody);
    const plcLabel = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.22, 0.048)),
      trackMat(new THREE.MeshStandardMaterial({ map: trackTex(createTagTexture('PLC-FW01', maxAniso)), roughness: 0.42 }))
    );
    plcLabel.position.set(-0.36, -0.74, -0.022);
    interiorGroup.add(plcLabel);

    const ledGreenMat = trackMat(new THREE.MeshBasicMaterial({ color: '#4ADE80' }));
    const ledAmberMat = trackMat(new THREE.MeshBasicMaterial({ color: '#FBBF24' }));
    for (let l = 0; l < 6; l++) {
      const led = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.024, 0.016, 0.012)),
        l === 4 ? ledAmberMat : ledGreenMat
      );
      led.position.set(-0.46 + l * 0.056, -0.585, -0.02);
      interiorGroup.add(led);
    }

    // 4 Industrial Control Relays / Contactors with copper coil accents & LEDs
    const relayCoverMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#93C5FD',
        transparent: true,
        opacity: 0.36,
        roughness: 0.12,
        clearcoat: 1.0,
        depthWrite: false,
      })
    );
    for (let r = 0; r < 4; r++) {
      const rx = 0.06 + r * 0.138;
      const base = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.105, 0.24, 0.095)), matGrayBox);
      base.position.set(rx, -0.66, -0.105);
      interiorGroup.add(base);

      const coil = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.09, 14)), matCopper);
      coil.position.set(rx, -0.65, -0.045);
      interiorGroup.add(coil);

      const cap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.09, 0.14, 0.055)), relayCoverMat);
      cap.position.set(rx, -0.65, -0.036);
      cap.renderOrder = 2;
      interiorGroup.add(cap);

      const rLed = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.018, 0.014, 0.01)),
        r % 2 === 0 ? ledGreenMat : ledAmberMat
      );
      rLed.position.set(rx, -0.57, -0.048);
      interiorGroup.add(rLed);
    }

    // Bottom Terminal Block Strip (20 instanced DIN-rail terminals) + PE Ground Bar
    const termGeo = trackGeo(new THREE.BoxGeometry(0.042, 0.095, 0.075));
    const termMat = trackMat(new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.5, metalness: 0.08 }));
    const termMesh = new THREE.InstancedMesh(termGeo, termMat, 18);
    for (let t = 0; t < 18; t++) {
      screwDummy.position.set(-0.46 + t * 0.054, -0.84, -0.115);
      screwDummy.rotation.set(0, 0, 0);
      screwDummy.updateMatrix();
      termMesh.setMatrixAt(t, screwDummy.matrix);
    }
    termMesh.instanceMatrix.needsUpdate = true;
    termMesh.computeBoundingSphere();
    interiorGroup.add(termMesh);

    const peBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.036, 0.025)), matCopper);
    peBar.position.set(0.32, -0.85, -0.11);
    interiorGroup.add(peBar);

    // Internal curved multi-color wiring harnesses connecting busbars -> MCCB -> MCBs -> PLC -> terminals
    const harnessSpecs: Array<{ color: string; pts: Array<[number, number, number]> }> = [
      { color: '#B91C1C', pts: [[-0.36, 0.515, -0.06], [-0.15, 0.64, -0.04], [0.31, 0.62, -0.04], [0.31, 0.54, -0.04]] },
      { color: '#EAB308', pts: [[-0.28, 0.443, -0.06], [-0.05, 0.62, -0.03], [0.39, 0.62, -0.03], [0.39, 0.54, -0.03]] },
      { color: '#1D4ED8', pts: [[-0.2, 0.371, -0.06], [0.05, 0.59, -0.02], [0.47, 0.61, -0.02], [0.47, 0.54, -0.02]] },
      { color: '#1F2937', pts: [[0.39, 0.24, -0.05], [0.32, 0.14, -0.03], [-0.22, 0.04, -0.04], [-0.46, -0.04, -0.04]] },
      { color: '#EA580C', pts: [[0.08, 0.25, -0.05], [-0.04, 0.14, -0.04], [-0.56, 0.02, -0.04], [-0.42, -0.52, -0.05]] },
      { color: '#84CC16', pts: [[0.32, -0.84, -0.09], [0.18, -0.78, -0.06], [0.06, -0.44, -0.05], [-0.18, -0.32, -0.05]] },
    ];
    harnessSpecs.forEach((h) => {
      const curve = new THREE.CatmullRomCurve3(h.pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
      const wire = new THREE.Mesh(
        trackGeo(new THREE.TubeGeometry(curve, 22, 0.013, 8, false)),
        trackMat(new THREE.MeshStandardMaterial({ color: h.color, roughness: 0.52, metalness: 0.08 }))
      );
      interiorGroup.add(wire);
    });

    // =========================================================================
    // 4. HINGED BEVELED FRONT DOOR (SWINGS ON LEFT STAINLESS PIANO HINGE!)
    // =========================================================================
    const doorPivot = new THREE.Group();
    // Hinge axis sits right along the left exterior edge
    doorPivot.position.set(-cabW / 2 + 0.02, cabCenterY, cabD / 2 + 0.092);
    rootGroup.add(doorPivot);

    const doorOffset = new THREE.Group();
    doorOffset.position.set(cabW / 2 - 0.02, 0, 0);
    doorPivot.add(doorOffset);

    const doorPanel = new THREE.Mesh(
      trackGeo(createBeveledPanelGeometry(cabW - 0.02, cabH - 0.02, 0.068, 0.032, 0.014)),
      matDoorSteel
    );
    doorPanel.castShadow = true;
    doorPanel.receiveShadow = true;
    doorOffset.add(doorPanel);

    // Subtle crisp machined recessed bevel frame trim on door face
    const doorEdgeStrip = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.018, cabH - 0.24, 0.014)),
      matSafetyOrange
    );
    doorEdgeStrip.position.set(cabW / 2 - 0.065, 0, 0.036);
    doorOffset.add(doorEdgeStrip);

    // Continuous Stainless Piano Hinge Spine + Instanced Knuckles & Rivets on left edge
    const hingePlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.065, cabH - 0.14, 0.018)), matBrushedStainless);
    hingePlate.position.set(-cabW / 2 + 0.048, 0, 0.038);
    doorOffset.add(hingePlate);

    const knuckleGeo = trackGeo(new THREE.CylinderGeometry(0.021, 0.021, 0.072, 16));
    const knuckleMesh = new THREE.InstancedMesh(knuckleGeo, matChrome, 14);
    const kDummy = new THREE.Object3D();
    for (let i = 0; i < 14; i++) {
      kDummy.position.set(-cabW / 2 + 0.018, -cabH * 0.42 + i * ((cabH * 0.84) / 13), 0.038);
      kDummy.rotation.set(0, 0, 0);
      kDummy.updateMatrix();
      knuckleMesh.setMatrixAt(i, kDummy.matrix);
    }
    knuckleMesh.instanceMatrix.needsUpdate = true;
    knuckleMesh.computeBoundingSphere();
    doorOffset.add(knuckleMesh);

    const rivetGeo = trackGeo(new THREE.CylinderGeometry(0.0085, 0.0085, 0.012, 12));
    const rivetMesh = new THREE.InstancedMesh(rivetGeo, matChrome, 12);
    for (let i = 0; i < 12; i++) {
      kDummy.position.set(-cabW / 2 + 0.056, -cabH * 0.4 + i * ((cabH * 0.8) / 11), 0.05);
      kDummy.rotation.set(Math.PI / 2, 0, 0);
      kDummy.updateMatrix();
      rivetMesh.setMatrixAt(i, kDummy.matrix);
    }
    rivetMesh.instanceMatrix.needsUpdate = true;
    rivetMesh.computeBoundingSphere();
    doorOffset.add(rivetMesh);

    // Dual Chrome L-Handle Latches + Real Brass Padlocks (matching reference photo!)
    for (const ly of [0.46, -0.46]) {
      const latchGroup = new THREE.Group();
      latchGroup.position.set(cabW / 2 - 0.16, ly, 0.04);
      doorOffset.add(latchGroup);

      const escutcheon = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.088, 0.135, 0.018)), matGasket);
      latchGroup.add(escutcheon);
      const collar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.034, 0.038, 0.035, 18)), matChrome);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, 0.015, 0.02);
      latchGroup.add(collar);
      const lever = new THREE.Mesh(trackGeo(createBeveledPanelGeometry(0.145, 0.034, 0.022, 0.01, 0.004)), matChrome);
      lever.position.set(-0.052, 0.015, 0.048);
      lever.castShadow = true;
      latchGroup.add(lever);

      // Brass Padlock hanging cleanly from latch hasp
      const lockShackleCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.02, -0.048, 0.042),
        new THREE.Vector3(-0.02, 0.008, 0.042),
        new THREE.Vector3(0.02, 0.008, 0.042),
        new THREE.Vector3(0.02, -0.048, 0.042),
      ]);
      const shackle = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(lockShackleCurve, 16, 0.007, 8, false)), matChrome);
      shackle.position.set(0.005, -0.04, 0.0);
      latchGroup.add(shackle);

      const lockBody = new THREE.Mesh(trackGeo(createBeveledPanelGeometry(0.072, 0.082, 0.034, 0.008, 0.004)), matBrass);
      lockBody.position.set(0.005, -0.115, 0.042);
      lockBody.castShadow = true;
      latchGroup.add(lockBody);
    }

    // -------------------------------------------------------------------------
    // R01: High-Resolution Laser-Etched Nameplate + 4 Stainless Rivets
    // -------------------------------------------------------------------------
    const nameplateGroup = new THREE.Group();
    nameplateGroup.position.set(-0.34, 0.56, 0.045);
    doorOffset.add(nameplateGroup);

    const plateBacking = new THREE.Mesh(
      trackGeo(createBeveledPanelGeometry(0.76, 0.39, 0.014, 0.012, 0.003)),
      matDarkSteel
    );
    nameplateGroup.add(plateBacking);

    const plateFace = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.73, 0.365)),
      trackMat(
        new THREE.MeshStandardMaterial({
          map: nameplateTex,
          metalness: 0.55,
          roughness: 0.32,
        })
      )
    );
    plateFace.position.z = 0.009;
    nameplateGroup.add(plateFace);

    // 4 real corner rivets
    const pRivGeo = trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.012, 12));
    for (const [rx, ry] of [
      [-0.345, 0.16],
      [0.345, 0.16],
      [-0.345, -0.16],
      [0.345, -0.16],
    ]) {
      const r = new THREE.Mesh(pRivGeo, matChrome);
      r.rotation.x = Math.PI / 2;
      r.position.set(rx, ry, 0.009);
      nameplateGroup.add(r);
    }

    // Caution Demonstration Warning Label (top right of door)
    const cautionMesh = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.42, 0.21)),
      trackMat(new THREE.MeshStandardMaterial({ map: cautionTex, roughness: 0.42, metalness: 0.05 }))
    );
    cautionMesh.position.set(0.35, 0.65, 0.039);
    doorOffset.add(cautionMesh);

    // Analog Panel Ammeter Gauge (middle right above latches)
    const meterGroup = new THREE.Group();
    meterGroup.position.set(0.32, 0.2, 0.044);
    doorOffset.add(meterGroup);
    const meterBezel = new THREE.Mesh(trackGeo(createBeveledPanelGeometry(0.34, 0.34, 0.034, 0.022, 0.006)), matDarkSteel);
    meterGroup.add(meterBezel);
    const meterDial = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.28, 0.28)),
      trackMat(new THREE.MeshStandardMaterial({ map: ammeterTex, roughness: 0.55, metalness: 0.02 }))
    );
    meterDial.position.z = 0.019;
    meterGroup.add(meterDial);

    const meterNeedlePivot = new THREE.Group();
    meterNeedlePivot.position.set(0, -0.06, 0.025);
    meterGroup.add(meterNeedlePivot);
    const needleMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.007, 0.145, 0.004)),
      matRedPlastic
    );
    needleMesh.position.y = 0.07;
    meterNeedlePivot.add(needleMesh);
    const needleCap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.012, 16)), matDarkSteel);
    needleCap.rotation.x = Math.PI / 2;
    meterNeedlePivot.add(needleCap);

    const meterGlass = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.285, 0.285)), matGlassCover);
    meterGlass.position.z = 0.032;
    meterGlass.renderOrder = 3;
    meterGroup.add(meterGlass);

    // Live Backlit Digital HMI Touchscreen (center-left middle)
    const hmiGroup = new THREE.Group();
    hmiGroup.position.set(-0.24, 0.14, 0.048);
    doorOffset.add(hmiGroup);
    const hmiBezel = new THREE.Mesh(trackGeo(createBeveledPanelGeometry(0.68, 0.44, 0.04, 0.024, 0.008)), matDarkSteel);
    hmiBezel.castShadow = true;
    hmiGroup.add(hmiBezel);
    const hmiFace = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.6, 0.375)),
      trackMat(
        new THREE.MeshBasicMaterial({
          map: hmiScreen.texture,
        })
      )
    );
    hmiFace.position.z = 0.022;
    hmiGroup.add(hmiFace);
    const hmiGlass = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.605, 0.38)), matGlassCover);
    hmiGlass.position.z = 0.026;
    hmiGlass.renderOrder = 3;
    hmiGroup.add(hmiGlass);

    // -------------------------------------------------------------------------
    // R02: 22mm Industrial Pilot Lights, Selector Switches & E-Stop Button
    // -------------------------------------------------------------------------
    const operatorGroup = new THREE.Group();
    operatorGroup.position.set(-0.08, -0.34, 0.042);
    doorOffset.add(operatorGroup);

    const runningLensMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#22C55E',
        emissive: '#16A34A',
        emissiveIntensity: 1.55,
        roughness: 0.1,
        metalness: 0.05,
        clearcoat: 1.0,
      })
    );
    const faultLensMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#F59E0B',
        emissive: '#D97706',
        emissiveIntensity: 0.35,
        roughness: 0.14,
        metalness: 0.05,
        clearcoat: 1.0,
      })
    );
    const unlitLensMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#252A31',
        emissive: '#0B0D10',
        emissiveIntensity: 0.05,
        roughness: 0.12,
        metalness: 0.08,
        clearcoat: 1.0,
      })
    );

    const lampCols: Array<{ x: number; label: string; sub: string; accent: boolean; mat: THREE.Material }> = [
      { x: -0.36, label: 'FAULT', sub: 'ALARM', accent: false, mat: faultLensMat },
      { x: -0.06, label: 'POWER ON', sub: 'UNCONFIRMED', accent: true, mat: unlitLensMat },
      { x: 0.24, label: 'RUNNING', sub: 'GREEN ON', accent: false, mat: runningLensMat },
    ];

    lampCols.forEach((spec) => {
      // Recessed black mounting flange + fluted chrome collar
      const flange = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.068, 0.072, 0.02, 24)), matGasket);
      flange.rotation.x = Math.PI / 2;
      flange.position.set(spec.x, 0.07, 0.008);
      operatorGroup.add(flange);

      const bezel = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.052, 0.014, 14, 28)), matChrome);
      bezel.position.set(spec.x, 0.07, 0.024);
      operatorGroup.add(bezel);

      const lens = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.049, 24, 16)), spec.mat);
      lens.scale.set(1, 1, 0.56);
      lens.position.set(spec.x, 0.07, 0.022);
      operatorGroup.add(lens);

      const plateTex = trackTex(createLegendPlateTexture(spec.label, maxAniso, spec.sub, spec.accent));
      const plate = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.24, 0.078, 0.008)),
        trackMat(new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.42, metalness: 0.08 }))
      );
      plate.position.set(spec.x, -0.042, 0.005);
      operatorGroup.add(plate);
    });

    // Subtle localized emerald light spill from active RUNNING pilot lamp onto steel door
    const runningSpill = new THREE.PointLight('#22C55E', 0.45, 0.65, 2);
    runningSpill.position.set(0.24, 0.07, 0.14);
    operatorGroup.add(runningSpill);

    // Rotary Selector Switches (below lamps)
    const switchSpecs: Array<{ x: number; label: string; angle: number }> = [
      { x: -0.36, label: 'AUTO / MAN', angle: 0.42 },
      { x: -0.06, label: 'ISOLATOR', angle: -0.38 },
    ];
    switchSpecs.forEach((sw) => {
      const base = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.05, 0.056, 0.026, 20)), matGasket);
      base.rotation.x = Math.PI / 2;
      base.position.set(sw.x, -0.26, 0.01);
      operatorGroup.add(base);

      const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.044, 0.008, 12, 24)), matChrome);
      ring.position.set(sw.x, -0.26, 0.022);
      operatorGroup.add(ring);

      const knob = new THREE.Mesh(trackGeo(createBeveledPanelGeometry(0.028, 0.095, 0.046, 0.008, 0.004)), matDarkSteel);
      knob.position.set(sw.x, -0.26, 0.04);
      knob.rotation.z = sw.angle;
      knob.castShadow = true;
      operatorGroup.add(knob);

      const pTex = trackTex(createLegendPlateTexture(sw.label, maxAniso));
      const pMesh = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.2, 0.054, 0.008)),
        trackMat(new THREE.MeshStandardMaterial({ map: pTex, roughness: 0.44, metalness: 0.06 }))
      );
      pMesh.position.set(sw.x, -0.355, 0.005);
      operatorGroup.add(pMesh);
    });

    // Red Mushroom Emergency Stop Pushbutton with Yellow Legend Collar
    const estopGroup = new THREE.Group();
    estopGroup.position.set(0.24, -0.28, 0.008);
    operatorGroup.add(estopGroup);

    const yellowCollar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.098, 0.1, 0.01, 32)),
      trackMat(new THREE.MeshStandardMaterial({ map: eStopCollarTex, roughness: 0.38, metalness: 0.04 }))
    );
    yellowCollar.rotation.x = Math.PI / 2;
    estopGroup.add(yellowCollar);

    const estopStem = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.032, 0.036, 0.05, 18)), matGasket);
    estopStem.rotation.x = Math.PI / 2;
    estopStem.position.z = 0.028;
    estopGroup.add(estopStem);

    const mushroom = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.068, 0.056, 0.036, 28)), matRedPlastic);
    mushroom.rotation.x = Math.PI / 2;
    mushroom.position.z = 0.064;
    mushroom.castShadow = true;
    estopGroup.add(mushroom);

    // Subtle CAD-grade corner brackets around R01 or R02 ONLY when explicitly selected (no clunky floating ring!)
    const reticleGroup = new THREE.Group();
    doorOffset.add(reticleGroup);
    const reticleMat = trackMat(new THREE.MeshBasicMaterial({ color: '#EA580C', transparent: true, opacity: 0.0 }));
    const corners: Array<[number, number, number, number]> = [
      [-1, 1, 0.09, 0.012],
      [1, 1, 0.09, 0.012],
      [-1, -1, 0.09, 0.012],
      [1, -1, 0.09, 0.012],
    ];
    corners.forEach(([sx, sy, len, thick]) => {
      const hBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(len, thick, 0.008)), reticleMat);
      hBar.position.set(sx * (0.42 - len / 2), sy * 0.24, 0.062);
      const vBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(thick, len, 0.008)), reticleMat);
      vBar.position.set(sx * 0.42, sy * (0.24 - len / 2), 0.062);
      reticleGroup.add(hBar, vBar);
    });

    // =========================================================================
    // 5. BOTTOM CABLE GLANDS, FLEXIBLE ARMORED CONDUITS & JUNCTION BOX JB-A1
    // =========================================================================
    const glandY = cabCenterY - cabH / 2 - 0.048;
    const glandXs = [-0.62, -0.46, -0.3, -0.14, 0.06, 0.22, 0.38, 0.54];
    glandXs.forEach((gx, idx) => {
      const isMetal = idx >= 4 && idx <= 5;
      const nut = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.036, 0.04, 0.085, 6)),
        isMetal ? matChrome : matGasket
      );
      nut.position.set(gx, glandY, 0.05);
      nut.castShadow = true;
      rootGroup.add(nut);

      const boot = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.025, 0.032, 0.05, 12)),
        matBlackCable
      );
      boot.position.set(gx, glandY - 0.05, 0.05);
      rootGroup.add(boot);
    });

    // Junction Box JB-A1 mounted lower right on concrete pillar
    const jbGroup = new THREE.Group();
    jbGroup.position.set(1.02, 0.42, -0.14);
    scene.add(jbGroup);
    const jbBody = new THREE.Mesh(
      trackGeo(createBeveledPanelGeometry(0.36, 0.32, 0.22, 0.022, 0.01)),
      matGrayBox
    );
    jbBody.castShadow = true;
    jbBody.receiveShadow = true;
    jbGroup.add(jbBody);
    const jbTag = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.16, 0.046)),
      trackMat(new THREE.MeshStandardMaterial({ map: trackTex(createTagTexture('JB-A1', maxAniso)), roughness: 0.45 }))
    );
    jbTag.position.set(0, 0.09, 0.114);
    jbGroup.add(jbTag);

    // Gracefully swooping cables connecting cabinet glands -> JB-A1
    const cableRuns: Array<{ x: number; yEnd: number; radius: number; mat: THREE.Material; label?: string }> = [
      { x: -0.62, yEnd: 0.33, radius: 0.024, mat: matBlackCable },
      { x: -0.46, yEnd: 0.36, radius: 0.022, mat: matBlackCable },
      {
        x: -0.3,
        yEnd: 0.39,
        radius: 0.016,
        mat: trackMat(new THREE.MeshStandardMaterial({ color: '#84CC16', roughness: 0.62, metalness: 0.06 })),
      },
      { x: -0.14, yEnd: 0.42, radius: 0.022, mat: matBlackCable, label: 'DATA' },
      { x: 0.06, yEnd: 0.46, radius: 0.02, mat: matGalvanized, label: '24V DC' },
      { x: 0.22, yEnd: 0.5, radius: 0.024, mat: matBlackCable, label: '120V AC' },
      { x: 0.38, yEnd: 0.53, radius: 0.02, mat: matGalvanized },
    ];

    cableRuns.forEach((run) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(run.x, glandY - 0.06, 0.05),
        new THREE.Vector3(run.x + 0.03, run.yEnd - 0.04, -0.02),
        new THREE.Vector3(run.x + 0.28, run.yEnd, -0.1),
        new THREE.Vector3(0.86, run.yEnd, -0.13),
      ]);
      const mesh = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(curve, 24, run.radius, 10, false)), run.mat);
      mesh.castShadow = true;
      scene.add(mesh);

      if (run.label) {
        const tag = new THREE.Mesh(
          trackGeo(new THREE.PlaneGeometry(0.19, 0.046)),
          trackMat(new THREE.MeshStandardMaterial({ map: trackTex(createTagTexture(run.label, maxAniso)), roughness: 0.45 }))
        );
        tag.position.set(0.68, run.yEnd, -0.085);
        scene.add(tag);
      }
    });

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let resizeRafId = 0;
    let lastW = Math.max(container.clientWidth, 1);
    let lastH = Math.max(container.clientHeight, 1);
    const ro = new ResizeObserver(() => {
      if (!container || disposed) return;
      cancelAnimationFrame(resizeRafId);
      resizeRafId = requestAnimationFrame(() => {
        if (!container || disposed) return;
        const w = Math.max(container.clientWidth, 1);
        const h = Math.max(container.clientHeight, 1);
        if (w === lastW && h === lastH) return;
        lastW = w;
        lastH = h;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      });
    });
    ro.observe(container);

    // Frame loop with strict software WebGL pacing via afterDraw + visibility/viewport pause
    let frameId = 0;
    let disposed = false;
    let tabHidden = typeof document !== 'undefined' ? document.hidden : false;
    let inViewport = true;
    let loopRunning = false;
    let lastHmiUpdate = -1;
    const clock = new THREE.Clock();

    function shouldAnimate(): boolean {
      return !disposed && !tabHidden && inViewport;
    }

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (!sync) {
        frameId = window.setTimeout(cb, 90);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const st = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          gl.deleteSync(sync);
          if (shouldAnimate()) {
            frameId = window.setTimeout(cb, 80);
          } else {
            loopRunning = false;
          }
        }
      };
      frameId = window.setTimeout(poll, 6);
    }

    function scheduleNextFrame() {
      if (!shouldAnimate()) {
        loopRunning = false;
        return;
      }
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    function resumeLoop() {
      if (loopRunning || !shouldAnimate()) return;
      loopRunning = true;
      // Drain elapsed delta accumulated while paused so damped animations never jump
      clock.getDelta();
      scheduleNextFrame();
    }

    function tick() {
      if (!shouldAnimate()) {
        loopRunning = false;
        return;
      }
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      // Update live HMI LCD screen ~5x per second for crisp real-time telemetry without CPU churn
      if (elapsed - lastHmiUpdate > 0.2) {
        hmiScreen.update(elapsed);
        lastHmiUpdate = elapsed;
      }

      // Smoothly swing hinged front steel door open (~115 deg) for unobstructed interior view
      const targetDoorAngle = doorOpenRef.current ? -Math.PI * 0.64 : 0;
      doorPivot.rotation.y = THREE.MathUtils.damp(doorPivot.rotation.y, targetDoorAngle, 5.2, dt);

      // Smoothly separate layers on Exploded CAD mode
      const targetDoorZ = explodedRef.current ? 0.68 : 0;
      const targetInteriorZ = explodedRef.current ? 0.34 : 0.14;
      const targetPlateZ = explodedRef.current ? 0.22 : 0.045;
      doorOffset.position.z = THREE.MathUtils.damp(doorOffset.position.z, targetDoorZ, 5.5, dt);
      interiorGroup.position.z = THREE.MathUtils.damp(interiorGroup.position.z, targetInteriorZ, 5.5, dt);
      nameplateGroup.position.z = THREE.MathUtils.damp(nameplateGroup.position.z, targetPlateZ, 5.5, dt);

      // Turn on interior cabinet work light cleanly when opened or exploded
      const targetInteriorLight = doorOpenRef.current || explodedRef.current ? 1.85 : 0.0;
      interiorLight.intensity = THREE.MathUtils.damp(interiorLight.intensity, targetInteriorLight, 6, dt);

      // Analog ammeter needle subtle realistic load oscillation
      meterNeedlePivot.rotation.z = -0.18 + Math.sin(elapsed * 1.1) * 0.08 + Math.sin(elapsed * 3.3) * 0.015;

      // Subtle living industrial pilot lamp glow
      runningLensMat.emissiveIntensity = 1.4 + Math.sin(elapsed * 2.6) * 0.22;
      faultLensMat.emissiveIntensity = 0.26 + Math.max(0, Math.sin(elapsed * 2.0)) * 0.24;

      // Clean CAD reticle brackets when focused on R01 or R02 (hidden on overview & R03)
      const f = focusRef.current;
      const showReticle = (f === 'R01' || f === 'R02') && !doorOpenRef.current;
      reticleMat.opacity = THREE.MathUtils.damp(reticleMat.opacity, showReticle ? 0.85 : 0, 8, dt);
      if (f === 'R01') {
        reticleGroup.position.set(-0.34, 0.56, 0.01);
        reticleGroup.scale.set(1.0, 0.94, 1);
      } else if (f === 'R02') {
        reticleGroup.position.set(-0.08, -0.34, 0.01);
        reticleGroup.scale.set(1.12, 1.32, 1);
      }

      // Smooth damped camera preset transitions (canceled immediately on manual orbit)
      if (!manualOrbitRef.current) {
        const preset = CAMERA_PRESETS[f];
        _targetPos.set(...preset.pos);
        _targetLook.set(...preset.target);
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetPos.x, 4.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetPos.y, 4.5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetPos.z, 4.5, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLook.x, 4.5, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLook.y, 4.5, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLook.z, 4.5, dt);
      }

      controls.update();
      renderer.render(scene, camera);

      scheduleNextFrame();
    }

    const onVisibilityChange = () => {
      tabHidden = document.hidden;
      if (shouldAnimate()) {
        resumeLoop();
      } else {
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        loopRunning = false;
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              const entry = entries[0];
              inViewport = entry ? entry.isIntersecting : true;
              if (shouldAnimate()) {
                resumeLoop();
              } else {
                cancelAnimationFrame(frameId);
                clearTimeout(frameId);
                loopRunning = false;
              }
            },
            { threshold: 0.02 }
          )
        : null;
    io?.observe(container);

    // Draw initial frame synchronously once and start loop only when visible
    renderer.render(scene, camera);
    if (shouldAnimate()) {
      loopRunning = true;
      scheduleNextFrame();
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      cancelAnimationFrame(resizeRafId);
      clearTimeout(frameId);
      ro.disconnect();
      io?.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      scene.environment?.dispose();
      renderer.dispose();
    };
  }, []);

  if (webglFailed) {
    return (
      <div className={`relative w-full ${heightClass} rounded-lg overflow-hidden border border-[#2F353D] bg-[#1E242B]`}>
        <SafeImage
          src={DEMO_ASSETS.enclosureExterior}
          alt="Industrial control panel visual fallback"
          className="w-full h-full object-cover"
        />
        <div className="absolute bottom-3 left-3 right-3 px-3 py-2 rounded bg-[#14181D]/90 text-xs text-white font-medium">
          Interactive 3D view unavailable on this device. Showing enclosure reference photo.
        </div>
      </div>
    );
  }

  return (
    <div className={`relative w-full ${heightClass} rounded-lg overflow-hidden border border-[#2F353D] bg-[#232830]`}>
      {/* Dedicated WebGL Mount Container */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Minimal Top-Left Badge (solid rgba, NO backdrop-filter over WebGL) */}
      <div className="pointer-events-none absolute top-3 left-3 px-3 py-1.5 rounded bg-[#0F1318]/86 border border-white/12">
        <div className="text-[10px] font-mono font-bold text-[#EA580C] tracking-wider">3D DIGITAL TWIN</div>
        <div className="text-xs font-bold text-white leading-tight">{title}</div>
      </div>

      {/* Sleek Single-Row Collapsible Bottom Control Dock (never wraps over the cabinet) */}
      <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 max-w-[96%] flex flex-col items-center z-10">
        <button
          type="button"
          onClick={() => setControlsCollapsed((v) => !v)}
          className="mb-1 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-t bg-[#0F1318]/90 border border-b-0 border-white/15 text-[10px] font-mono font-bold text-slate-300 hover:text-white"
        >
          {controlsCollapsed ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          <span>{controlsCollapsed ? 'Controls' : 'Hide'}</span>
        </button>

        {!controlsCollapsed && (
          <div className="flex flex-nowrap overflow-x-auto items-center gap-1 px-2 py-1.5 rounded-lg bg-[#0F1318]/92 border border-white/15">
            {(
              [
                ['overview', 'Overview'],
                ['R01', 'R01'],
                ['R02', 'R02'],
                ['R03', 'R03'],
              ] as Array<[CameraFocus, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => handleSetFocus(key)}
                className={`px-2.5 py-1 text-[11px] font-bold rounded transition-colors whitespace-nowrap shrink-0 ${
                  activeFocus === key
                    ? 'bg-[#EA580C] text-white'
                    : 'bg-[#1D2228] text-slate-200 hover:bg-[#2F353D]'
                }`}
              >
                {label}
              </button>
            ))}

            <span className="h-4 w-px bg-white/15 mx-0.5 shrink-0" aria-hidden="true" />

            <button
              type="button"
              onClick={() => {
                setDoorOpen((v) => !v);
                if (!doorOpen) {
                  setExploded(false);
                }
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded transition-colors whitespace-nowrap shrink-0 ${
                doorOpen ? 'bg-white text-[#14181D]' : 'bg-[#1D2228] text-slate-200 hover:bg-[#2F353D]'
              }`}
            >
              <DoorOpen className="w-3 h-3" />
              <span>{doorOpen ? 'Close Door' : 'Open Door'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setExploded((v) => !v);
                if (!exploded) {
                  setDoorOpen(false);
                }
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded transition-colors whitespace-nowrap shrink-0 ${
                exploded ? 'bg-white text-[#14181D]' : 'bg-[#1D2228] text-slate-200 hover:bg-[#2F353D]'
              }`}
            >
              <Layers className="w-3 h-3" />
              <span>{exploded ? 'Assemble' : 'Explode'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setDoorOpen(false);
                setExploded(false);
                handleSetFocus('overview');
              }}
              className="p-1.5 text-slate-300 hover:text-white bg-[#1D2228] rounded shrink-0"
              title="Reset view"
              aria-label="Reset view"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
