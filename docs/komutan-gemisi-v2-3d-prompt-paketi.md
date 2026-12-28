# Astera Online v2 — Komutan Gemisi & `3×6` Komuta Pisti 3D Üretim Prompt Paketi

> **Üretim Hattı:** Mevcut `assets/pipeline/reference-prompts.md` Image → 3D (Meshy / Tripo) + Blender 5.2 Agent (`astera-model-repair` & `astera-model-polish`) cila hattıyla birebir uyumludur.  
> **Skin Stratejisi Kuralı:** Aşağıdaki 3 baz gemi bilerek **"temiz, keskin, askerî standart üniforma"** (fırçalanmış titanyum + koyu grafit + ~%15–20 sade sınıf rengi) olarak tasarlandı; abartılı kanat, altın süs veya yaratık detayları gelecekteki mağaza **Tam Model Skin**'lerine (`cosmeticCatalog.ts` `COMMANDER` kategorisi) saklandı.

---

## 1. `3×6` Komuta Pisti (`COMMAND_PAD`) — Bina Görseli Prompt'u

**Nasıl üretilir:**
1. Görsel üretim aracına (Gemini / AI Studio) diğer tüm v2 binalarında kullandığın **aynı stil referansını** (`~/Downloads/WhatsApp Image 2026-12-09 at 22.58.39.jpeg`) ekle.
2. Aşağıdaki bloğu **olduğu gibi** yapıştır:

```text
Use the attached image as the style reference: match its materials, colours, level of detail and rendering exactly. Draw a new building in that style.

Building: Command Runway Pad, 6x3 (rectangle: long side running from the left corner to the back corner, twice as long as it is wide): an armoured flagship launch runway on a long rectangular foundation pad. At the rear third (back-left end) is a low open maintenance bay with a heavy angled blast deflector wall, two thick low service clamps on the sides, and a compact armoured control bunker on one side edge; the front two-thirds is a completely EMPTY, flat armoured takeoff runway strip with painted white-and-cobalt chevron launch arrows along the centre and low flush edge guide-light strips running along both long edges. IMPORTANT: the runway surface and rear bay must be completely EMPTY — NO spaceship, NO fighter, NO rocket parked on it (the animated ship is placed in the game engine).
Accent colour: cobalt blue #2d4f86 on about a quarter of the armour panels, chevron markings and light strips; restrained amber warning strips only at the blast deflector and runway threshold; everything else polished titanium and dark gunmetal as in the reference.

The image will be turned into a 3D model, so:
- One single building standing on its own armoured rectangular base pad (6x3 proportion, clearly twice as long as it is wide), centred, the whole object in frame with empty margin on every side. Nothing cut off.
- No spaceship or parked vehicle anywhere on the pad; keep the launch strip completely unobstructed and flat for a ship to accelerate along.
- Three-quarter view from above, about 35 degrees down, one corner of the base pointing at the viewer, so the full length of the runway strip, the blast deflector and two side walls are all clearly visible.
- Plain flat white background. No ground, no scenery, no other objects, no cast shadow.
- Soft, even studio light from the front. No dark shadows, no strong highlights or reflections, no glow, bloom or haze around the lights.
- Sharp and in focus everywhere. No depth of field, no fisheye or wide-angle distortion.
- Symmetrical along the runway's centreline except for the compact low control block on the rear-right shoulder (keep both long runway edges identical).
- Solid, chunky shapes. No thin wires, cables, railings, antennas or floating parts. No text, numbers, logos or people.
- Square image, at least 1024 x 1024.
```

**Meshy / Tripo Ayarları (`command_pad`):**
- Image Enhancement / Redraw: **OFF** (görsel temizse yeniden çizmesin)
- Texture: **ON** · PBR: **ON** · Symmetry: **OFF** (eğer yan kontrol kutusu asimetrikse; tamamen simetrik ürettiysen **ON**)
- Hedef üçgen: **10.000 – 12.000** (`6×3` dikdörtgen ayak izi)
- Kayıt yolu: **`~/Downloads/meshy_convert/command_pad.glb`**
- *Kontrol:* Meshy'de dokuyu kapatıp **clay (kil)** görünümünde pist yüzeyinin düz ve çukursuz olduğundan emin ol; pist dalgalıysa görseli yenile.

---

## 2. Base / Default Komutan Gemileri (3 Gövde — Tek Görsel Aile)

