import * as THREE from "three";
import { cinemaSeats } from "../../data/layout.js";
import { chairMesh, theatre } from "./geometry.js";
import { halfWidth } from "./space.js";
import { software } from "./software.js";

export function cameraFor(p, aspect) {
  const camera = new THREE.PerspectiveCamera(p.angle, aspect, 0.055, 320);
  const dx = Math.sin(p.heading) * Math.cos(p.tilt),
    dz = Math.cos(p.heading) * Math.cos(p.tilt),
    dy = Math.sin(p.tilt);
  camera.position.set(
    p.x + p.distance * dx,
    p.y + p.distance * dy,
    p.z + p.distance * dz,
  );
  camera.lookAt(
    camera.position.x - dx,
    camera.position.y - dy,
    camera.position.z - dz,
  );
  camera.updateMatrixWorld();
  return camera;
}

export function makeScene(image, mode) {
  const overview = mode === "map",
    model = mode === "model";
  const room = model ? [] : theatre(image, overview);
  return (camera, target, extension, chosen, blocked, hover, moving) => {
    if (model)
      return [{ mesh: chairMesh(target.band, 3, extension), x: 0, y: 0, z: 0 }];
    const parts = room
      .filter(
        (mesh) =>
          !overview ||
          !(
            (mesh.surface === "front" && camera.position.z < 0) ||
            (mesh.surface === "side" &&
              camera.position.x * mesh.sign > halfWidth)
          ),
      )
      .map((mesh) => ({ mesh, x: 0, y: 0, z: 0 }));
    const frustum = new THREE.Frustum().setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      ),
    );
    const sphere = new THREE.Sphere(undefined, 1.18);
    const lookingBack = camera.matrixWorld.elements[10] < 0.55;
    for (const s of cinemaSeats) {
      // Keep the viewer’s own headrest out of the panorama.
      if (!overview && lookingBack && s.id === target.id) continue;
      sphere.center.set(s.x, s.y + 0.66, s.z);
      if (!frustum.intersectsSphere(sphere)) continue;
      const d = camera.position.distanceTo(sphere.center);
      const state = !overview
        ? "normal"
        : blocked.has(s.id)
          ? "taken"
          : hover?.id === s.id
            ? "hover"
            : chosen.includes(s.id)
              ? "selected"
              : "available";
      const lod = overview
        ? moving
          ? 0
          : 1
        : d < (moving ? 2.6 : 5.2)
          ? 2
          : d < (moving ? 5.5 : 11)
            ? 1
            : 0;
      parts.push({
        mesh: chairMesh(
          s.band,
          lod,
          s.id === target.id && s.band === "Recliner" ? extension : 0,
          state,
        ),
        x: s.x,
        y: s.y,
        z: s.z,
        seat: s,
      });
    }
    return parts;
  };
}

// Vertex lighting is computed once when the mesh is created. Use the same sRGB values on both paths.
function hardware(canvas, gl) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    context: gl,
    alpha: true,
    antialias: true,
  });
  const scene = new THREE.Scene(),
    bank = new Map(),
    objects = [];
  function resource(data) {
    if (bank.has(data)) return bank.get(data);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.BufferAttribute(data.position, 3),
    );
    geometry.setAttribute(
      "tint",
      new THREE.BufferAttribute(data.color, 3, true),
    );
    geometry.setIndex(new THREE.BufferAttribute(data.index, 1));
    let tex;
    if (data.texture) {
      tex = new THREE.CanvasTexture(data.texture);
      tex.flipY = false;
      tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      geometry.setAttribute("uv", new THREE.BufferAttribute(data.uv, 2));
    }
    const material = new THREE.ShaderMaterial({
      uniforms: { art: { value: tex || null } },
      side: THREE.DoubleSide,
      vertexShader:
        "attribute vec3 tint; varying vec3 light; varying vec2 vUv; void main(){vUv=uv;light=tint;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader:
        "varying vec3 light; varying vec2 vUv;uniform sampler2D art; void main(){gl_FragColor=" +
        (tex ? "texture2D(art,vUv)" : "vec4(light,1.0)") +
        ";}",
    });
    const entry = { geometry, material, tex };
    bank.set(data, entry);
    return entry;
  }
  function dispose(entry) {
    entry.geometry.dispose();
    entry.material.dispose();
    entry.tex?.dispose();
  }
  return {
    draw(parts, camera, width, height) {
      if (canvas.width !== width || canvas.height !== height)
        renderer.setSize(width, height, false);
      const used = new Set();
      for (const [i, p] of parts.entries()) {
        const data = resource(p.mesh);
        used.add(p.mesh);
        let object = objects[i];
        if (!object) {
          object = new THREE.Mesh(data.geometry, data.material);
          scene.add(object);
          objects.push(object);
        }
        object.geometry = data.geometry;
        object.material = data.material;
        object.position.set(p.x, p.y, p.z);
        object.visible = true;
      }
      for (let i = parts.length; i < objects.length; i++)
        objects[i].visible = false;
      renderer.render(scene, camera);
      for (const [mesh, entry] of bank)
        if (!used.has(mesh)) {
          dispose(entry);
          bank.delete(mesh);
        }
    },
    dispose() {
      bank.forEach(dispose);
      bank.clear();
      scene.clear();
      renderer.dispose();
    },
  };
}

export function createRenderer(canvas, small) {
  const gl = small
    ? null
    : canvas.getContext("webgl2", { alpha: true, antialias: true });
  return gl ? hardware(canvas, gl) : software(canvas);
}
export function pickSeat(camera, x, y) {
  const ray = new THREE.Raycaster();
  ray.setFromCamera({ x, y }, camera);
  const box = new THREE.Box3(),
    p = new THREE.Vector3();
  let result = null,
    distance = Infinity;
  for (const s of cinemaSeats) {
    box.min.set(s.x - 0.462, s.y + 0.12, s.z - 0.44);
    box.max.set(s.x + 0.462, s.y + (s.r >= 7 ? 1.31 : 1.16), s.z + 0.41);
    if (ray.ray.intersectBox(box, p)) {
      const d = p.distanceTo(ray.ray.origin);
      if (d < distance) {
        distance = d;
        result = s;
      }
    }
  }
  return result;
}
