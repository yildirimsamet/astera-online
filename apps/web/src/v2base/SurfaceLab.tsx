import { OrbitControls } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { modelOf } from './buildingModels.js';
import { studioLight } from './studioLight.js';
import { decodeCorners, readLabMeta, restoreTune, slotsOf, tuneDetail, tuneNormal, tuneOf, writeCorners,
  type Decoded, type LabMeta, type Slot, type SlotCorners } from './surfaceLab.js';
import { LabTune, type LabSetting } from './surfaceLabTune.js';
import { isSurface, layerTexture, readSurfaceMeta, SURFACE_URL, surfaceMaterial, type SurfaceShade } from './surfaceMaterial.js';
import { isMesh, meshopt } from './useKitMesh.js';
import './surfaceLab.css';

/**
 * THE SURFACE LAB (owner 2026-12-10: "bir model koysan ve ben bu panelde farklı dokular, farklı parlaklıklar seçebilsem,
 * kendim beğendiğim gibi ayarlasam"). `?view=asset-lab&lab=1&b=<model>` on the dev server: a pipeline model under the
 * game's light, every material of it on the panel: pattern (every shipped layer and every library surface), colour,
 * metal, roughness, light, worn edges. "Kaydet" writes assets/pipeline/look-tune.json; the pipeline's look table is then
 * updated from it. Logic: surfaceLab.ts; pictures: assets/pipeline/make_lab_surfaces.py (dev server only).
 */
const LAB = '/__surface-lab/';

const MATERIAL_NAMES: Record<string, string> = {
  alu: 'Titanyum (fırçalı)', plate: 'Zırh plakası', rivet: 'Perçinli plaka', steel: 'Parlak çelik', gunmetal: 'Koyu çelik',
  panel: 'Koyu panel', tread: 'Kaymaz sac', grate: 'Izgara', graphite: 'Grafit', ceramic: 'Seramik', recess: 'Girinti (gölge)',
  glass: 'Cam', hazard: 'Uyarı şeridi', cyan: 'Işık: camgöbeği', amber: 'Işık: amber', red: 'Işık: kırmızı',
  paint: 'Grup boyası', paint_plate: 'Boyalı plaka', paint_dark: 'Koyu boya', accent: 'Grup ışığı',
};
const LAYER_NAMES: Record<string, string> = {
  flat: 'Düz', brushed: 'Fırçalı metal', cast: 'Döküm', paint: 'Boyalı metal', plates: 'Plakalar', rivets: 'Perçinli',
  panels: 'Paneller', tread: 'Kaymaz sac', grate: 'Izgara', worn: 'Aşınmış çelik', hazard: 'Uyarı şeridi',
};
const materialName = (slot: string): string => {
  if (slot.startsWith('özel-')) return `Tanımsız malzeme ${slot.slice(5)}`;
  return MATERIAL_NAMES[slot.split('.')[0] ?? slot] ?? slot;
};
const patternName = (id: string): string => {
  const [kind, name = id] = id.split(':');
  if (kind === 'layer') return `${LAYER_NAMES[name] ?? name} (oyundaki)`;
  const [source, ...rest] = name.split('-');
  return `${rest.join(' ')} (${source === 'ambientcg' ? 'ambientCG' : source === 'freepbr' ? 'FreePBR' : source ?? ''})`;
};

interface Slider { key: 'metres' | 'contrast' | 'bump' | 'metallic' | 'roughness' | 'emission' | 'wear'; label: string; min: number; max: number; step: number; hint: string }
const SLIDERS: readonly Slider[] = [
  { key: 'metallic', label: 'Metal', min: 0, max: 1, step: 0.01, hint: '1 = çıplak metal, ortamı yansıtır · 0 = boya, plastik' },
  { key: 'roughness', label: 'Pürüzlülük', min: 0.04, max: 1, step: 0.01, hint: 'düşük = ayna gibi parlak · yüksek = mat' },
  { key: 'metres', label: 'Desen boyu (m)', min: 0.3, max: 8, step: 0.1, hint: 'desenin bir tekrarı kaç metre: küçük = sık desen' },
  { key: 'contrast', label: 'Desen kontrastı', min: 0, max: 3, step: 0.05, hint: 'desenin açık-koyu farkı · 0 = desensiz' },
  { key: 'bump', label: 'Kabartma', min: 0, max: 4, step: 0.05, hint: 'desenin girinti-çıkıntı derinliği' },
  { key: 'emission', label: 'Kendi ışığı', min: 0, max: 6, step: 0.1, hint: 'lamba gibi kendi parlar · 0 = sönük' },
  { key: 'wear', label: 'Kenar aşınması', min: 0, max: 1, step: 0.05, hint: 'kenarlarda boya aşınıp metal görünür' },
];