**Üretim Kuralı (Tutarlılık için Önemli):**
- Önce **Akıncı**'yı üret. Beğendiğin Akıncı görselini **stil referansı olarak ekleyip** Hisar ve Kılavuz'u üretirsen üç gemi de aynı donanmadan çıkmış gibi birebir aynı malzeme ve detay yoğunluğuna sahip olur!
- Tüm gemiler **telefonda 350px ekranda tepeden okunabilir** olacak şekilde kalın, belirgin silüetlerle yazıldı (ince anten/tel yok, altlık/stand yok).

### 2.1 Akıncı (`commander_akinci` — Makas / Hızlı Arka Hat Avcısı — KM4)

```text
Game asset 3D modeling reference of a single sleek futuristic military interceptor flagship ("Akinci"), standard default military-issue hull (clean and purposeful, not ornate or fantasy).

DESIGN & SILHOUETTE:
- Sleek forward-swept arrow-head starfighter silhouette, noticeably longer than it is wide, built for high speed and precision strikes.
- Pointed armoured nose splitting into two integrated twin rapid-fire cannon barrels mounted solidly into the cheek armour (chunky solid barrels, not thin needles).
- Swept-back twin delta wings with thick armoured leading edges and angled wingtip stabilisers fused solidly to the body.
- Dark tinted recessed cockpit canopy set flush into the upper dorsal spine.
- At the rear: two recessed cylindrical thruster nozzles framed by heavy armoured cowlings (clean, clearly defined circular nozzle openings for engine flames).

MATERIALS & COLOUR (Base Default Uniform):
- Main hull: matte dark graphite and brushed light-titanium armour plates with clean bevelled panel seams and subtle recessed vents.
- Accent colour: restrained amber-gold (#e59b32) painted on about 15% of the hull (two clean racing/squadron stripes along the wings and nose cheek trim) plus small crisp amber navigation strips. No gold filigree, no glowing neon aura.

IMAGE RULES FOR IMAGE-TO-3D (MESHY / TRIPO):
- Single isolated spaceship floating cleanly in the centre with generous empty margin on all sides; NO base pad, NO stand, NO ground, NO exhaust flames, NO projectiles.
- Three-quarter view from above (about 30 degrees down), nose pointing toward the front-left so the top fuselage, both wings, cockpit, nose cannons and one rear engine side are clearly visible.
- Strictly left-right symmetrical.
- Plain flat solid white background, zero cast shadow.
- Soft, even studio lighting from the front; no dark shadows, no bloom, no glow, no glare, no depth of field, no wide-angle distortion.
- Solid, chunky game-ready shapes; no thin antennas, wires, glass domes or floating detached pieces. No text, letters, numbers or logos.
- Square image, at least 1024 x 1024.
```

### 2.2 Hisar (`commander_hisar` — Taş / Ağır Ön Hat Kilidi — KM5)

*(Akıncı görselini stil referansı olarak ekleyip yapıştır)*

```text
Use the attached spaceship image strictly as the material and rendering style reference: match its brushed titanium, dark graphite armour, panel detail level and clean studio lighting. Draw a completely different heavy flagship class from the same navy ("Hisar").

DESIGN & SILHOUETTE:
- Broad, heavy, compact twin-prow armoured assault cruiser (much wider and bulkier than an interceptor — unmistakable fortress-like diamond/hexagonal silhouette from above).
- Massive sloped twin-wedge heavy armour prow at the front shaped like an integrated 160-degree shield wall, with recessed heavy twin kinetic turret mounts tucked firmly behind the front shoulder plates.
- Thick layered side armour sponsons with flush kinetic shock-vent grilles along both flanks.
- Low, heavily armoured recessed bridge deck with narrow dark-tinted slit windows.
- At the rear: two wide, heavy rectangular armoured thruster housings with clean dark recessed engine bays.

MATERIALS & COLOUR (Base Default Uniform):
- Main hull: heavy matte gunmetal graphite and thick brushed titanium armour slabs with crisp bevels and heavy panel seams.
- Accent colour: restrained ice-cyan blue (#4da6d6) on about 15–20% of the heavy front prow plates and shoulder stripes, plus thin crisp cyan shield-emitter indicator strips along the front bevel. No glowing energy dome, no bloom, no gold ornaments.

IMAGE RULES FOR IMAGE-TO-3D (MESHY / TRIPO):
- Single isolated spaceship floating cleanly in the centre with generous empty margin on all sides; NO base pad, NO stand, NO ground, NO exhaust flames, NO active shield bubble.
- Three-quarter view from above (about 30 degrees down), heavy twin prow pointing toward the front-left so the broad armoured deck, sloped shield-prow, side vents and rear mass are clearly visible.
- Strictly left-right symmetrical.
- Plain flat solid white background, zero cast shadow.
- Soft, even studio lighting from the front; no dark shadows, no bloom, no glow, no depth of field.
- Solid, chunky game-ready shapes; no thin antennas, railings, wires or detached floating parts. No text, numbers or logos.
- Square image, at least 1024 x 1024.
```

