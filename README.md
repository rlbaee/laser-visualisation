# Prism

Prism is an interactive 2D optics lab that runs entirely in the browser. Drop a light source onto the bench, add a few optical elements, and move everything around to see where the light goes.

The project started from a simple question: what if an optics diagram behaved more like a tiny lab? You can slow light down enough to watch it travel, scrub through time, aim lasers by hand, and send white light through glass to reveal a continuous spectrum.

## What you can do

- Add lasers and broad-spectrum white-light sources.
- Move and rotate every object directly on the optical bench.
- Reflect light with plane mirrors, curved mirrors, and a mirrored circular tube.
- Refract and disperse light with prisms and parallel-sided glass blocks.
- Change laser wavelength, beam width, glass material, and element size.
- Slow the simulated speed of light from the real value of 299,792,458 m/s down to 0.1 m/s.
- Pause, rewind, and scrub through a time range from nanoseconds to one minute.
- Start from built-in spectrum, mirror-maze, mirror-tube, and double-prism experiments.

The interface is designed as a dark virtual lab, and it works with a mouse, trackpad, or touch input.

## Running it locally

There is no build step and there are no dependencies to install. Start any static file server in the repository root. If Python is installed, this is enough:

```powershell
py -m http.server 4173
```

Open [http://localhost:4173](http://localhost:4173) in a browser.

You can also open `index.html` directly, although a local server is more consistent across browsers.

## Using the lab

Choose a source or optical element from the left side of the screen. New objects appear on the bench and can be dragged into position. Select an object to edit its properties in the inspector.

The lime handle rotates the selected object. You can also use **Q** and **E**, or enter an exact angle with the inspector controls. Press **Delete** to remove an object, and use **Ctrl/Cmd + Z** to undo.

The two timeline controls have separate jobs:

- **Time range** sets how much experiment time the timeline covers.
- **Simulated c** sets how quickly light propagates through the scene.

At the real speed of light, crossing the full 2.00 m bench takes about 6.67 ns. For a visible demonstration, select a speed such as 1 m/s and a time range of a few seconds. Only the part of a path already reached by light is rendered.

## How the simulation works

Prism uses geometric optics in a two-dimensional cross-section. Each visible beam is built from many closely spaced paths and blended into a continuous glow:

- White light is sampled at 161 wavelengths across the visible spectrum.
- Laser beams use 31 parallel samples across their adjustable width.
- Mirrors use specular reflection, where the angle of incidence equals the angle of reflection.
- Glass interfaces use the vector form of Snell's law.
- Total internal reflection is supported.
- BK7-like crown glass, generic crown glass, and acrylic use wavelength-dependent refractive indices.
- Distance is calibrated at 2 mm per logical canvas unit, making the 1000-unit bench 2.00 m wide.

The propagation clock accounts for the longer optical path inside refractive material. Slowing the simulated value of `c` changes how quickly the animation advances through that path; it does not change the geometry of reflection or refraction.

## Limits of the model

This is an educational geometric-optics sandbox, not a full electromagnetic field solver. Surfaces are ideal, mirrors do not absorb energy, and the simulation does not currently model diffraction, interference, polarization, scattering, finite coherence, or surface roughness. Curved reflectors and the mirrored tube are represented by idealized 2D geometry.

Those simplifications make the lab responsive enough to update while objects are being dragged, while still reproducing the main behaviour people expect from mirrors, prisms, and transparent materials.

## Project structure

```text
index.html   Page structure and controls
style.css    Dark interface and responsive layout
app.js       Optics engine, rendering, interaction, and presets
```

Everything is plain HTML, CSS, and JavaScript. The app stores no data and makes no server requests after the page has loaded. Google Fonts are requested when available; the interface falls back to system fonts if they cannot be reached.

## Publishing

### GitHub Pages

Push the repository to GitHub, open **Settings → Pages**, and choose the repository root as the publishing source. Because the app uses relative paths and needs no build step, it can be served directly.

### Vercel

Import the repository as a new project and deploy it as a static site. Leave the build command empty and use the repository root as the output directory.

## Ideas for future versions

Useful additions would include lenses, custom polygonal glass, intensity loss, absorptive filters, polarizers, diffraction experiments, saved scenes, and import/export for sharing optical setups.
