import * as THREE from '../vendor/three.module.js';
import { project } from './rules.mjs';

export function createScene(field, tiles) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, powerPreference: 'low-power' });
  renderer.domElement.className = 'scene';
  renderer.domElement.setAttribute('aria-hidden', 'true');
  field.before(renderer.domElement);
  renderer.domElement.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    renderer.domElement.hidden = true;
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => { renderer.domElement.hidden = false; });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 1, 1500);
  const distance = 750;
  camera.position.z = distance;
  const materials = tiles.slice(0, 3).map(image => {
    const texture = new THREE.CanvasTexture(image);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.NearestFilter;
    return new THREE.MeshBasicMaterial({ map: texture, transparent: true, alphaTest: .15 });
  });
  const model = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), materials[0]);
  scene.add(model, new THREE.HemisphereLight(0xffebbb, 0x221945, 2.2));
  const spotlight = new THREE.DirectionalLight(0xe7f3ff, 1.8);
  spotlight.position.set(-2, 4, 7);
  scene.add(spotlight);
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const debrisMaterial = new THREE.MeshStandardMaterial({ color: 0xffc77c, roughness: .75 });
  const pool = Array.from({ length: 5 }, () => {
    const mesh = new THREE.Mesh(geometry, debrisMaterial);
    scene.add(mesh);
    return mesh;
  });
  let width = 0;
  let height = 0;
  function position(entity, x, y, z) {
    const vertical = 2 * (distance - z) * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    entity.position.set((x - .5) * vertical * camera.aspect, (.5 - y) * vertical, z);
    return vertical / height;
  }
  return {
    draw(state, w, h, scale, kick) {
      if (renderer.domElement.hidden) return false;
      if (width !== w || height !== h) {
        width = w;
        height = h;
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
      }
      model.material = materials[state.stage.art];
      model.visible = state.mode !== 'won';
      const factor = position(model, .5 + kick * .013, .55, 0);
      model.scale.setScalar(Math.min(width * .77, height * .80) * factor * scale);
      model.rotation.set(0, kick * .15, kick * .08);
      debrisMaterial.color.set(state.stage.color);
      for (const [index, mesh] of pool.entries()) {
        const chunk = state.debris[index];
        mesh.visible = Boolean(chunk);
        if (!chunk) continue;
        const projected = project(chunk);
        const px = position(mesh, projected.x, projected.y, projected.z);
        mesh.scale.setScalar(projected.size * px * .56);
        mesh.rotation.set(projected.turn, projected.turn * .62, projected.turn * 1.3);
      }
      renderer.render(scene, camera);
      return true;
    },
  };
}