interface Part { geometry: THREE.BufferGeometry; decoded: Decoded; corners: SlotCorners }
interface Loaded {
  scene: THREE.Group; parts: Part[]; slots: Slot[]; bake: THREE.Texture | null;
  /** Raise to stand on the floor; the bounding sphere's height (once raised) and size, to frame it. */
  lift: number; centre: number; radius: number;
}
interface Arrays { detail: THREE.DataArrayTexture; normal: THREE.DataArrayTexture; done: string[] }
interface Picture { grey: Uint8Array; rgba: Uint8Array }

const pictures = new Map<string, Promise<Uint8Array>>();
function picture(file: string, size: number): Promise<Uint8Array> {
  const known = pictures.get(file);
  if (known) return known;
  const loading = new THREE.ImageLoader().loadAsync(`${LAB}${file}`).then((image) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('surface lab: no 2D canvas');
    context.drawImage(image, 0, 0, size, size);
    return new Uint8Array(context.getImageData(0, 0, size, size).data.buffer);
  });
  pictures.set(file, loading);
  return loading;
}

async function patternOf(meta: LabMeta, id: string): Promise<Picture | null> {
  const c = meta.candidates.find(x => x.id === id);
  if (!c) return null;
  const [detail, rgba] = await Promise.all([picture(c.detail, meta.size), picture(c.normal, meta.size)]);
  const grey = new Uint8Array(meta.size * meta.size);
  for (let i = 0; i < grey.length; i++) grey[i] = detail[i * 4] ?? 128;
  return { grey, rgba };
}

async function loadModel(meta: LabMeta, model: string): Promise<Loaded> {
  const url = modelOf(model.toUpperCase())?.url ?? `/assets/v2base/buildings/${model}.glb`;
  const loader = new GLTFLoader();
  meshopt(loader);
  const gltf = await loader.loadAsync(url);
  const scene = gltf.scene;
  const meshes: THREE.Mesh[] = [];
  scene.traverse((o) => { if (isMesh(o) && !Array.isArray(o.material) && isSurface(o.material.name)) meshes.push(o); });
  let bake: THREE.Texture | null = null;
  const decoded = meshes.map((mesh) => {
    const g = mesh.geometry;
    const surf = g.getAttribute('_surf'), mat = g.getAttribute('_mat'), uv = g.getAttribute('uv');
    if (mesh.material instanceof THREE.MeshStandardMaterial && mesh.material.normalMap) bake = mesh.material.normalMap;
    return decodeCorners(surf, mat, uv);
  });
  const { slots, corners } = slotsOf(decoded, meta, meta.groups[model] ?? '');
  const parts = meshes.map((mesh, i) => {
    const geometry = mesh.geometry.clone();
    const count = geometry.getAttribute('_surf').count;
    geometry.setAttribute('_surf', new THREE.Float32BufferAttribute(new Float32Array(count * 4), 4));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
    geometry.setAttribute('_mat', new THREE.Float32BufferAttribute(new Float32Array(count * 4), 4));
    mesh.geometry = geometry;
    mesh.castShadow = mesh.receiveShadow = true;
    const d = decoded[i], c = corners[i];
    if (!d || !c) throw new Error('surface lab: a mesh without corners');
    return { geometry, decoded: d, corners: c };
  });
  const box = new THREE.Box3().setFromObject(scene);
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  return { scene, parts, slots, bake, lift: -box.min.y, centre: sphere.center.y - box.min.y, radius: sphere.radius };
}

function writeAll(loaded: Loaded, settings: readonly LabSetting[], highlight: number): void {
  for (const p of loaded.parts) {
    const out = writeCorners(p.decoded, p.corners, loaded.slots, settings, highlight);
    for (const [name, data] of [['_surf', out.surf], ['_mat', out.mat], ['uv', out.uv]] as const) {
      const attribute = p.geometry.getAttribute(name);
      if (attribute instanceof THREE.BufferAttribute && attribute.array instanceof Float32Array) {
        attribute.array.set(data);
        attribute.needsUpdate = true;
      }
    }
  }
}

