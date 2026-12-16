// three@0.180.0, esbuild@0.25.12. 许可见 THREE-LICENSE.txt。
// esbuild three-entry.mjs --bundle --minify --format=iife --global-name=Street3D --legal-comments=none --outfile=three.min.js
export {
  BoxGeometry, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight,
  Euler, Float32BufferAttribute, Fog, HemisphereLight, IcosahedronGeometry, Matrix4,
  Mesh, MeshBasicMaterial, MeshLambertMaterial, PCFSoftShadowMap, PerspectiveCamera,
  Quaternion, Raycaster, RepeatWrapping, SRGBColorSpace, Scene, Vector3, WebGLRenderer
} from 'three';
