// 离线预处理。输入目录和素材来源见 vendor/STREET-ASSETS.md。浏览器不依赖 Node。
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import * as T from 'three';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { vehicle } from './vehicle.mjs';

const root=process.argv[2];
const read=file=>readFileSync(join(root,file));
const textures={}, models={};
function texture(id,file,width){
  const webp=execFileSync('cwebp',['-quiet','-q','82','-resize',String(width),'0',join(root,file+'.jpg'),'-o','-']);
  textures[id]='data:image/webp;base64,'+webp.toString('base64');
}
const encode=arr=>Buffer.from(arr.buffer,arr.byteOffset,arr.byteLength).toString('base64');
// 整组共用局部坐标，原点位于地面中心，放置时以实际长宽高缩放。
function pack(id,parts){
  const bounds=new T.Box3();
  for(const [,g] of parts)bounds.expandByObject(new T.Mesh(g));
  const center=bounds.getCenter(new T.Vector3()).toArray(),size=bounds.getSize(new T.Vector3()).toArray();
  center[1]=bounds.min.y;
  models[id]=parts.map(([map,g])=>{
    const {position,normal,uv,color}=g.attributes;
    if(position.count>=65536)throw Error(id);
    const p=Int16Array.from(position.array,(a,i)=>Math.round((a-center[i%3])/size[i%3]*32767));
    const n=Int8Array.from(normal.array,a=>Math.round(a*127));
    const t=uv&&Uint16Array.from(uv.array,a=>Math.round(T.MathUtils.clamp(a,0,1)*65535));
    const c=color&&Uint8Array.from(color.array,a=>Math.round(a*255));
    return {map,p:encode(p),n:encode(n),uv:t&&encode(t),color:c&&encode(c),index:encode(Uint16Array.from(g.index.array))};
  });
}
// 仅导出选中的部件和基础色，略去玻璃（街景有独立的橱窗与反光）及其余变体。
function haven(id,file,select,maps){
  const doc=JSON.parse(read(file+'.gltf')),buffer=read(file+'.bin'),parts=[];
  function attribute(i){
    const a=doc.accessors[i],view=doc.bufferViews[a.bufferView],width={SCALAR:1,VEC3:3,VEC2:2}[a.type];
    const Type={5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType];
    if(view.byteStride||a.sparse||view.buffer!==0)throw Error(file);
    return new T.BufferAttribute(new Type(buffer.buffer,buffer.byteOffset+(view.byteOffset||0)+(a.byteOffset||0),a.count*width),width);
  }
  for(const node of doc.nodes.filter(n=>select.test(n.name))){
    for(const p of doc.meshes[node.mesh].primitives){
      if(!maps[p.material])continue;
      const g=new T.BufferGeometry();
      g.setAttribute('position',attribute(p.attributes.POSITION));
      g.setAttribute('normal',attribute(p.attributes.NORMAL));
      g.setAttribute('uv',attribute(p.attributes.TEXCOORD_0));
      g.setIndex(attribute(p.indices));
      if(node.rotation)g.applyQuaternion(new T.Quaternion().fromArray(node.rotation));
      if(node.translation)g.translate(...node.translation);
      parts.push([maps[p.material],g]);
    }
  }
  pack(id,parts);
}
texture('asphalt','asphalt_02',768);
texture('stone','concrete_pavement_02',512);
texture('roof','grey_roof_01',768);
texture('frame','modular_urban_apartments_facade_objects_diff_1k',512);
texture('ac','exterior_aircon_unit_01_diff_1k',512);
texture('slats','rollershutter_door_diff_1k',512);
texture('chair','outdoor_table_chair_set_01_chair_diff_1k',256);
texture('table','outdoor_table_chair_set_01_table_diff_1k',256);
texture('oak','standing_chalkboard_01_frame_diff_1k',256);
texture('slate','standing_chalkboard_01_board_diff_1k',256);
haven('window','modular_urban_apartments_facade',/^window_centered_large_02$/,['frame']);
haven('aircon','exterior_aircon_unit',/^exterior_aircon_unit$/,['ac','ac']);
haven('shutter','rollershutter_door',/^rollershutter_door$/,['slats']);
haven('cafe','outdoor_table_chair_set_01',/^outdoor_table_chair_set_01/,['chair','table']);
haven('board','standing_chalkboard_01',/^standing_chalkboard_01$/,['oak','slate']);

// 保留原车轮组，按街道尺寸重建车身、灯组和车窗。
for(const id of ['sedan','van','suv']){
  const obj=new OBJLoader().parse(read('Models/OBJ format/'+id+'.obj').toString());
  pack(id,vehicle(id,obj));
}
writeFileSync(process.argv[3]||new URL('../vendor/street-assets.js',import.meta.url),
  '// CC0 · Poly Haven & Kenney. Sources: STREET-ASSETS.md. Built by scripts/pack-street.mjs\nwindow.StreetAssets='+JSON.stringify({models,textures})+';\n');