/** The day sky as a reflection, made once a renderer. */
const skies = new WeakMap<THREE.WebGLRenderer, Promise<{ env: THREE.Texture; back: THREE.Texture }>>();
function daySky(gl: THREE.WebGLRenderer, file: string): Promise<{ env: THREE.Texture; back: THREE.Texture }> {
  const known = skies.get(gl);
  if (known) return known;
  const loading = new EXRLoader().loadAsync(`${LAB}${file}`).then((back) => {
    back.mapping = THREE.EquirectangularReflectionMapping;
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromEquirectangular(back).texture;
    pmrem.dispose();
    return { env, back };
  });
  skies.set(gl, loading);
  return loading;
}

interface WorldProps { loaded: Loaded; arrays: Arrays; shade: SurfaceShade; sky: string; skyFile: string | null; reflection: number; exposure: number }

function World({ loaded, arrays, shade, sky, skyFile, reflection, exposure }: WorldProps) {
  const gl = useThree(s => s.gl);
  const scene = useThree(s => s.scene);
  const material = useMemo(() => surfaceMaterial(arrays.detail, arrays.normal,
    { size: arrays.detail.image.width, layers: loaded.slots.map(s => s.name), shade }, studioLight(gl), reflection, loaded.bake),
  // One material a model: the reflection's strength is set on it below, not rebuilt.
  [arrays, loaded, shade, gl]);
  useEffect(() => {
    loaded.scene.traverse((o) => { if (isMesh(o) && o.geometry.hasAttribute('_mat')) o.material = material; });
    return () => { material.dispose(); };
  }, [loaded, material]);
  useEffect(() => { material.envMapIntensity = reflection; }, [material, reflection]);
  useEffect(() => { gl.toneMappingExposure = exposure; }, [gl, exposure]);
  useEffect(() => {
    let live = true;
    if (sky === 'studio' || !skyFile) {
      material.envMap = studioLight(gl);
      scene.background = new THREE.Color('#15181d');
      material.needsUpdate = true;
      return;
    }
    void daySky(gl, skyFile).then(({ env, back }) => {
      if (!live) return;
      material.envMap = env;
      scene.background = back;
      material.needsUpdate = true;
    });
    return () => { live = false; };
  }, [gl, scene, material, sky, skyFile]);
  return (
    <>
      <hemisphereLight args={['#d3def5', '#9aa0ab', 1.35]} />
      <directionalLight position={[-16, 34, 24]} intensity={2.6} color="#fff6e8" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004}>
        <orthographicCamera attach="shadow-camera" args={[-8, 8, 8, -8, 1, 80]} />
      </directionalLight>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[40, 40]} />
        <meshStandardMaterial color="#34373c" roughness={0.92} metalness={0.1} />
      </mesh>
      <primitive object={loaded.scene} position-y={loaded.lift} />
    </>
  );
}

/** Frames the model: the whole of it in view from three-quarters above (the orbit's target is its centre). */
function Frame({ loaded }: { loaded: Loaded }) {
  const camera = useThree(s => s.camera);
  useEffect(() => {
    const fov = camera instanceof THREE.PerspectiveCamera ? camera.fov : 35;
    const distance = (loaded.radius / Math.sin(THREE.MathUtils.degToRad(fov) / 2)) * 1.15;
    camera.position.set(0.55, 0.6, 0.58).normalize().multiplyScalar(distance).add(new THREE.Vector3(0, loaded.centre, 0));
  }, [camera, loaded]);
  return null;
}

function SliderRow({ s, value, onChange }: { s: Slider; value: number; onChange: (v: number) => void }) {
  return (
    <label className="slab-row">
      <span className="slab-row-head"><span>{s.label}</span><output>{value.toFixed(s.step < 0.1 ? 2 : 1)}</output></span>
      <input type="range" min={s.min} max={s.max} step={s.step} value={value} onChange={(e) => { onChange(Number(e.target.value)); }} />
      <small>{s.hint}</small>
    </label>
  );
}

