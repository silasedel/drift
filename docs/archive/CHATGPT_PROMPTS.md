> **Historical.** These image prompts are from the earlier flight game. Current docs start at the [README](../README.md).

# ChatGPT image prompts for DRIFTLINE II

Paste each prompt into ChatGPT (one image per prompt), then drop the resulting images into this chat.
Say which prompt each image belongs to (for example "rock" or "sky hub"); I'll install it.
Every one is optional. The game falls back to its own generated textures and sky for anything missing.

---

## A. Surface textures (6 images)

These cover every rock, cliff, ruin and hull in the game. The game tints them per zone and builds the
bump detail from them, so neutral, evenly lit images work best.

### 1 · rock
```
Create a seamless tileable texture, square 1024x1024, top-down orthographic view, perfectly even flat lighting with no shadows or highlights from a light direction. Subject: weathered layered cliff rock — fractured sedimentary stone with fine horizontal strata, hairline cracks, small chips, subtle lichen speckles. Neutral grey-beige color, medium contrast, highly detailed, photographic PBR albedo style. The texture must tile seamlessly on all four edges. No text, no objects, no perspective.
```

### 2 · ground
```
Create a seamless tileable texture, square 1024x1024, top-down orthographic view, flat even lighting, no cast shadows. Subject: natural ground of short dense grass mixed with patches of soil and tiny pebbles, like a meadow seen from directly above. Muted neutral green-grey tones, medium contrast, fine detail, photographic PBR albedo style. Must tile seamlessly on all edges. No text, no flowers, no large objects.
```

### 3 · masonry
```
Create a seamless tileable texture, square 1024x1024, front orthographic view, flat even lighting. Subject: ancient weathered ashlar stone wall — large rectangular limestone blocks of slightly irregular sizes laid in staggered courses, worn rounded edges, chipped corners, thin dark mortar joints, faint water stains and moss in the cracks. Warm light grey stone, photographic PBR albedo style. Must tile seamlessly on all edges. No text, no windows, no perspective.
```

### 4 · metal
```
Create a seamless tileable texture, square 1024x1024, front orthographic view, flat even lighting. Subject: sci-fi spacecraft hull plating — brushed grey metal panels of different sizes with recessed seams, small rivets, access hatches, subtle scratches and light grime streaks, worn paint edges. Neutral grey, clean industrial look, photographic PBR albedo style. Must tile seamlessly on all edges. No text, no logos, no glowing lights.
```

### 5 · snow
```
Create a seamless tileable texture, square 1024x1024, top-down orthographic view, flat even lighting. Subject: wind-packed snow surface with soft drifts, small ripples, faint ice crystals and subtle sparkle. Bright white with very light blue-grey variation, photographic PBR albedo style. Must tile seamlessly on all edges. No footprints, no text.
```

### 6 · sand
```
Create a seamless tileable texture, square 1024x1024, top-down orthographic view, flat even lighting. Subject: fine desert sand with gentle wind ripples running diagonally, scattered tiny grains and a few small pebbles. Warm neutral beige, photographic PBR albedo style. Must tile seamlessly on all edges. No footprints, no text.
```

---

## B. Sky panoramas (5 images)

These replace the sky in each zone. Two things matter: the **horizon must be a perfectly level line
across the exact vertical middle** of the image, and the **sun (or moon) must sit at the exact
horizontal centre**, so the game can line it up with its own lighting.

### sky hub — Skyreach
```
Create a wide 2:1 equirectangular 360-degree sky panorama, as wide as possible (ideally 3072x1536). Painterly, stylized-realistic fantasy concept art. A breathtaking sunset sky: deep blue-violet at the top fading to pink, peach and glowing orange toward the horizon, with layers of luminous cumulus and wispy cirrus clouds lit from below with pink and gold rim light. The setting sun sits exactly at the horizontal center of the image, just above the horizon line, which runs perfectly level across the exact vertical middle of the image. Below the horizon: a soft sea of pink-lilac clouds. Absolutely no land, islands, buildings, people, birds, text or UI. Seamless left-right wrap.
```

### sky heights — The Heights
```
Create a wide 2:1 equirectangular 360-degree sky panorama, as wide as possible (ideally 3072x1536). Stylized-realistic concept art. Crisp alpine winter afternoon sky: deep clear blue at the top fading to pale icy blue-white at the horizon, with a few bright soft cumulus clouds and thin high cirrus. A bright white-gold sun sits exactly at the horizontal center of the image, about one fifth of the way up from the horizon toward the top. The horizon runs perfectly level across the exact vertical middle; below it only soft white haze. No mountains, no ground, no text. Seamless left-right wrap.
```

### sky quarter — The Quarter
```
Create a wide 2:1 equirectangular 360-degree sky panorama, as wide as possible (ideally 3072x1536). Cyberpunk night sky concept art: deep indigo-black at the top with faint stars, dark purple clouds underlit in magenta and violet by an invisible neon city glow near the horizon. A large pale lavender full moon sits exactly at the horizontal center of the image, about one fifth of the way up from the horizon toward the top. The horizon runs perfectly level across the exact vertical middle, glowing hot magenta-pink, with purple haze below. No buildings, no skyline, no text. Seamless left-right wrap.
```

### sky wastes — The Wastes
```
Create a wide 2:1 equirectangular 360-degree sky panorama, as wide as possible (ideally 3072x1536). Stylized-realistic desert golden-hour sky: pale dusty turquoise at the top fading to warm amber and burnt orange toward the horizon, with streaky high clouds and thin dust haze glowing gold. A large warm orange sun sits exactly at the horizontal center of the image, slightly above the horizon. The horizon runs perfectly level across the exact vertical middle; below it only hazy orange dust. No rocks, no mesas, no ground details, no text. Seamless left-right wrap.
```

### sky ring — The Ring (space)
```
Create a wide 2:1 equirectangular 360-degree panorama of deep space, as wide as possible (ideally 3072x1536). Rich black-blue space with dense fine stars, a softly glowing purple and teal nebula band crossing the image diagonally, distant galaxies, subtle dust lanes. A brilliant white star (the sun) with a gentle lens glow sits exactly at the horizontal center, a little above the vertical middle. No planets, no moons, no spacecraft, no text. Seamless left-right wrap.
```

---

## C. App icon (optional)

```
Create a 1024x1024 mobile game app icon for a sci-fi flight game called DRIFTLINE II. A sleek white and cyan delta-wing jet banking dramatically toward the viewer, with a cyan engine glow and a streak of light behind it, set against a sunset sky with floating ruined islands and waterfalls. Bold, clean, high-contrast, glossy modern game-icon style. Large simple shapes that read at small sizes. No text, no letters, no border.
```