### 2.3 Kılavuz (`commander_kilavuz` — Kağıt / Orta Menzil Taktik Kırıcı — KM6)

*(Akıncı görselini stil referansı olarak ekleyip yapıştır)*

```text
Use the attached spaceship image strictly as the material and rendering style reference: match its brushed titanium, dark graphite armour, panel detail level and clean studio lighting. Draw a completely different tactical command frigate class from the same navy ("Kilavuz").

DESIGN & SILHOUETTE:
- Medium-framed sleek tactical disruptor frigate with an unmistakable tuning-fork / twin-prong forward bow: two solid armoured forward prongs framing one heavy central long-range railgun cannon barrel down the centreline.
- Mid-mounted swept-forward angular sensor wings fused thickly to the mid-hull, each housing a flush recessed sensor/disruptor array pod (solid blocky geometry, no fragile dishes).
- Clean stepped dorsal command deck with dark-tinted bridge visor.
- At the rear: three compact cylindrical engine nozzles arranged in a tight horizontal row inside an armoured tail housing.

MATERIALS & COLOUR (Base Default Uniform):
- Main hull: brushed titanium and matte dark graphite armour panels with clean tactical seams and cooling louvres.
- Accent colour: restrained tactical emerald green (#3fa878) painted on about 15–20% of the inner fork prongs, wing shoulders and dorsal stripes, plus thin crisp emerald sensor-lock strips along the inner railgun prongs. No neon haze, no lightning arcs, no ornate trim.

IMAGE RULES FOR IMAGE-TO-3D (MESHY / TRIPO):
- Single isolated spaceship floating cleanly in the centre with generous empty margin on all sides; NO base pad, NO stand, NO ground, NO exhaust flames, NO laser beams.
- Three-quarter view from above (about 30 degrees down), twin-prong railgun nose pointing toward the front-left so the forked bow, central cannon, angled wings and triple rear block are clearly visible.
- Strictly left-right symmetrical.
- Plain flat solid white background, zero cast shadow.
- Soft, even studio lighting from the front; no dark shadows, no bloom, no glow, no depth of field.
- Solid, chunky game-ready shapes; no thin wires, antennas or floating parts. No text, numbers or logos.
- Square image, at least 1024 x 1024.
```

---

## 3. Meshy / Tripo Export & Blender Agent Teslim Kontrol Listesi

Her 3 gemide Meshy / Tripo ayarları:
- Image Enhancement / Redraw: **OFF**
- Symmetry: **ON** *(zorunlu — tek kanat yamukluğunu önler)*
- Texture: **ON** · PBR: **ON**
- Hedef üçgen: **8.000 – 12.000** (ham model; Blender Agent cila + LOD üretiminde 3 pakete bölecek)
- Kayıt yolları:
  - `~/Downloads/meshy_convert/command_pad.glb`
  - `~/Downloads/meshy_convert/commander_akinci.glb`
  - `~/Downloads/meshy_convert/commander_hisar.glb`
  - `~/Downloads/meshy_convert/commander_kilavuz.glb`

Blender Agent (`astera-model-repair` + `astera-model-polish`) bu dosyaları aldıktan sonra otomatik olarak şunları üretecek:
1. **`command_pad.glb`:** `6×3` metre (uzun eksen `+X`) ölçekleme, düz pist hizalama, `ink` kontur ölçümü, enkaz sprite'ı ve mağaza ikonu.
2. **Her gemi için 3'lü v2 kozmetik paketi (`apps/web/public/assets/models/commander/<hull>/`):**
   - `model.glb` — 3D Hangar vitrin detayı (~400–600 KB, burun `+Z`, egzoz noktaları `nozzle_*` bağlı)
   - `model_lod.glb` — **≤120 KB**, ≤4.000 üçgen, 512px WebP (Üs Pisti, Savaş ve Galaksi — Android `webgl_context_lost` koruması)
   - `model_preview.glb` — Mağaza/kart önizleme modeli
