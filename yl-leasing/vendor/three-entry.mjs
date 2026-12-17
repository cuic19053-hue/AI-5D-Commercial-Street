// three@0.180.0, esbuild@0.25.12. 许可见 THREE-LICENSE.txt。
// esbuild three-entry.mjs --bundle --minify --format=iife --global-name=Street3D --legal-comments=none --outfile=three.min.js
export {
  BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, CubeTexture, CylinderGeometry, DirectionalLight, DoubleSide,
  Euler, Float32BufferAttribute, Fog, HemisphereLight, IcosahedronGeometry, Matrix4,
  InstancedMesh, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshPhongMaterial, MixOperation, PCFSoftShadowMap, PerspectiveCamera, Texture,
  Quaternion, Raycaster, RepeatWrapping, SRGBColorSpace, Scene, Vector3, WebGLRenderer
} from 'three';