export function SurfaceLab({ initialModel }: { initialModel: string | null }) {
  const [meta, setMeta] = useState<LabMeta | null>(null);
  const [shade, setShade] = useState<SurfaceShade | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [model, setModel] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [arrays, setArrays] = useState<Arrays | null>(null);
  const [settings, setSettings] = useState<LabSetting[]>([]);
  const [sky, setSky] = useState('studio');
  const [reflection, setReflection] = useState(1);
  const [exposure, setExposure] = useState(1);
  const [open, setOpen] = useState(-1);
  const [hover, setHover] = useState(-1);
  const [show, setShow] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const building = useRef(0);

  useEffect(() => {
    Promise.all([fetch(`${LAB}lab.json`), fetch(`${SURFACE_URL}surfaces.json`)]).then(async ([lab, shipped]) => {
      if (!lab.ok) throw new Error('lab');
      const m = readLabMeta(await lab.json());
      setMeta(m);
      setShade(readSurfaceMeta(await shipped.json()).shade);
      setModel(initialModel && m.models.includes(initialModel) ? initialModel : m.models[0] ?? null);
    }).catch(() => { setFailure('Laboratuvar dokuları yok. Önce şunu çalıştır: blender --background --factory-startup --python assets/pipeline/make_lab_surfaces.py'); });
  }, [initialModel]);

  useEffect(() => {
    if (!meta || !model) return;
    let live = true;
    setLoaded(null);
    loadModel(meta, model).then(async (l) => {
      const saved = await fetch(`${LAB}tune`).then(async r => (r.ok ? LabTune.parse(await r.json()) : null)).catch(() => null);
      if (!live) return;
      const back = saved ? restoreTune(saved, model, l.slots) : null;
      const size = meta.size, n = l.slots.length;
      setArrays({ detail: layerTexture(new Uint8Array(size * size * n).fill(128), size, n, 1),
        normal: layerTexture(new Uint8Array(size * size * n * 2).fill(128), size, n, 2), done: new Array<string>(n).fill('') });
      setSettings(back ? back.settings : l.slots.map(s => s.setting));
      if (back) { setSky(back.sky); setReflection(back.reflection); setExposure(back.exposure); }
      setOpen(-1);
      setLoaded(l);
    }).catch((e: unknown) => { setFailure(`Model yüklenemedi: ${String(e)}`); });
    return () => { live = false; };
  }, [meta, model]);

  const highlight = hover >= 0 ? hover : show ? open : -1;
  useEffect(() => { if (loaded?.slots.length === settings.length) writeAll(loaded, settings, highlight); }, [loaded, settings, highlight]);

  // Each material's pattern on its own layer, tuned: rebuilt only where its pattern, contrast or bump changed.
  useEffect(() => {
    if (!meta || arrays?.done.length !== settings.length) return;
    const run = ++building.current;
    const size = meta.size;
    settings.forEach((s, k) => {
      const key = `${s.pattern}|${String(s.contrast)}|${String(s.bump)}`;
      if (arrays.done[k] === key) return;
      void patternOf(meta, s.pattern).then((p) => {
        if (!p || run !== building.current) return;
        arrays.detail.image.data?.set(tuneDetail(p.grey, s.contrast), k * size * size);
        arrays.normal.image.data?.set(tuneNormal(p.rgba, s.bump), k * size * size * 2);
        arrays.detail.addLayerUpdate(k);
        arrays.normal.addLayerUpdate(k);
        arrays.detail.needsUpdate = arrays.normal.needsUpdate = true;
        arrays.done[k] = key;
      });
    });
  }, [meta, arrays, settings]);

  const change = useCallback((k: number, patch: Partial<LabSetting>) => {
    setSettings(all => all.map((s, i) => (i === k ? { ...s, ...patch } : s)));
    setSaved(null);
  }, []);

  const save = useCallback(() => {
    if (!loaded || !model) return;
    const tune = tuneOf({ model, sky, reflection, exposure }, loaded.slots, settings);
    fetch(`${LAB}tune`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(tune) })
      .then((r) => { setSaved(r.ok ? 'Kaydedildi: assets/pipeline/look-tune.json' : `Kaydedilemedi (${String(r.status)})`); })
      .catch(() => { setSaved('Kaydedilemedi: sunucu yanıt vermedi'); });
  }, [loaded, model, sky, reflection, exposure, settings]);

  if (failure) return <div className="slab-failure">{failure}</div>;
  if (!meta || !shade) return <div className="slab-failure">Yükleniyor…</div>;
  const skyFile = meta.skies.find(s => s.id === sky)?.file ?? null;
  const layers = meta.candidates.filter(c => c.id.startsWith('layer:'));
  const library = meta.candidates.filter(c => c.id.startsWith('lib:'));
  const shelves: readonly (readonly [string, typeof library])[] = [['Oyundaki desenler', layers], ['Kütüphane', library]];

  return (
    <div className="slab">
      <div className="slab-view">
        {loaded && arrays ? (
          <Canvas shadows dpr={[1, 2]} camera={{ position: [6.5, 6, 8], fov: 35 }} gl={{ antialias: true }}>
            <World loaded={loaded} arrays={arrays} shade={shade} sky={sky} skyFile={skyFile} reflection={reflection} exposure={exposure} />
            <OrbitControls makeDefault target={[0, loaded.centre, 0]} maxPolarAngle={Math.PI / 2 - 0.05} />
            <Frame loaded={loaded} />
          </Canvas>
        ) : <div className="slab-failure">Model yükleniyor…</div>}
      </div>
      <aside className="slab-panel">
        <h1>Malzeme laboratuvarı</h1>
        <p className="slab-hint">Bir malzemenin üstüne gel: modelde mor yanar. Sürükle: döndür · tekerlek: yakınlaş.</p>
        <label className="slab-row"><span className="slab-row-head"><span>Model</span></span>
          <select value={model ?? ''} onChange={(e) => { setModel(e.target.value); }}>
            {meta.models.map(m => <option key={m} value={m}>{m}</option>)}
          </select>
        </label>
        <label className="slab-row"><span className="slab-row-head"><span>Ortam</span></span>
          <select value={sky} onChange={(e) => { setSky(e.target.value); setSaved(null); }}>
            <option value="studio">Stüdyo (oyundaki)</option>
            {meta.skies.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <SliderRow s={{ key: 'metallic', label: 'Yansıma gücü', min: 0, max: 3, step: 0.05, hint: 'metalde ortamın ne kadar parlak yansıdığı' }}
          value={reflection} onChange={(v) => { setReflection(v); setSaved(null); }} />
        <SliderRow s={{ key: 'metallic', label: 'Pozlama', min: 0.3, max: 2.5, step: 0.05, hint: 'bütün sahnenin parlaklığı (kamera ayarı)' }}
          value={exposure} onChange={(v) => { setExposure(v); setSaved(null); }} />
        <div className="slab-actions">
          <button type="button" onClick={save}>Kaydet</button>
          <button type="button" onClick={() => { if (loaded) setSettings(loaded.slots.map(s => s.setting)); setReflection(1); setExposure(1); setSky('studio'); setSaved(null); }}>Hepsini sıfırla</button>
        </div>
        {saved ? <p className="slab-saved">{saved}</p> : null}
        <ul className="slab-list">
          {loaded?.slots.map((slot, k) => {
            const s = settings[k];
            if (!s) return null;
            const current = meta.candidates.find(c => c.id === s.pattern);
            return (
              <li key={slot.name} className={open === k ? 'is-open' : undefined}>
                {/* Only the row's head lights the model: inside the card the owner is looking at the result. */}
                <button type="button" className="slab-slot" onClick={() => { setOpen(open === k ? -1 : k); }}
                  onMouseEnter={() => { setHover(k); }} onMouseLeave={() => { setHover(-1); }}>
                  <span className="slab-swatch" style={{ background: s.colour }} />
                  <span className="slab-slot-name">{materialName(slot.name)}</span>
                  <span className="slab-slot-key">{slot.name}</span>
                </button>
                {open === k ? (
                  <div className="slab-card">
                    <label className="slab-show"><input type="checkbox" checked={show} onChange={(e) => { setShow(e.target.checked); }} /> Modelde göster (mor)</label>
                    <label className="slab-row"><span className="slab-row-head"><span>Renk</span><output>{s.colour}</output></span>
                      <input type="color" value={s.colour} onChange={(e) => { change(k, { colour: e.target.value }); }} />
                    </label>
                    <div className="slab-row"><span className="slab-row-head"><span>Desen</span><output>{current ? patternName(current.id) : s.pattern}</output></span>
                      {shelves.map(([title, list]) => (
                        <div key={title}>
                          <small>{title}</small>
                          <div className="slab-patterns">
                            {list.map(c => (
                              <button type="button" key={c.id} title={patternName(c.id)} className={c.id === s.pattern ? 'is-on' : undefined}
                                onClick={() => {
                                  const own = c.id.startsWith('layer:') ? meta.layers[c.id.slice(6)] : null;
                                  change(k, { pattern: c.id, contrast: own?.contrast ?? 1, bump: own?.bump ?? 1 });
                                }}>
                                <img src={`${LAB}${c.detail}`} alt="" loading="lazy" />
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                    {SLIDERS.map(x => <SliderRow key={x.key} s={x} value={s[x.key]} onChange={(v) => { change(k, { [x.key]: v }); }} />)}
                    <button type="button" className="slab-reset" onClick={() => { change(k, slot.setting); }}>Bu malzemeyi sıfırla</button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </aside>
    </div>
  );
}
