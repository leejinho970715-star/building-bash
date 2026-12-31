import * as THREE from './vendor/three.module.js';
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
  // Debris uses the same studded brick artwork as the cover thumbnail.
  const debrisNames = ['blue', 'green', 'purple', 'red', 'sky', 'yellow'];
  const debrisAspects = debrisNames.map(() => 1.2);
  const debrisMaterials = debrisNames.map((name, index) => {
    const texture = new THREE.TextureLoader().load(`./art/debris-${name}.png`, loaded => {
      debrisAspects[index] = loaded.image.width / loaded.image.height;
    });
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.NearestFilter;
    return new THREE.MeshBasicMaterial({ map: texture, transparent: true, alphaTest: .15, side: THREE.DoubleSide });
  });
  const geometry = new THREE.PlaneGeometry(1, 1);
  const pool = Array.from({ length: 5 }, () => {
    const mesh = new THREE.Mesh(geometry, debrisMaterials[0]);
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
      // Progressive collapse: the building tilts, sinks and squashes as HP falls.
      const damage = state.stage.hp ? 1 - state.hp / state.stage.hp : 0;
      const factor = position(model, .5 + kick * .013 + damage * .012, .55 + damage * .05, 0);
      const modelSize = Math.min(width * .77, height * .80) * factor * scale;
      model.scale.set(modelSize * (1 + damage * .04), modelSize * (1 - damage * .13), 1);
      model.rotation.set(0, kick * .15, kick * .08 + damage * .1);
      for (const [index, mesh] of pool.entries()) {
        const chunk = state.debris[index];
        mesh.visible = Boolean(chunk);
        if (!chunk) continue;
        const projected = project(chunk);
        const px = position(mesh, projected.x, projected.y, projected.z);
        const artIndex = (chunk.id - 1) % debrisMaterials.length;
        mesh.material = debrisMaterials[artIndex];
        const width = projected.size * px * 1.45;
        mesh.scale.set(width, width / debrisAspects[artIndex], 1);
        mesh.rotation.set(Math.sin(projected.turn * 1.3) * .3, Math.cos(projected.turn) * .25, projected.turn);
      }
      renderer.render(scene, camera);
      return true;
    },
  };
}
